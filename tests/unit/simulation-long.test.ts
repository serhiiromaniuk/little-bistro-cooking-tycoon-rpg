import { describe, expect, it } from 'vitest';
import { familyRun, hiringRun, simulate } from './simulation';

// Apart from simulation.test.ts only so that the two files run side by side.
describe('hundred-day player simulations', () => {
  it('runs 100 days without deadlock', () => {
    const runs = [simulate(4, 100, familyRun), simulate(4, 100, hiringRun)];
    console.table(runs.map(run => run.row));
    for (const { row } of runs) expect(row.result).toBeGreaterThan(0);
  }, 120_000);
});
