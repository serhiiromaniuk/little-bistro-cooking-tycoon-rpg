import { describe, expect, it } from 'vitest';
import { simulate } from './simulation';

describe('long-running player simulations', () => {
  it('keeps valid, reconciled games through 30 and 100 days', () => {
    for (const interval of [5, 30] as const) {
      const rows = [1, 2].map(seed => simulate(seed, 30, interval));
      if (interval === 5) rows.push(simulate(4, 100, interval));
      console.log(`Strategy: one decision every ${interval / 10}s`);
      console.table(rows);
      for (const row of rows) {
        expect(row.paid + row.losses).toBe(row.guests);
        expect(row.paid).toBeGreaterThan(0);
        expect(row.result).toBeGreaterThan(0);
      }
    }
  }, 20_000);
});
