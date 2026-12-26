import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { day1Gift, gainXp, levelCost } from '../../src/core/growth';
import { post } from '../../src/core/ledger';
import { useTarget } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { qualityOf } from '../../src/core/recipes';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, takeWares } from './waiting';

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(result.reason);
  return result.snapshot.state;
}

/** One step away from the evening: the house is empty and the service is over. */
function closing(day: number, salesMinor: number): GameState {
  const state = createGameState(1);
  Object.assign(state, { day, tick: 10_000, phase: 'closing', phaseStartTick: 9999 });
  post(state, 'sale', salesMinor, 'order');
  return state;
}

function end(state: GameState): StepEvent[] {
  const events: StepEvent[] = [];
  step(state, createPauseController(), events);
  expect(state.phase).toBe('evening');
  return events.filter(event => event.type === 'LEVEL_UP' || event.type === 'STORY_REWARD');
}

describe('experience and levels', () => {
  it('awards the salad unlock once at night, independent of the menu and reloads', () => {
    let state = createGameState(1);
    state.phase = 'evening';
    state.growth['hero-1'].xp = 10;
    const pause = createPauseController();
    expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' })).toMatchObject({ accepted: true, events: [
      { type: 'NIGHT_STARTED' }, { type: 'LEVEL_UP', characterId: 'hero-1', level: 2 },
    ] });
    expect(state.growth['hero-1']).toEqual({ level: 2, xp: 5, sp: 1, today: 25 });
    expect(state.growth['hero-2'].today).toBe(0);
    state = reload(state);
    expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted).toBe(false);
    expect(dispatch(state, pause, { type: 'SET_MENU', dishIds: ['salad'] }).accepted).toBe(true);
    expect(dispatch(state, pause, { type: 'SET_MENU', dishIds: ['tea'] }).accepted).toBe(true);
    expect(dispatch(state, pause, { type: 'SET_MENU', dishIds: ['salad'] }).accepted).toBe(true);
    expect(reload(state).growth['hero-1'].today).toBe(25);
  });

  it.each([[2, 'pasta'], [3, 'soup'], [4, 'hot-sandwich']])('awards the unlock of the night of Day %i, for %s, once', (day) => {
    let state = createGameState(1);
    Object.assign(state, { day, phase: 'evening' });
    const pause = createPauseController();
    expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted).toBe(true);
    state = reload(state);
    expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted).toBe(false);
    expect(state.growth['hero-1'].today).toBe(25);
  });

  it('does not grant past unlocks retroactively to a loaded later game', () => {
    let state = createGameState(1);
    // Day 5 is past the last timed recipe.
    Object.assign(state, { day: 5, phase: 'night' });
    state = reload(state);
    const pause = createPauseController();
    expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted).toBe(false);
    expect(dispatch(state, pause, { type: 'START_NEXT_DAY' }).accepted).toBe(true);
    state.phase = 'evening';
    expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted).toBe(true);
    expect(reload(state).growth['hero-1'].today).toBe(0);
  });

  it('takes more for each level and carries the rest over', () => {
    expect([1, 2, 3].map(levelCost)).toEqual([30, 45, 60]);
    const state = createGameState(1);
    expect(gainXp(state, 'hero-1', 29)).toEqual([]);
    expect(gainXp(state, 'hero-1', 1)).toEqual([{ type: 'LEVEL_UP', characterId: 'hero-1', level: 2 }]);
    expect(state.growth['hero-1']).toEqual({ level: 2, xp: 0, sp: 1, today: 30 });
    expect(state.growth['hero-2']).toEqual({ level: 1, xp: 0, sp: 0, today: 0 });
  });

  it('gives two levels from one gain', () => {
    const state = createGameState(1);
    expect(gainXp(state, 'hero-2', 80)).toEqual([2, 3].map(level => ({ type: 'LEVEL_UP', characterId: 'hero-2', level })));
    expect(state.growth['hero-2']).toEqual({ level: 3, xp: 5, sp: 2, today: 80 });
    expect(reload(state)).toEqual(state);
  });

  it.each([[0, 79, 5], [3, 80, 8]])('gives the cook XP for a dish boosted by %i: quality %i, %i XP', (boosted, quality, xp) => {
    const state = awaitEggs(createGameState(1));
    state.phase = 'service';
    const server = state.characters[1]!;
    server.carrying = { ...plated(), boosted };
    takeWares(state);
    expect(qualityOf(server.carrying, state.tick)).toBe(quality);
    // Carried by the daughter, cooked by the father.
    expect(useTarget(state, server, 'table-1')).toMatchObject([{ type: 'FOOD_SERVED', quality }]);
    expect([state.growth['hero-1'].today, state.growth['hero-2'].today]).toEqual([xp, 0]);
    useTarget(state, server, 'table-1');
    expect(reload(state).growth['hero-1'].today).toBe(xp);
  });

  it('gives the daughter XP for a payment at the desk and reports the level with it', () => {
    const state = awaitEggs(createGameState(1));
    state.phase = 'service';
    state.growth['hero-2'].xp = 25;
    Object.assign(state.guests[0]!, { phase: 'paying', tableId: null, cell: { x: 9, y: 6 } });
    const events = useTarget(state, state.characters[1]!, 'cash-desk');
    expect(events.map(event => event.type)).toEqual(['ORDER_PAID', 'GUEST_LEFT', 'LEVEL_UP']);
    expect(state.growth['hero-2']).toEqual({ level: 2, xp: 0, sp: 1, today: 5 });
    expect(state.growth['hero-1'].today).toBe(0);
  });

  it('awards a warned visit once on delivery, including after reload', () => {
    let state = awaitEggs(createGameState(1));
    state.phase = 'service';
    state.skills = ['D03', 'D04'];
    state.guests[0]!.warned = true;
    state.characters[1]!.carrying = plated();
    takeWares(state);
    state = reload(state);
    expect(useTarget(state, state.characters[1]!, 'table-1')).toContainEqual(expect.objectContaining({ type: 'FOOD_SERVED', warned: true }));
    expect(state.growth['hero-2'].today).toBe(5);
    state = reload(state);
    useTarget(state, state.characters[1]!, 'table-1');
    expect(reload(state).growth['hero-2'].today).toBe(5);
  });
});

