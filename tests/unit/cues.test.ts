import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { createCues, CUE_TICKS } from '../../src/app/cues';
import { orderWalk } from '../../src/core/movement';
import { useTarget } from '../../src/core/orders';
import { hireWorker } from '../../src/core/staff';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { playClip } from '../../src/scene/motion';
import { raw, awaitEggs, awaitToast, plated, takeWares } from './waiting';

/** A day in service with one guest at table 1, and nobody else to come. */
function service(phase: 'ordering' | 'waiting-food' | 'paying' | 'queue'): GameState {
  const state = createGameState(1);
  state.story.learned.push('intro', 'first-evening', 'first-helper', 'first-week');
  state.phase = 'service';
  awaitEggs(state);
  const guest = state.guests[0]!;
  guest.phase = phase;
  if (phase !== 'waiting-food' && phase !== 'paying') state.orders = [];
  if (phase === 'queue') guest.tableId = null;
  if (phase === 'paying') guest.sinceTick = state.tick;
  return state;
}

function play(state: GameState) {
  const session = createSession(() => {}, { state });
  let now = 0;
  session.frame(now);
  const tick = (count = 1) => { for (let i = 0; i < count; i++) session.frame(now += 100); };
  const hero = (id: HeroId) => session.heroes().find(hero => hero.id === id)!;
  const lev = () => hero('hero-1'), mira = () => hero('hero-2');
  const worker = () => session.workers()[0]!;
  const until = (done: () => boolean) => {
    for (let i = 0; i < 200 && !done(); i++) tick();
    expect(done()).toBe(true);
  };
  /** Sends a hero and waits until they are there. */
  const send = (id: HeroId, targetId: string) => {
    session.selectHero(id);
    session.walkTo(targetId);
    until(() => !hero(id).walk);
  };
  return { session, tick, lev, mira, worker, until, send };
}

/** The cue stays for its moment after the core has finished, then goes. */
function lasts(game: ReturnType<typeof play>, cue: () => { operationId: string; targetId: string | null; age: number } | null, operationId: string, targetId: string) {
  expect(cue()).toEqual({ operationId, targetId, age: 0 });
  game.tick(CUE_TICKS - 1);
  expect(cue()).toEqual({ operationId, targetId, age: CUE_TICKS - 1 });
  game.tick();
  expect(cue()).toBeNull();
}

