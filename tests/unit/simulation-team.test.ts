/// <reference types="node" />
// Growth pays (GDD §15): in the larger hall with long days, a third or fourth worker earns their
// wage. Minutes long, so it runs only by `npm run test:sim`.
import { describe, expect, it } from 'vitest';
import { simulate, staffedRun, type Strategy } from './simulation';

const DAYS = 45;
const SEEDS = [7, 19, 31];
/** A decision every 0.5 s and every 3 s. */
const INTERVALS = [5, 30];

/** The extra hands come once the hall is open: before that there is no work to pay them from. */
const withSofia: Strategy = { ...staffedRun, later: ['waiter-1'] };
const withOlia: Strategy = { ...staffedRun, later: ['assistant-1'], items: [...staffedRun.items, 'containers'] };
const allFour: Strategy = { ...withOlia, later: ['waiter-1', 'assistant-1'] };

describe.skipIf(!process.env.SIM_LONG)('T34 a larger team over 45 days', () => {
  it.each(SEEDS.flatMap(seed => INTERVALS.map(interval => ({ seed, interval }))))('seed $seed, every $interval ticks', ({ seed, interval }) => {
    const [pair, sofia, olia, four] = [staffedRun, withSofia, withOlia, allFour].map(strategy => {
      const { row, state, longDays } = simulate(seed, DAYS, strategy, { interval });
      expect(state.built).toContain('larger-hall');
      expect(state.shiftHours).toBe(15);
      expect(state.staff.filter(worker => worker.works)).toHaveLength(2 + (strategy.later?.length ?? 0));
      expect([row.loans, row.supplies]).toEqual([0, 0]);
      // Both heroes matter beside any team (GDD §2).
      expect(row.levServed / (row.levServed + row.cookServed)).toBeGreaterThanOrEqual(0.35);
      expect(longDays.filter(day => !day.levServed)).toHaveLength(0);
      return row;
    });
    console.log(JSON.stringify({ seed, interval, pair: [pair!.paid, pair!.result], sofia: [sofia!.paid, sofia!.result], olia: [olia!.paid, olia!.result], four: [four!.paid, four!.result] }));
    expect(sofia!.result).toBeGreaterThanOrEqual(pair!.result);
    expect(olia!.result).toBeGreaterThanOrEqual(pair!.result);
    expect(four!.result).toBeGreaterThanOrEqual(pair!.result * 1.05);
    expect(sofia!.paid).toBeGreaterThan(pair!.paid);
  }, 600_000);
});
