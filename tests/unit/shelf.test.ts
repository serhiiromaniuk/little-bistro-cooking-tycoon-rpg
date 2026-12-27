// The place at the counter for one dish set aside, a prototype behind `?shelf=1` (Playtest1 (a) 6).
import { describe, expect, it } from 'vitest';
import { createSession, type Kitchen } from '../../src/app/session';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { closeBooks } from '../../src/core/ledger';
import { kitchenMove, orderTickets } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { expiryOf } from '../../src/core/stock';
import { createGameState, type Food, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, raw } from './waiting';

const pause = createPauseController();

/** Guests waiting for these dishes, in this order, with everything they take in stock. */
function kitchen(...dishIds: string[]): GameState {
  const state = awaitEggs(createGameState(1));
  for (let i = 1; i < dishIds.length; i += 1) {
    const id = `g1-${i + 1}`;
    state.guests.push({ ...state.guests[0]!, id, tableId: `table-${i + 1}` });
    state.orders.push({ ...state.orders[0]!, id, guestId: id });
  }
  state.phase = 'service';
  for (const ingredientId of ['tomato', 'cucumber', 'oil', 'pasta', 'carrot', 'potato', 'water', 'broth'] as const) {
    state.batches.push({ id: `test-${ingredientId}`, ingredientId, count: 5, unitCostMinor: 100, expiresDay: expiryOf(ingredientId, 0) });
  }
  dishIds.forEach((dishId, i) => { state.orders[i]!.dishId = dishId; });
  return state;
}
const lev = (state: GameState) => state.characters[0]!;
const setAside = { type: 'SET_ASIDE', characterId: 'hero-1' } as const;
const takeBack = { type: 'TAKE_BACK', characterId: 'hero-1' } as const;
const chop = { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' } as const;
const assemble = { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' } as const;
const toStove = { type: 'WALK', characterId: 'hero-1', targetId: 'stove' } as const;
const toPass = { type: 'WALK', characterId: 'hero-1', targetId: 'pass' } as const;
/** Pasta cut and in his hands, its ticket the first. */
const cutPasta = (): Food => ({ ...raw('pasta'), stepsDone: 1, worked: 210 });

/** Gives Lev the command and ticks until he has done it. */
function run(state: GameState, command: Command): StepEvent[] {
  const result = dispatch(state, pause, command);
  expect(result).toMatchObject({ accepted: true });
  const events = [...result.events] as StepEvent[];
  while (lev(state).walk || lev(state).task) step(state, pause, events);
  return events;
}

describe('setting a dish aside', () => {
  it('lets Lev cut and plate a salad while the soup heats', () => {
    const state = kitchen('soup', 'pasta', 'salad');
    run(state, chop);
    run(state, toStove);
    run(state, chop);
    expect(lev(state).carrying!.dishId).toBe('pasta');
    // Without the place his full hands stop him.
    expect(dispatch(state, pause, chop)).toMatchObject({ accepted: false, reason: 'hands-full' });

    expect(run(state, setAside).map(({ type }) => type)).toContain('FOOD_SET_ASIDE');
    expect(state.aside!.dishId).toBe('pasta');
    expect(lev(state).carrying).toBeNull();
    // Its order counts as being cooked, so no station begins another.
    expect(orderTickets(state)[1]).toMatchObject({ state: 'cooking', next: 'Забрати зі стільниці', who: 'Відкладено' });
    expect(kitchenMove(state, 'cutting-board')).toMatchObject({ dishId: 'salad', number: 3 });

    run(state, chop);
    run(state, assemble);
    run(state, toPass);
    expect(state.pass.map(({ dishId }) => dishId)).toEqual(['salad']);
    expect(state.stations.stove!.food.dishId).toBe('soup');
    expect(dispatch(state, pause, toStove)).toMatchObject({ accepted: false, reason: 'not-ready' });

    run(state, takeBack);
    expect(state.aside).toBeNull();
    expect(lev(state).carrying!.dishId).toBe('pasta');
  });

  it('keeps the dish when its order is refused, and gives it to the next one', () => {
    const state = kitchen('pasta');
    lev(state).carrying = cutPasta();
    run(state, setAside);
    expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: state.orders[0]!.id }).accepted).toBe(true);
    expect(state.aside!.dishId).toBe('pasta');
    expect(state.ledger.entries.filter(({ kind }) => kind === 'waste')).toEqual([]);
    state.orders.push({ id: 'g1-9', guestId: 'g1-9', dishId: 'pasta', priceMinor: 10_000 });
    state.guests.push({ ...awaitEggs(createGameState(2)).guests[0]!, id: 'g1-9', tableId: 'table-2' });
    expect(orderTickets(state)[0]).toMatchObject({ state: 'cooking', next: 'Забрати зі стільниці' });
  });

  it('is written off once at closing', () => {
    const state = kitchen('pasta');
    lev(state).carrying = cutPasta();
    run(state, setAside);
    const { costMinor } = state.aside!;
    closeBooks(state);
    closeBooks(state);
    expect(state.aside).toBeNull();
    expect(state.ledger.entries.filter(({ kind }) => kind === 'waste').map(entry => entry.amountMinor)).toEqual([costMinor]);
  });

  it('is judged again when he gets to the counter, and any other order replaces it', () => {
    const state = kitchen('pasta');
    lev(state).carrying = cutPasta();
    dispatch(state, pause, setAside);
    expect(lev(state).walk).toMatchObject({ targetId: 'counter', errand: 'put' });
    dispatch(state, pause, toStove);
    expect(lev(state).walk).not.toHaveProperty('errand');
    dispatch(state, pause, setAside);
    state.aside = raw('soup');
    const events: StepEvent[] = [];
    while (lev(state).walk) step(state, pause, events);
    expect(events).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-1', targetId: 'counter', reason: 'aside-taken' });
    expect(lev(state).carrying!.dishId).toBe('pasta');
  });

  it('refuses what has nothing left for the stove, and drops the work he is taken from', () => {
    const state = kitchen('pasta', 'salad');
    lev(state).carrying = { ...raw('salad'), stepsDone: 1, worked: 210 };
    expect(dispatch(state, pause, setAside)).toMatchObject({ accepted: false, reason: 'nothing-to-set-aside' });
    expect(dispatch(state, pause, takeBack)).toMatchObject({ accepted: false, reason: 'nothing-aside' });
    lev(state).carrying = null;
    state.aside = cutPasta();
    dispatch(state, pause, chop);
    while (!lev(state).task!.progress) step(state, pause);
    expect(dispatch(state, pause, takeBack).events.map(({ type }) => type)).toEqual(['TASK_CANCELLED', 'WALK_ORDERED', 'STEP_DROPPED']);
    expect(lev(state).task).toBeNull();
  });
});