describe('cues of work that ends at once', () => {
  it('shows Mira writing after an order, which also greets', () => {
    const game = play(service('ordering'));
    game.send('hero-2', 'table-1');
    expect(game.mira().task).toBeNull();
    expect(game.lev().cue).toBeNull();
    lasts(game, () => game.mira().cue, 'order', 'table-1');
  });

  it('shows her talking after a greeting at the door', () => {
    const state = service('queue');
    state.characters[1]!.cell = { x: 9, y: 3 };
    const game = play(state);
    game.send('hero-2', 'entrance');
    lasts(game, () => game.mira().cue, 'greeting', 'entrance');
  });

  it('shows the payment, also when she already stands at the desk', () => {
    const state = service('paying');
    const game = play(state);
    game.send('hero-2', 'cash-desk');
    lasts(game, () => game.mira().cue, 'payment', 'cash-desk');
    const again = service('paying');
    again.characters[1]!.cell = { x: 10, y: 5 };
    const there = play(again);
    there.send('hero-2', 'cash-desk');
    expect(there.mira().cue).toMatchObject({ operationId: 'payment', targetId: 'cash-desk' });
  });

  it('shows each handoff of food, and gives a cook’s dish to Mira who carries it', () => {
    const state = service('waiting-food');
    // `byStaff` marks who cooked it, and `FOOD_SERVED` then names Mira all the same.
    state.characters[0]!.carrying = { ...plated(), byStaff: true };
    takeWares(state);
    const game = play(state);
    game.send('hero-1', 'pass');
    lasts(game, () => game.lev().cue, 'put', 'pass');
    game.send('hero-2', 'pass');
    expect(game.lev().cue).toBeNull();
    lasts(game, () => game.mira().cue, 'take', 'pass');
    game.send('hero-2', 'table-1');
    expect(game.mira().carrying).toBeNull();
    lasts(game, () => game.mira().cue, 'put', 'table-1');
  });

  it('shows Lev putting a pan on the stove and taking it off', () => {
    const state = service('waiting-food');
    state.characters[0]!.carrying = raw();
    const game = play(state);
    game.send('hero-1', 'stove');
    expect(game.session.stoveDish()).toBe('fried-eggs');
    lasts(game, () => game.lev().cue, 'put', 'stove');
    game.until(() => game.session.stoveStage() === 'ready');
    game.send('hero-1', 'stove');
    expect(game.lev().carrying).not.toBeNull();
    lasts(game, () => game.lev().cue, 'take', 'stove');
  });

  it('shows none when work leaves the food in Lev’s hands', () => {
    const state = service('waiting-food');
    state.guests = [];
    state.orders = [];
    state.characters[0]!.carrying = raw('toast');
    const game = play(awaitToast(state));
    game.session.walkTo('counter');
    game.until(() => !game.lev().task);
    expect(game.lev().task).toBeNull();
    expect(game.lev().cue).toBeNull();
  });

  it('ends when the person walks or starts other work', () => {
    const walking = play(service('ordering'));
    walking.send('hero-2', 'table-1');
    walking.session.walkTo('cash-desk');
    expect(walking.mira().cue).toBeNull();
    walking.until(() => !walking.mira().walk);
    expect(walking.mira().cue).toBeNull();

    const state = service('ordering');
    const mira = state.characters[1]!;
    const cues = createCues(state);
    const events = useTarget(state, mira, 'table-1');
    cues.note(events, { characterId: mira.id, targetId: 'table-1' });
    expect(cues.of(mira.id)).toMatchObject({ operationId: 'order' });
    mira.task = { operationId: 'clear', targetId: 'table-2', stage: 'working', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: null };
    cues.note([]);
    expect(cues.of(mira.id)).toBeNull();
  });

  it('starts a restored save with none', () => {
    const state = service('ordering');
    const mira = state.characters[1]!;
    mira.cell = { x: 7, y: 2 };
    expect(useTarget(state, mira, 'table-1').map(({ type }) => type)).toContain('ORDER_TAKEN');
    state.characters[0]!.carrying = plated();
    takeWares(state);
    const session = createSession(() => {}, { state, restored: true });
    expect(session.heroes().map(({ cue }) => cue)).toEqual([null, null]);
    session.resume();
    session.frame(0);
    session.frame(100);
    expect(session.heroes().map(({ cue }) => cue)).toEqual([null, null]);
  });
});

describe('cues of the staff', () => {
  function waiter(phase: 'ordering' | 'waiting-food') {
    const state = service(phase);
    state.phase = 'night';
    state.skills = ['D03', 'D11'];
    expect(hireWorker(state, 'waiter-1')).not.toBeTypeOf('string');
    state.phase = 'service';
    return state;
  }

  it('gives a waiter’s order to the waiter and an electronic one to nobody', () => {
    const state = waiter('ordering');
    const game = play(state);
    game.until(() => game.worker().cue !== null);
    expect(game.mira().cue).toBeNull();
    expect(game.worker().task).toBeNull();
    lasts(game, () => game.worker().cue, 'order', 'table-1');

    const queue = service('ordering');
    queue.items.push('e-queue');
    const electronic = play(queue);
    electronic.tick();
    expect(electronic.session.kitchenSnapshot()).toContain('"tableId":"table-1"');
    expect([electronic.lev().cue, electronic.mira().cue]).toEqual([null, null]);
  });

  it('gives the waiter’s delivery to the waiter, though the core names Mira', () => {
    const state = waiter('waiting-food');
    state.pass = [plated()];
    takeWares(state);
    const game = play(state);
    game.until(() => game.worker().carrying !== null);
    game.until(() => game.worker().carrying === null);
    expect(game.worker().cue).toMatchObject({ operationId: 'deliver', targetId: 'table-1' });
    expect(game.mira().cue).toBeNull();
  });
});

describe('a cue on someone without its clip', () => {
  it('stands in the first carry frame for a reach', () => {
    expect(playClip('mira', 3, { work: { operationId: 'put', left: false } }).frame).toBe('mira-reach-front-03');
    expect(playClip('student-1', 3, { work: { operationId: 'put', left: false } }).frame).toBe('student-1');
  });
});
