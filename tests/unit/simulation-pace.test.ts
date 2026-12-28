/// <reference types="node" />
// Minutes long, so it runs only by `npm run test:sim`, apart from simulation-r5.test.ts to share the cores.
import { describe, expect, it } from 'vitest';
import { ALONE, BY_HAND } from './player';
import { familyRun, simulate, staffedRun } from './simulation';

const SEEDS = [7, 19, 31];

// The baseline of GDD §15 «human pace»: the books, the ware and an empty house every evening are
// checked inside `simulate`, so what is asserted here is only that both ways of playing live.
describe.skipIf(!process.env.SIM_LONG)('a hundred days at a human pace', () => {
  it.each([familyRun, staffedRun].flatMap(strategy => [ALONE, BY_HAND].flatMap(habits => SEEDS.map(seed => ({ name: strategy.name, strategy, habits, byHand: habits.byHand, seed })))))('$name, hand work $byHand, seed $seed', ({ strategy, habits, byHand, seed }) => {
    const { row, state, daily, shifts, purchaseDays } = simulate(seed, 100, strategy, { habits });
    console.log(JSON.stringify({ pace: 'human', strategy: row.strategy, byHand, seed, guests: row.guests, paid: row.paid, result: row.result, till: row.till, lossDays: daily.filter(day => day.resultMinor < 0).length,
      hall: purchaseDays['larger-hall'], longDays: row.longDays, levShare: +(row.levServed / (row.levServed + row.cookServed)).toFixed(2), ...shifts }));
    expect(row.result).toBeGreaterThan(0);
    expect(row.till).toBeGreaterThan(0);
    expect([row.loans, row.supplies]).toEqual([0, 0]);
    if (strategy.shiftHours) {
      expect(state.shiftHours).toBe(15);
      expect(row.levServed / (row.levServed + row.cookServed)).toBeGreaterThanOrEqual(0.35);
    }
  }, 600_000);
});
