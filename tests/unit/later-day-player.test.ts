// A player follows the same hints as the day-one player, with a two-second reaction.
import { afterAll, expect, it } from 'vitest';
import { ingredients } from '../../src/content/ingredients';
import { findOperation } from '../../src/content/operations';
import { createGameState } from '../../src/core/state';
import { ALONE, BY_HAND, createMeter, playDay } from './player';

const SEEDS = [1, 2, 3, 4, 5];
const additions = ['salad', 'pasta', 'soup', 'hot-sandwich'];
/** Days 6 and 7 bring no dish of Lev's own; the breakfast book adds pancakes. */
const newest = (day: number) => additions[day - 2] ?? 'pancakes';
/** The record against Playtest2 §3 «paper run»; T58 balances it. */
const rows: Record<string, unknown>[] = [];
afterAll(() => console.table(rows));

it.each([1, 2, 3, 4, 5, 6, 7].flatMap(day => [ALONE, BY_HAND].map(habits => ({ day, habits, byHand: habits.byHand }))))
('plays day $day across five seeds, hand work $byHand', ({ day, habits }) => {
  const meter = createMeter();
  let newDishServed = 0, paid = 0, lost = 0, revenueMinor = 0, resultMinor = 0;
  for (const seed of SEEDS) {
    const state = createGameState(seed);
    state.day = day;
    state.menu.push(...additions.slice(0, day - 1));
    if (day > 5) {
      state.menu.push('pancakes');
      state.items.push('breakfast-book');
    }
    // Isolate service from the preceding nights' shopping and expiry.
    state.batches = ingredients.map(({ id, unitCostMinor }) => ({ id, ingredientId: id, count: 40, unitCostMinor, expiresDay: null }));
    // Ends with nothing stranded, and with ware, food and till reconciled.
    const { report } = playDay(state, habits, meter);
    newDishServed += report.tally.served[newest(day)] ?? 0;
    paid += report.tally.paid;
    lost += Object.values(report.tally.lost).reduce((sum, count) => sum + count!, 0);
    revenueMinor += report.revenueMinor;
    resultMinor += report.resultMinor;
  }
  if (day > 1) expect(newDishServed).toBeGreaterThan(0);
  // Five fixed seeds: protect the observed gains without fixing each individual outcome.
  const minimumPaid = habits.byHand ? [40, 61, 63, 65, 62, 65, 65] : [40, 59, 60, 59, 59, 61, 61];
  expect(paid).toBeGreaterThanOrEqual(minimumPaid[day - 1]!);
  if (!habits.byHand && day >= 4) expect(paid / (paid + lost)).toBeGreaterThanOrEqual(0.85);
  const each = (sum: number) => +(sum / SEEDS.length).toFixed(1);
  const { lost: causes, longestHeld, orders, ...measured } = meter.result();
  rows.push({ day, work: habits.byHand ? 'by hand' : 'alone', paid: each(paid), lost: each(lost), servedPercent: Math.round(100 * paid / (paid + lost)), causes: JSON.stringify(causes),
    revenue: each(revenueMinor / 100), result: each(resultMinor / 100), ...measured, held: longestHeld.ticks / 10, heldBy: `${longestHeld.who} ${longestHeld.what}` });
});

it('keeps kitchen work at 4.5 seconds alone and 2.3 seconds with strokes', () => {
  for (const id of ['chop', 'mix', 'assemble']) {
    const operation = findOperation(id)!;
    expect(operation.work / operation.passiveRate).toBe(45);
    expect(Math.ceil(operation.work / operation.boostRate)).toBe(23);
  }
});
