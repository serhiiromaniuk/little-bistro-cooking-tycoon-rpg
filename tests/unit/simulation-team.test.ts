/// <reference types="node" />
// Growth pays (GDD §15): in the larger hall with long days, a third or fourth worker earns their
// wage. Minutes long, so it runs only by `npm run test:sim`.
import { describe, expect, it } from 'vitest';
import { ALONE, QUICK } from './player';
import { simulate, staffedRun, type Strategy } from './simulation';

const DAYS = 45;
const SEEDS = [7, 19, 31];
/** The pace the wages were tuned at, and a human one. */
const PACES = [QUICK, ALONE];

/** Taras and Ostap alone; the extra hands come once the hall is open: before that there is no work to pay them from. */
const pairRun: Strategy = { ...staffedRun, crew: ['helper-1', 'cook-1'] };
const withSofia: Strategy = { ...pairRun, later: ['waiter-1'] };
const withOlia: Strategy = { ...pairRun, later: ['assistant-1'], items: [...pairRun.items, 'containers'] };
const allFour: Strategy = { ...withOlia, later: ['waiter-1', 'assistant-1'] };

describe.skipIf(!process.env.SIM_LONG)('T34 a larger team over 45 days', () => {
  it.each(SEEDS.flatMap(seed => PACES.map(habits => ({ seed, habits, reaction: habits.reaction }))))('seed $seed, a reaction of $reaction ticks', ({ seed, habits }) => {
    const [pair, sofia, olia, four] = [pairRun, withSofia, withOlia, allFour].map(strategy => {
      const { row, state, longDays } = simulate(seed, DAYS, strategy, { habits });
      expect(state.built).toContain('larger-hall');
      expect(state.shiftHours).toBe(15);
      expect(state.staff.filter(worker => worker.works)).toHaveLength(2 + (strategy.later?.length ?? 0));
      expect([row.loans, row.supplies]).toEqual([0, 0]);
      // Both heroes matter beside any team (GDD §2).
      expect(row.levServed / (row.levServed + row.cookServed)).toBeGreaterThanOrEqual(0.35);
      expect(longDays.filter(day => !day.levServed)).toHaveLength(0);
      return row;
    });
    console.log(JSON.stringify({ seed, reaction: habits.reaction, pair: [pair!.paid, pair!.result], sofia: [sofia!.paid, sofia!.result], olia: [olia!.paid, olia!.result], four: [four!.paid, four!.result] }));
    expect(sofia!.result).toBeGreaterThanOrEqual(pair!.result);
    expect(olia!.result).toBeGreaterThanOrEqual(pair!.result);
    expect(four!.result).toBeGreaterThanOrEqual(pair!.result * 1.05);
    expect(sofia!.paid).toBeGreaterThan(pair!.paid);
  }, 600_000);
});
