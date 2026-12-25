import { describe, expect, it } from 'vitest';
import { demandOffsets, flow } from '../../src/core/demand';

describe('demand', () => {
  it('integrates twelve guests on Day 2 and concentrates them in the lunch wave', () => {
    const offsets = demandOffsets(65, 3, 2, 7200);
    expect(offsets).toHaveLength(12);
    expect(offsets.filter(t => t >= 3600 && t < 6000)).toHaveLength(6);
    expect(offsets.filter(t => t < 2400)).toHaveLength(3);
  });
  it('clamps menu and hourly flow to capacity, including both waves', () => {
    expect(flow(65, 3, 2, 12 * 60)).toBeGreaterThan(flow(65, 3, 2, 11 * 60));
    expect(flow(65, 3, 2, 18 * 60)).toBe(flow(65, 3, 2, 12 * 60));
    for (let minute = 0; minute < 1440; minute++) expect(flow(100, 100, 1, minute)).toBeLessThanOrEqual(1.8);
    expect(flow(65, 100, 100, 0)).toBeCloseTo(2 * 1.3 * 0.75);
  });
});
