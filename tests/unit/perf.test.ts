import { describe, expect, it } from 'vitest';
import { PerfSampler, percentile, SampleRing } from '../../src/platform/perf';

describe('performance samples', () => {
  it('uses nearest-rank percentiles and handles empty samples', () => {
    expect(percentile([], 0.95)).toBeNull();
    const values = Array.from({ length: 20 }, (_, i) => 20 - i);
    expect(percentile(values, 0.5)).toBe(10);
    expect(percentile(values, 0.95)).toBe(19);
  });
  it('retains only the most recent 1800 intervals', () => {
    const ring = new SampleRing();
    for (let i = 0; i < 1802; i++) ring.add(i);
    expect(ring.snapshot()).toHaveLength(1800);
    expect([...ring.snapshot()].sort((a, b) => a - b)).toEqual(Array.from({ length: 1800 }, (_, i) => i + 2));
  });
  it('summarizes drawn intervals and input to the next draw', () => {
    const sampler = new PerfSampler();
    sampler.draw(0); sampler.input(5); sampler.draw(20); sampler.draw(80);
    expect(sampler.summary()).toMatchObject({ samples: 2, averageFps: 25, frameP50Ms: 20, frameP95Ms: 60, slowFrameShare: 0.5, inputLatencyP95Ms: 15 });
  });
});