describe('a reload', () => {
  const reload = (state: GameState) => {
    const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    expect(read).toMatchObject({ ok: true });
    return read.ok ? read.snapshot.state : state;
  };
  const buttons = (session: ReturnType<typeof createSession>) => (JSON.parse(session.kitchenSnapshot()) as Kitchen).aside;
  const play = (session: ReturnType<typeof createSession>) => { for (let now = 0; now <= 5000; now += 100) session.frame(now); };

  it('keeps the dish set aside, to be taken with and without the flag', () => {
    const state = kitchen('pasta');
    lev(state).carrying = cutPasta();
    run(state, setAside);
    for (const shelf of [true, false]) {
      const session = createSession(() => {}, { state: reload(state), shelf });
      expect(buttons(session)).toEqual({ put: false, take: 'pasta' });
      session.takeBack();
      play(session);
      expect(session.heroes()[0]!.carrying!.dishId).toBe('pasta');
      // Nothing new is put down without the flag.
      expect(buttons(session)).toEqual({ put: shelf, take: null });
      session.setAside();
      play(session);
      expect(session.roomMarks().aside).toEqual(shelf ? { dishId: 'pasta', stepsDone: 1, number: 1 } : null);
    }
  });

  it('drops an errand to put down that was on its way when the flag is off', () => {
    const state = kitchen('pasta');
    lev(state).carrying = cutPasta();
    dispatch(state, pause, setAside);
    for (const shelf of [true, false]) {
      const session = createSession(() => {}, { state: reload(state), shelf });
      play(session);
      expect(session.heroes()[0]!.carrying === null).toBe(shelf);
    }
  });

  it('refuses a save with a dish no closed day or finished recipe can hold', () => {
    const state = kitchen('pasta');
    const reads = (change: (copy: GameState) => void) => {
      const copy = structuredClone(state);
      change(copy);
      return readSnapshot(createSnapshot(copy, 1)).ok;
    };
    expect(reads(copy => { copy.aside = cutPasta(); })).toBe(true);
    expect(reads(copy => { copy.aside = raw('pasta'); })).toBe(false);
    expect(reads(copy => { copy.aside = raw('salad'); })).toBe(false);
    expect(reads(copy => { copy.aside = cutPasta(); copy.phase = 'night'; })).toBe(false);
  });
});
