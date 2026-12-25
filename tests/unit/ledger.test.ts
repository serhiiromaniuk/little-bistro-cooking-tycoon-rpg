import { expect, it } from 'vitest';
import { dispatch } from '../../src/core/commands';
import { closeBooks, daySums, post } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { cooked, pan, plated, raw, takeWares } from './waiting';

it.each(['sale', 'cogs'] as const)('refuses a second %s for an order, including after reload', kind => {
  const state = createGameState(1);
  expect(post(state, kind, 2400, 'g1-1')).toBe(true);
  const before = structuredClone(state);
  expect(post(state, kind, 2400, 'g1-1')).toBe(false);
  expect(state).toEqual(before);
  const result = readSnapshot(createSnapshot(state, 1));
  if (!result.ok) throw Error('save rejected');
  expect(post(result.snapshot.state, kind, 2400, 'g1-1')).toBe(false);
  expect(result.snapshot.state).toEqual(before);
});

it('posts waste without moving cash and rejects invalid or unaffordable entries', () => {
  const state = createGameState(1);
  expect(post(state, 'waste', 2400, 'fried-eggs')).toBe(true);
  expect(state.cashMinor).toBe(90000);
  const before = structuredClone(state);
  expect(post(state, 'purchase', 90001, 'batch')).toBe(false);
  expect(post(state, 'sale', -1, 'order')).toBe(false);
  expect(state).toEqual(before);
});

it('books a D07 purchase at the discounted amount', () => {
  const state = createGameState(1);
  Object.assign(state, { phase: 'night', skills: ['D06', 'D07'] });
  dispatch(state, createPauseController(), { type: 'BUY_STOCK', lines: [{ ingredientId: 'water', count: 10 }] });
  expect(state.ledger.entries).toMatchObject([{ kind: 'purchase', amountMinor: 950 }]);
  expect(state.cashMinor).toBe(state.ledger.openingMinor - 950);
});

/** A till that opened the day with this much. */
function till(cashMinor: number) {
  const state = createGameState(1);
  state.cashMinor = state.ledger.openingMinor = cashMinor;
  return state;
}

it('writes off the food on the stove, in hands and on the pass, and dirties the wares under it', () => {
  const state = createGameState(1);
  state.stations.stove = pan(0);
  state.characters[0]!.carrying = cooked();
  // Being plated, so the task has to go with the food.
  state.characters[0]!.task = { operationId: 'assemble', targetId: 'counter', stage: 'working', mode: 'passive', progress: 1, boostTicks: 0, boosted: 0, dishId: 'fried-eggs' };
  state.characters[1]!.carrying = plated(100, 'tea');
  state.pass = [plated(), plated(100, 'toast'), { ...raw('tea'), costMinor: 0 }];
  takeWares(state);
  expect(closeBooks(state)).toEqual([{ type: 'BOOKS_CLOSED', day: 1, wasteMinor: 9600, upkeepMinor: 10_000 }]);
  expect(state).toMatchObject({ stations: { stove: null }, pass: [], cashMinor: 80_000 });
  expect(state.characters.map(({ carrying, task }) => [carrying, task])).toEqual([[null, null], [null, null]]);
  expect(state.wares).toEqual({ plate: { clean: 4, dirty: 2 }, cup: { clean: 1, dirty: 1 } });
  expect(state.ledger.entries.map(({ kind, entityId, amountMinor }) => [kind, entityId, amountMinor])).toEqual([
    ['waste', 'fried-eggs', 2400], ['waste', 'fried-eggs', 2400], ['waste', 'tea', 600], ['waste', 'fried-eggs', 2400], ['waste', 'toast', 1800],
    ['upkeep', '1', 10_000],
  ]);
});

it('takes the upkeep once a day, also after a reload', () => {
  const state = createGameState(1);
  closeBooks(state);
  const before = structuredClone(state);
  expect(closeBooks(state)).toEqual([]);
  expect(state).toEqual(before);
  const result = readSnapshot(createSnapshot(state, 1));
  if (!result.ok) throw Error('save rejected');
  expect(closeBooks(result.snapshot.state)).toEqual([]);
  expect(result.snapshot.state).toEqual(before);
});

it.each([2500, 0])('takes only what an almost empty till of %i holds', cashMinor => {
  const state = till(cashMinor);
  expect(closeBooks(state)).toMatchObject([{ upkeepMinor: cashMinor }]);
  expect(state.cashMinor).toBe(0);
  expect(closeBooks(state)).toEqual([]);
  expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
});

it('ends the day of GDD §10, without its wages, with 1200 ₴ in the till', () => {
  const state = till(85_000);
  post(state, 'sale', 90_000, 'g1-1');
  post(state, 'cogs', 26_000, 'g1-1');
  state.characters[0]!.carrying = plated(100, 'tea');
  state.pass = [plated()];
  takeWares(state);
  closeBooks(state);
  state.phase = 'night';
  expect(dispatch(state, createPauseController(), { type: 'BUY_STOCK', lines: [{ ingredientId: 'cheese', count: 10 }, { ingredientId: 'eggs', count: 5 }] }).accepted).toBe(true);
  // T17 buys items; the ledger already books them.
  post(state, 'equipment', 25_000, 'chalkboard');
  const sum = (kind: string) => state.ledger.entries.reduce((total, e) => e.kind === kind ? total + e.amountMinor : total, 0);
  expect(['sale', 'cogs', 'waste', 'upkeep', 'purchase', 'equipment'].map(sum)).toEqual([90_000, 26_000, 3000, 10_000, 20_000, 25_000]);
  expect(state.cashMinor).toBe(120_000);
});

it('writes off both independent pans once at closing', () => {
  const state = createGameState(1);
  state.stations.stove = pan(0);
  state.stations.stove2 = pan(0);
  closeBooks(state);
  expect(state.ledger.entries.filter(entry => entry.kind === 'waste')).toHaveLength(2);
  expect(state.stations.stove).toBeNull();
  expect(state.stations.stove2).toBeNull();
  closeBooks(state);
  expect(state.ledger.entries.filter(entry => entry.kind === 'waste')).toHaveLength(2);
});

it('brings a resale into the till, apart from revenue, and saves it', () => {
  const state = createGameState(1);
  expect(post(state, 'resale', 4000, 'plant')).toBe(true);
  // The same thing can be bought and sold again.
  expect(post(state, 'resale', 4000, 'plant')).toBe(true);
  expect(state.cashMinor).toBe(state.ledger.openingMinor + 8000);
  expect(daySums(state.ledger)).toMatchObject({ resaleMinor: 8000, revenueMinor: 0 });
  expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state } });
  const old = createSnapshot(state, 1) as any;
  delete old.state.soldItems; delete old.state.loan;
  expect(readSnapshot({ ...old, schemaVersion: 33 })).toEqual({ ok: false, reason: 'corrupt' });
});

it('moves cash for a loan and its payment, apart from revenue', () => {
  const state = createGameState(1);
  expect(post(state, 'loan', 40_000, 'loan-1')).toBe(true);
  expect(post(state, 'loan', 40_000, 'loan-1')).toBe(false);
  expect(post(state, 'repayment', 5_000, '1')).toBe(true);
  expect(post(state, 'repayment', 5_000, '1')).toBe(false);
  expect(state.cashMinor).toBe(state.ledger.openingMinor + 35_000);
  expect(daySums(state.ledger)).toMatchObject({ loanMinor: 40_000, repaymentMinor: 5_000, revenueMinor: 0, resaleMinor: 0 });
});
