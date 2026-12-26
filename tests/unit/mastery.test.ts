// Recipe mastery (TR §3.3 «T25 mastery») and the books that hold recipes (GDD §5).
import { describe, expect, it } from 'vitest';
import { dishes, masteryOf } from '../../src/content/dishes';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { eveningReport } from '../../src/core/day';
import { createPauseController } from '../../src/core/pause';
import { qualityOf } from '../../src/core/recipes';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, takeWares } from './waiting';

const send = (state: GameState, command: Command) => dispatch(state, createPauseController(), command);

function loaded(state: GameState): GameState {
  const save = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!save.ok) throw Error(save.reason);
  return save.snapshot.state;
}

/** Mira takes passively made eggs to the guest who waits for them; returns their quality. */
function serveEggs(state: GameState): number {
  awaitEggs(state);
  state.phase = 'service';
  state.characters[1]!.carrying = { ...plated(), platedTick: state.tick };
  takeWares(state);
  expect(send(state, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' }).accepted).toBe(true);
  const events: StepEvent[] = [];
  const pause = createPauseController();
  for (let i = 0; i < 100 && state.characters[1]!.carrying; i++) step(state, pause, events);
  const served = events.find(event => event.type === 'FOOD_SERVED');
  if (served?.type !== 'FOOD_SERVED') throw Error('not served');
  return served.quality;
}

describe('recipe mastery', () => {
  it.each([[0, 'знайомство', 0, 3], [2, 'знайомство', 0, 1], [3, 'освоєння', 3, 5], [7, 'освоєння', 3, 1], [8, 'стабільність', 6, 7], [14, 'стабільність', 6, 1], [15, 'майстерність', 10, null], [99, 'майстерність', 10, null]] as const)(
    'after %i servings is «%s»', (servings, name, bonus, left) => {
      expect(masteryOf(servings)).toMatchObject({ name, bonus });
      expect(masteryOf(servings).next?.servings ?? null).toBe(left);
    });

  // Passive eggs on time are worth 79.
  it.each([[0, 79], [2, 79], [3, 82], [7, 82], [8, 85], [14, 85], [15, 89]])('adds to the quality of a dish served %i times before', (servings, quality) => {
    const state = createGameState(1);
    if (servings) state.mastery['fried-eggs'] = servings;
    expect(serveEggs(state)).toBe(quality);
    expect(state.mastery).toEqual({ 'fried-eggs': servings + 1 });
    expect(loaded(state).mastery).toEqual(state.mastery);
  });

  it('never takes the quality over 100', () => {
    expect(qualityOf({ ...plated(), boosted: 210 }, 0, 10)).toBe(100);
  });

  it('names at the evening only the dish that moved up today', () => {
    const state = createGameState(1);
    Object.assign(state.mastery, { 'fried-eggs': 2, tea: 8, toast: 1 });
    state.tally.served.toast = 1;
    serveEggs(state);
    expect(eveningReport(loaded(state)).mastered).toEqual([{ dishId: 'fried-eggs', stage: 'освоєння', bonus: 3 }]);
  });

  it.each([{ borsch: 1 }, { tea: 0 }, { tea: 1.5 }, []])('refuses a save with mastery %j', mastery => {
    const state = createGameState(1);
    Object.assign(state, { mastery });
    expect(readSnapshot(createSnapshot(state, 1))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe.each(['breakfast-book', 'italian-book'] as const)('the %s', book => {
  const recipes = dishes.filter(dish => dish.book === book).map(dish => dish.id);
  function night() {
    const state = createGameState(1);
    Object.assign(state, { phase: 'night', skills: ['F05'], cashMinor: 300_000 });
    state.ledger.openingMinor = 300_000;
    return state;
  }
  const buy = (state: GameState) => send(state, { type: 'BUY_ITEM', itemId: book });
  const sell = (state: GameState) => send(state, { type: 'SELL_ITEM', itemId: book });
  const cook = (state: GameState, dishIds: string[]) => send(state, { type: 'SET_MENU', dishIds });

  it('opens its recipes, teaches them once and takes them away when sold', () => {
    const state = night();
    expect(cook(state, recipes)).toMatchObject({ accepted: false, reason: 'unknown-dish' });
    expect(buy(state).accepted).toBe(true);
    expect(state.growth['hero-1'].today).toBe(25 * recipes.length);
    expect(cook(state, recipes).accepted).toBe(true);
    for (const dishId of recipes) expect(send(state, { type: 'SET_PRICE', dishId, priceMinor: 12_000 }).accepted).toBe(true);

    const again = loaded(state);
    expect(again).toEqual(state);
    expect(sell(again)).toMatchObject({ accepted: false, reason: 'empty-menu' });
    cook(again, [...recipes, 'tea']);
    expect(sell(again).accepted).toBe(true);
    expect(again.menu).toEqual(['tea']);
    expect(cook(again, recipes)).toMatchObject({ accepted: false, reason: 'unknown-dish' });

    const rebought = loaded(again);
    expect(buy(rebought).accepted).toBe(true);
    expect(rebought.growth['hero-1'].today).toBe(25 * recipes.length);
    expect(cook(rebought, recipes).accepted).toBe(true);
    expect(loaded(rebought)).toEqual(rebought);
  });
});
