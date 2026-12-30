// Minutes long, so it sits apart from simulation.test.ts to share the cores.
import { describe, expect, it } from 'vitest';
import { familyRun, italianRun, meanRun, paybackDay, prepRun, simulate } from './simulation';

describe('what a purchase earns back', () => {
  // Eight seeds: over four, one unlucky one decides whether the mean pays back at all.
  it('pays the Italian book and the containers back within 30 days', () => {
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    const family = seeds.map(seed => simulate(seed, 30, familyRun));
    for (const [strategy, item] of [[italianRun, 'italian-book'], [prepRun, 'containers']] as const) {
      const runs = seeds.map(seed => simulate(seed, 30, strategy));
      for (const [index, run] of runs.entries()) {
        const baseline = family[index]!;
        console.log({ seed: seeds[index], strategy: strategy.name, bought: run.purchaseDays[item], payback: paybackDay(baseline, run, item), waste: run.daily.reduce((sum, day) => sum + day.wasteMinor, 0) / 100, lost: run.row.lost, baselineWaste: baseline.daily.reduce((sum, day) => sum + day.wasteMinor, 0) / 100, baselineLost: baseline.row.lost });
        expect(run.purchaseDays[item]).toBeGreaterThan(0);
        expect(run.state.items).toContain(item);
        expect(run.state.history).toHaveLength(30);
        if (strategy === prepRun) {
          expect(run.state.skills).toContain('F07');
          expect(run.state.history.reduce((sum, day) => sum + day.tally.tipsMinor, 0)).toBeGreaterThan(0);
          expect(run.log.some(event => event.type === 'FOOD_SERVED' && event.dishId === 'salad')).toBe(true);
          expect(run.row.result).toBeGreaterThan(0);
          expect(run.row.till).toBeGreaterThan(0);
          expect(run.row.prepDays).toBeGreaterThanOrEqual(20);
          expect(run.row.prepped).toBeGreaterThan(40);
        }
      }
      if (strategy === italianRun) {
        for (const dishId of ['caprese', 'bruschetta', 'mushroom-pasta', 'pizza']) {
          expect(runs.some(run => run.log.some(event => event.type === 'FOOD_SERVED' && event.dishId === dishId))).toBe(true);
        }
      }
      const together = meanRun(runs);
      const payback = paybackDay(meanRun(family), together, item);
      expect(payback).not.toBeNull();
      expect(payback).toBeGreaterThan(together.purchaseDays[item]!);
      expect(payback).toBeLessThanOrEqual(30);
    }
  }, 420_000);
});