describe('the evening', () => {
  it('rewards a profitable day once, however often it is loaded', () => {
    // No recipe unlocks after Day 5, whose XP would hide the bonus.
    let state = closing(5, 10_001);
    end(state);
    for (let i = 0; i < 3; i += 1) {
      state = reload(state);
      expect(step(state, createPauseController())).toBe(false);
    }
    const pause = createPauseController();
    dispatch(state, pause, { type: 'GO_TO_NIGHT' });
    state = reload(state);
    expect(Object.values(state.growth).map(({ xp, today }) => [xp, today])).toEqual([[15, 15], [15, 15]]);
    dispatch(state, pause, { type: 'START_NEXT_DAY' });
    // The XP stays; only what counts as today's starts again.
    expect(Object.values(reload(state).growth).map(({ xp, today }) => [xp, today])).toEqual([[15, 0], [15, 0]]);
  });

  it.each([10_000, 0])('gives no bonus without a profit (sales %i)', (sales) => {
    const state = closing(2, sales);
    end(state);
    expect(Object.values(state.growth).map(({ today }) => today)).toEqual([0, 0]);
  });

  it('gives the daughter 1 SP at the end of Day 1 once', () => {
    let state = closing(1, 0);
    expect(end(state)).toEqual([{ type: 'STORY_REWARD', characterId: 'hero-2' }]);
    state = reload(state);
    expect(step(state, createPauseController())).toBe(false);
    expect(day1Gift(state)).toEqual([]);
    expect([state.growth['hero-1'].sp, state.growth['hero-2'].sp]).toEqual([0, 1]);
  });

  it('gives no gift to a daughter who has SP, also one earned by the profit of that evening', () => {
    const state = closing(1, 20_000);
    state.growth['hero-2'].xp = 20;
    expect(end(state)).toEqual([{ type: 'LEVEL_UP', characterId: 'hero-2', level: 2 }]);
    expect(state.growth['hero-2'].sp).toBe(1);
  });

  it('gives no gift after Day 1', () => {
    const state = closing(2, 0);
    expect(end(state)).toEqual([]);
    expect(state.growth['hero-2'].sp).toBe(0);
  });
});
