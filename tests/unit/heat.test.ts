import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { heatOf, stoveSign } from '../../src/core/heat';
import { hintOf } from '../../src/core/story';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type HeroId } from '../../src/core/state';
import { awaitEggs, pan, raw } from './waiting';

/** A new game with both heroes and everything that happens to the stove. */
function game() {
  // Two orders in the morning, when no patience runs out: enough for a pan and a reload.
  const state = awaitEggs(createGameState(0), 2);
  state.characters[0]!.carrying = raw();
  const pause = createPauseController();
  const events: StepEvent[] = [];
  const walk = (targetId: string, characterId: HeroId = 'hero-1') => {
    const result = dispatch(state, pause, { type: 'WALK', characterId, targetId });
    events.push(...result.events as StepEvent[]);
    return result;
  };
  const tick = (count: number) => {
    for (let i = 0; i < count; i += 1) step(state, pause, events);
  };
  const hero = (id: HeroId = 'hero-1') => state.characters.find((character) => character.id === id)!;
  const arrive = (id: HeroId = 'hero-1') => {
    while (hero(id).walk) tick(1);
  };
  /** Ticks on until the pan has been on the stove that long. */
  const until = (onStove: number) => tick(state.stations.stove!.startTick + onStove - state.tick);
  const dishEvents = () => events.filter(({ type }) => type.startsWith('DISH_'));
  return { state, events, walk, tick, hero, arrive, until, dishEvents };
}

/** hero-1 has just put the eggs on and stands at the stove. */
function cooking() {
  const session = game();
  session.walk('stove');
  session.arrive();
  return session;
}

const loaded = { type: 'DISH_LOADED', characterId: 'hero-1', dishId: 'fried-eggs' };
const taken = (doneness: number, characterId: HeroId = 'hero-1') => ({ type: 'DISH_TAKEN', characterId, dishId: 'fried-eggs', doneness });
const discarded = { type: 'DISH_DISCARDED', characterId: 'hero-1', dishId: 'fried-eggs', costMinor: 2400 };

describe('swapping at the stove', () => {
  const raw = { dishId: 'soup', stepsDone: 2, boosted: 0, worked: 240, doneness: null, platedTick: null, costMinor: 2900 };

  it('puts the food that goes on next in the place of the dish that is ready', () => {
    const { state, hero, until, walk, dishEvents } = cooking();
    hero().carrying = { ...raw };
    until(50);
    expect(walk('stove')).toMatchObject({ accepted: false, reason: 'not-ready' });
    until(120);
    expect(walk('stove')).toMatchObject({ accepted: true });
    expect(hero().carrying).toMatchObject({ dishId: 'fried-eggs', stepsDone: 2, doneness: 100, costMinor: 2400 });
    expect(state.stations.stove).toEqual({ food: raw, startTick: state.tick });
    expect(dishEvents()).toEqual([loaded, taken(100), { ...loaded, dishId: 'soup' }]);
  });

  it('is what the hints lead to, but a free burner comes first', () => {
    const { state, hero, until } = cooking();
    hero().carrying = { ...raw };
    state.story.learned = ['open'];
    until(120);
    expect(hintOf(state)).toMatchObject({ lessonId: 'take', targetId: 'stove' });
    state.items = ['second-burner'];
    expect(hintOf(state)).toMatchObject({ lessonId: 'load', targetId: 'stove2' });
    // A burnt pan is emptied before the food goes on.
    state.items = [];
    until(280);
    expect(hintOf(state)).toMatchObject({ lessonId: 'load', targetId: 'stove' });
  });
});

describe('heat stages', () => {
  it.each([
    [0, 'heating', null],
    [119, 'heating', null],
    [120, 'ready', 100],
    [199, 'ready', 100],
    [200, 'overcooking', 100],
    [202, 'overcooking', 99],
    [240, 'overcooking', 70],
    [279, 'overcooking', 41],
    [280, 'burnt', null],
    [10_000, 'burnt', null],
  ])('after %i ticks on the stove is %s', (onStove, stage, doneness) => {
    expect(heatOf(pan(7), 7 + onStove)).toEqual({ stage, doneness });
  });
});

// The ticks of the fried eggs: warning, ready, overcooking and burning (TR §3.3 «T22 prices», F03 and F04).
describe.each([
  [[], null, 120, 200, 280],
  [['F01', 'F03'], null, 120, 212, 292],
  [['F01', 'F03', 'F04'], 100, 120, 220, 300],
  // F04 adds its own share whether or not F03 is there.
  [['F04'], 100, 120, 208, 288],
])('the stove with skills %j', (skills: string[], warning, ready, over, burnt) => {
  const sign = (onStove: number) => stoveSign(pan(7), 7 + onStove, skills);
  const stage = (onStove: number) => heatOf(pan(7), 7 + onStove, skills).stage;

  it('changes its sign and stage at exact ticks', () => {
    expect([ready - 21, ready - 20, ready - 1].map(sign)).toEqual(warning === null ? ['heating', 'heating', 'heating'] : ['heating', 'soon', 'soon']);
    if (warning !== null) expect(warning).toBe(ready - 20);
    // The warning is only a sign: the food is still heating.
    expect([ready - 20, ready - 1].map(stage)).toEqual(['heating', 'heating']);
    expect([ready, over - 1, over, burnt - 1, burnt].map(sign)).toEqual(['ready', 'ready', 'overcooking', 'overcooking', 'burnt']);
    expect(heatOf(pan(7), 7 + burnt - 1, skills).doneness).toBe(41);
  });
});

