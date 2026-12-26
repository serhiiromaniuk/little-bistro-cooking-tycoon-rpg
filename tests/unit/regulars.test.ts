import { describe, expect, it } from 'vitest';
import { findDish } from '../../src/content/dishes';
import { nextVisitDay, startRegular } from '../../src/core/book';
import { dispatch, type Command } from '../../src/core/commands';
import { advanceGuests, dayForecast, demandPlan, mealTicks, planDay, regularVisit } from '../../src/core/guests';
import { refuseOrder, takeOrderAtTable, takeSeatedOrders, useTarget } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { chooseDish } from '../../src/core/recipes';
import { serviceTicks } from '../../src/core/shift';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { plated, takeWares } from './waiting';

const run = (state: GameState, command: Command) => expect(dispatch(state, createPauseController(), command)).toMatchObject({ accepted: true });
const mira = (state: GameState) => state.characters[1]!;
const regularOf = (state: GameState) => state.guests.find(guest => guest.type === 'regular')!;

function morning(seed = 1, day = 8): GameState {
  const state = createGameState(seed);
  Object.assign(state, { day, phase: 'service' });
  return state;
}

function until(state: GameState, done: () => boolean): void {
  for (let i = 0; i < 2000 && !done(); i++) { state.tick++; advanceGuests(state); }
  expect(done()).toBe(true);
}

/** Opens the day with the regular alone and brings him to a table. */
function seatRegular(state: GameState): string {
  planDay(state);
  state.arrivals = state.arrivals.filter(arrival => arrival.type === 'regular');
  expect(state.arrivals).toHaveLength(1);
  state.tick = state.arrivals[0]!.tick - 1;
  until(state, () => state.guests.some(guest => guest.phase === 'ordering'));
  return regularOf(state).tableId!;
}

/** Serves what was ordered at once and takes the money. */
function serveAndCharge(state: GameState, tableId: string): void {
  mira(state).carrying = plated(100, state.orders[0]!.dishId);
  takeWares(state);
  useTarget(state, mira(state), tableId);
  until(state, () => regularOf(state).phase === 'paying');
  useTarget(state, mira(state), 'cash-desk');
}

function nextMorning(state: GameState): void {
  Object.assign(state, { phase: 'night', guests: [], arrivals: [], orders: [] });
  run(state, { type: 'START_NEXT_DAY' });
  run(state, { type: 'OPEN_BISTRO' });
}

