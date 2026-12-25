import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { heatOf } from '../../src/core/heat';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type HeroId } from '../../src/core/state';
import { awaitEggs } from './waiting';

/** A new game with both heroes and everything that happens to the stove. */
function game() {
  // Two orders in the morning, when no patience runs out: enough for a pan and a reload.
  const state = awaitEggs(createGameState(0), 2);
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
const discarded = { type: 'DISH_DISCARDED', characterId: 'hero-1', dishId: 'fried-eggs' };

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
    expect(heatOf({ dishId: 'fried-eggs', startTick: 7 }, 7 + onStove)).toEqual({ stage, doneness });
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

    expect(state.stations.stove).toEqual({ dishId: 'fried-eggs', startTick: cells * 3 });
    expect(dishEvents()).toEqual([loaded]);
  });

  it('keeps the eggs heating while the cook leaves, holding no station', () => {
    const { state, walk, arrive, tick, dishEvents } = cooking();
    const pan = structuredClone(state.stations.stove);
    walk('sink');
    arrive();
    tick(300);

    expect(state.stations.stove).toEqual(pan);
    expect(dishEvents()).toEqual([loaded]);
    expect(walk('stove', 'hero-2').accepted).toBe(true);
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

  it('lets the other hero take the pan off', () => {
    const { state, walk, arrive, until, dishEvents } = cooking();
    walk('sink');
    arrive();
    until(120);

    walk('stove', 'hero-2');
    arrive('hero-2');

    expect(state.stations.stove).toBeNull();
    expect(dishEvents()).toEqual([loaded, taken(100, 'hero-2')]);
  });
});