describe.each([
  ['pasta', 200, 120, 120, 3500],
  ['soup', 300, 200, 200, 2900],
  ['hot-sandwich', 120, 80, 80, 3000],
] as const)('%s on the stove', (dishId, heating, ready, over, cost) => {
  it.each([
    [heating - 1, 'heating', null],
    [heating, 'ready', 100],
    [heating + ready - 1, 'ready', 100],
    [heating + ready + over / 2, 'overcooking', 70],
    [heating + ready + over - 1, 'overcooking', 41],
    [heating + ready + over, 'burnt', null],
  ])('after %i ticks is %s', (onStove, stage, doneness) => {
    expect(heatOf(pan(7, dishId), 7 + onStove)).toEqual({ stage, doneness });
  });

  it('is wasted with its cost once burnt', () => {
    const { state, walk, arrive, dishEvents } = game();
    state.tick = heating + ready + over;
    state.stations.stove = pan(0, dishId);
    walk('stove');
    arrive();
    expect(dishEvents()).toEqual([{ type: 'DISH_DISCARDED', characterId: 'hero-1', dishId, costMinor: cost }]);
    expect(state.ledger.entries).toMatchObject([{ kind: 'waste', amountMinor: cost }]);
    expect(state.stations.stove).toBeNull();
  });
});

describe('using the stove', () => {
  it('puts the eggs on at the tick the hero arrives, not at the tap', () => {
    const { state, walk, tick, hero, dishEvents } = game();
    walk('stove');
    const cells = hero().walk!.path.length;

    tick(cells * 3 - 1);
    expect(state.stations.stove).toBeNull();
    tick(1);

    expect(state.stations.stove).toEqual(pan(cells * 3));
    expect(dishEvents()).toEqual([loaded]);
  });

  it('keeps the eggs heating while the cook leaves, holding no station', () => {
    const { state, walk, arrive, tick, dishEvents } = cooking();
    const before = structuredClone(state.stations.stove);
    walk('sink');
    arrive();
    tick(300);

    expect(state.stations.stove).toEqual(before);
    expect(dishEvents()).toEqual([loaded]);
  });

  it.each([
    [120, taken(100)],
    [199, taken(100)],
    [200, taken(100)],
    [279, taken(41)],
    [280, discarded],
  ])('ends a pan tapped after %i ticks', (onStove, event) => {
    const { state, walk, until, dishEvents } = cooking();
    until(onStove);

    walk('stove');

    expect(state.stations.stove).toBeNull();
    expect(dishEvents()).toEqual([loaded, event]);
  });

  it('rejects a tap one tick before the eggs are ready', () => {
    const { state, walk, until, dishEvents } = cooking();
    until(119);

    expect(walk('stove')).toMatchObject({ accepted: false, reason: 'not-ready' });
    expect(state.stations.stove).not.toBeNull();
    expect(dishEvents()).toEqual([loaded]);
  });

  it.each([
    // hero-1 comes back from the sink, so the tap and the arrival are several ticks apart.
    { tapped: 199, expected: (arrived: number) => taken(100 - Math.floor((60 * (arrived - 200)) / 80)) },
    { tapped: 279, expected: () => discarded },
  ])('judges a tap after $tapped ticks on arrival', ({ tapped, expected }) => {
    const { state, walk, arrive, until, dishEvents } = cooking();
    walk('sink');
    arrive();
    const { startTick } = state.stations.stove!;
    until(tapped);

    walk('stove');
    expect(dishEvents()).toEqual([loaded]);
    arrive();

    const arrived = state.tick - startTick;
    expect(arrived).toBeGreaterThan(tapped + 1);
    expect(dishEvents()).toEqual([loaded, expected(arrived)]);
  });

  it('leaves the pan to the cook', () => {
    const { state, walk, until, dishEvents } = cooking();
    until(120);
    const before = structuredClone(state);

    expect(walk('stove', 'hero-2')).toMatchObject({ accepted: false, reason: 'other-hero' });

    expect(state).toEqual(before);
    expect(dishEvents()).toEqual([loaded]);
  });
});

it('keeps two core pan timers and ticket coverage independent', async () => {
  const { useStove, stoveRejection } = await import('../../src/core/heat');
  const { uncoveredOrders } = await import('../../src/core/orders');
  const state = awaitEggs(createGameState(0), 2);
  const cook = state.characters[0]!;
  cook.carrying = raw();
  expect(stoveRejection(state, cook)).toBeNull();
  useStove(state, cook);
  state.tick = 50;
  cook.carrying = raw();
  expect(stoveRejection(state, cook, 'stove2')).toBeNull();
  useStove(state, cook, 'stove2');
  expect(uncoveredOrders(state)).toHaveLength(0);
  state.tick = 120;
  expect(heatOf(state.stations.stove!, state.tick).stage).toBe('ready');
  expect(heatOf(state.stations.stove2!, state.tick).stage).toBe('heating');
  useStove(state, cook);
  expect(state.stations.stove).toBeNull();
  expect(state.stations.stove2).not.toBeNull();
  expect(cook.carrying?.dishId).toBe('fried-eggs');
});