describe('the regular', () => {
  it('first comes on Day 8, once, on the same seeded tick as the forecast', () => {
    for (let seed = 0; seed < 50; seed++) {
      const early = morning(seed, 7);
      planDay(early);
      expect(early.arrivals.some(arrival => arrival.type === 'regular' || arrival.type === 'freelancer')).toBe(false);
      const state = morning(seed);
      const forecast = regularVisit(state, serviceTicks(state))!;
      const plan = demandPlan(state, serviceTicks(state));
      planDay(state);
      const found = state.arrivals.filter(arrival => arrival.type === 'regular');
      expect(found).toEqual([{ id: found[0]!.id, type: 'regular', patience: 2200, ...forecast }]);
      expect(state.arrivals.map(arrival => arrival.tick)).toEqual(plan);
      expect(new Set(state.arrivals.map(arrival => arrival.id)).size).toBe(state.arrivals.length);
    }
  });

  it('keeps the first dish served as his usual and is offered it on the next day, gaining loyalty', () => {
    const state = morning(3);
    const table = seatRegular(state);
    useTarget(state, mira(state), table);
    const first = state.orders[0]!.dishId;
    serveAndCharge(state, table);
    expect(state.regular).toEqual({ loyalty: 4, favorite: first, lastDay: 8 });
    expect(regularVisit(state, serviceTicks(state))).toBeNull();
    nextMorning(state);
    const again = seatRegular(state);
    // Whatever the generator says, it is the usual.
    state.rngState = 12345;
    const events = useTarget(state, mira(state), again);
    expect(events).toContainEqual({ type: 'USUAL_OFFERED', guestId: regularOf(state).id, dishId: first });
    expect(state.orders[0]!.dishId).toBe(first);
    serveAndCharge(state, again);
    expect(state.regular).toEqual({ loyalty: 5, favorite: first, lastDay: 9 });
    expect(state.book.visits.regular).toBeUndefined();
  });

  it.each([
    ['on the stop list', (state: GameState) => { state.items.push('chalkboard'); state.stopList = ['toast']; }],
    ['out of stock', (state: GameState) => { state.batches = state.batches.filter(batch => batch.ingredientId !== 'bread'); }],
    ['dearer than the budget', (state: GameState) => { state.prices.toast = 50_000; }],
  ])('is offered another dish when the usual is %s, and keeps the usual', (_, spoil) => {
    const state = morning();
    state.regular = { loyalty: 4, favorite: 'toast', lastDay: 8 - 1 };
    const table = seatRegular(state);
    spoil(state);
    const events = useTarget(state, mira(state), table);
    // Fried eggs are hearty like the toast; tea is not.
    expect(events).toContainEqual({ type: 'USUAL_MISSING', guestId: regularOf(state).id, dishId: 'toast', offeredId: 'fried-eggs' });
    expect(regularOf(state).substituted).toBe(true);
    // Offered before he asked, so the missing usual costs no patience.
    expect(regularOf(state).patience).toBeGreaterThan(2100);
    serveAndCharge(state, table);
    expect(state.regular).toMatchObject({ favorite: 'toast', loyalty: 4 });
  });

  it('takes a new usual once the old one has left the menu', () => {
    const state = morning();
    state.regular = { loyalty: 4, favorite: 'toast', lastDay: 7 };
    state.menu = ['tea'];
    const table = seatRegular(state);
    useTarget(state, mira(state), table);
    serveAndCharge(state, table);
    expect(state.regular.favorite).toBe('tea');
  });

  it('is not known to the electronic queue, which waits for Mira, nor to a waiter', () => {
    const state = morning();
    state.regular = { loyalty: 3, favorite: 'toast', lastDay: 7 };
    state.items.push('e-queue');
    seatRegular(state);
    expect(takeSeatedOrders(state)).toEqual([]);
    expect(state.orders).toEqual([]);
    // The usual is not to be had, which Mira would talk over; the waiter does not know there is one.
    state.menu = ['tea'];
    const events = takeOrderAtTable(state, regularOf(state).tableId!);
    expect(events.map(({ type }) => type)).toContain('ORDER_TAKEN');
    expect(events.some(({ type }) => type.startsWith('USUAL'))).toBe(false);
    expect(regularOf(state).substituted).toBeFalsy();
  });

  it('comes less often after being sent away, and the usual is never a guess', () => {
    const state = morning();
    const table = seatRegular(state);
    useTarget(state, mira(state), table);
    refuseOrder(state, state.orders[0]!.id);
    expect(state.regular).toEqual({ loyalty: 2, favorite: null, lastDay: 8 });
    expect(nextVisitDay(state.regular, 9)).toBe(10);
    nextMorning(state);
    expect(state.arrivals.some(arrival => arrival.type === 'regular')).toBe(false);
    nextMorning(state);
    expect(state.arrivals.some(arrival => arrival.type === 'regular')).toBe(true);
    expect(nextVisitDay({ ...startRegular(), loyalty: 0, lastDay: 8 }, 9)).toBe(12);
  });

  it('is remembered through a save, and an impossible memory is refused', () => {
    const state = morning();
    state.phase = 'night';
    state.regular = { loyalty: 4, favorite: 'toast', lastDay: 8 };
    const read = (regular: GameState['regular']) => readSnapshot(createSnapshot({ ...state, regular }, 1, new Date(0).toISOString()));
    const good = read(state.regular);
    expect(good.ok && good.snapshot.state.regular).toEqual(state.regular);
    for (const regular of [{ loyalty: 6, favorite: null, lastDay: 8 }, { loyalty: 3, favorite: 'toast', lastDay: null }, { loyalty: 3, favorite: 'stew', lastDay: 8 }, { loyalty: 3, favorite: null, lastDay: 9 }]) {
      expect(read(regular).ok).toBe(false);
    }
  });
});

describe('the freelancer', () => {
  it('is forecast and drawn from Day 8 only', () => {
    const before = morning(5, 7), after = morning(5, 8);
    expect(dayForecast(before, serviceTicks(before)).byType.freelancer).toBe(0);
    expect(dayForecast(after, serviceTicks(after)).byType.freelancer).toBeGreaterThan(0);
    const seen = Array.from({ length: 100 }, (_, seed) => { const state = morning(seed); planDay(state); return state.arrivals; }).flat();
    expect(seen.filter(arrival => arrival.type === 'freelancer').length / seen.length).toBeGreaterThan(0.05);
  });

  it('mostly asks for the drink and sits longer than anyone', () => {
    let teas = 0;
    for (let seed = 0; seed < 300; seed++) {
      if (chooseDish(createGameState(seed), { type: 'freelancer', budgetMinor: 9000 })!.tags.includes('drink')) teas++;
    }
    // Three dishes on the first menu: an even draw would give a hundred.
    expect(teas).toBeGreaterThan(150);
    expect(findDish('tea')!.tags).toContain('drink');
    expect(mealTicks('freelancer')).toBeGreaterThan(mealTicks('couple'));
  });
});
