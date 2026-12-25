import { describe, expect, it } from 'vitest';
import { contentTexts, validateDistrict, validateNames } from '../../scripts/validate-content';
import { districtEvents, MAX_DEMAND_PERCENT, MIN_DEMAND_PERCENT, weathers } from '../../src/content/district';
import { guestTypes } from '../../src/content/guests';
import { demandPercent, districtOf, type District } from '../../src/core/district';

const seeds = [0, 1, 0xffff_ffff, ...Array.from({ length: 60 }, (_, i) => Math.imul(i + 1, 2_654_435_761) >>> 0)];
const days = Array.from({ length: 200 }, (_, i) => i + 1);
const runs = seeds.map(seed => days.map(day => districtOf(seed, day)));
const all = runs.flat();
const ids = (run: readonly District[]) => run.map(({ weather, event }) => `${weather.id}/${event?.id ?? '-'}`);

describe('districtOf', () => {
  it('depends only on the seed and the day, whatever was asked before', () => {
    seeds.slice(0, 5).forEach((seed, i) => {
      expect(ids([...days].reverse().map(day => districtOf(seed, day)))).toEqual(ids(runs[i]!).reverse());
    });
    expect(new Set(runs.map(run => ids(run).join())).size).toBe(seeds.length);
  });

  it('is quiet until Day 8 and has news from then on', () => {
    for (const run of runs) {
      for (const { weather, event } of run.slice(0, 7)) {
        expect(event).toBeNull();
        expect(weather.effects).toEqual([]);
      }
    }
    expect(runs.some(run => run[7]!.event)).toBe(true);
    expect(runs.some(run => run[7]!.weather.effects.length)).toBe(true);
  });

  it('keeps three clear days between two major events', () => {
    const gaps = runs.flatMap(run => {
      const major = days.filter(day => run[day - 1]!.event?.major);
      expect(major.length).toBeGreaterThan(10);
      return major.slice(1).map((day, i) => day - major[i]!);
    });
    expect(Math.min(...gaps)).toBe(4);
  });

  it('never prints the same event two days running', () => {
    for (const run of runs) {
      run.forEach(({ event }, i) => { if (event) expect(run[i - 1]?.event?.id).not.toBe(event.id); });
    }
  });

  it('brings every weather and every event', () => {
    expect(weathers.length).toBeGreaterThanOrEqual(4);
    expect(districtEvents.length).toBeGreaterThanOrEqual(10);
    expect(new Set(all.map(({ weather }) => weather.id))).toEqual(new Set(weathers.map(({ id }) => id)));
    expect(new Set(all.flatMap(({ event }) => event ? [event.id] : []))).toEqual(new Set(districtEvents.map(({ id }) => id)));
  });

  it('keeps demand within bounds at every hour for every guest', () => {
    const met = new Map(all.map(district => [ids([district])[0]!, district]));
    for (const district of met.values()) {
      for (let hour = 0; hour < 24; hour++) {
        for (const { id } of guestTypes) {
          const percent = demandPercent(district, hour * 60, id);
          expect(percent).toBeGreaterThanOrEqual(MIN_DEMAND_PERCENT);
          expect(percent).toBeLessThanOrEqual(MAX_DEMAND_PERCENT);
        }
      }
    }
  });
});

describe('demandPercent', () => {
  const district: District = {
    weather: weathers.find(({ id }) => id === 'rain')!,
    event: districtEvents.find(({ id }) => id === 'exams')!,
  };

  it('adds up what concerns the guest at that hour', () => {
    expect(demandPercent(district, 9 * 60, 'student')).toBe(145);
    expect(demandPercent(district, 12 * 60 + 59, 'student')).toBe(145);
    expect(demandPercent(district, 13 * 60, 'student')).toBe(85);
    expect(demandPercent(district, 9 * 60, 'grandma')).toBe(70);
    expect(demandPercent(district, 9 * 60, 'office')).toBe(85);
  });
});

describe('district content', () => {
  it('is valid and in Ukrainian', () => {
    expect(validateDistrict(weathers, districtEvents)).toEqual([]);
    const texts = contentTexts().filter(([owner]) => [...weathers, ...districtEvents].some(({ id }) => id === owner));
    expect(validateNames(texts)).toEqual([]);
    expect(texts.length).toBeGreaterThanOrEqual(2 * (weathers.length + districtEvents.length));
  });

  it('rejects effects out of range', () => {
    const [first, ...rest] = districtEvents;
    const broken = (effects: (typeof districtEvents)[number]['effects']) => validateDistrict(weathers, [{ ...first!, effects }, ...rest]);
    expect(broken([{ percent: 0 }])).toContain('fair: percent must be a whole change');
    expect(broken([{ percent: 10, hours: { from: 14, to: 14 } }])).toContain('fair: invalid hours');
    expect(broken([{ percent: 10, hours: { from: 18, to: 24 } }])).toContain('fair: nothing changes during the shift');
    expect(broken([{ percent: -70 }])).toContain('clear+fair: demand of student out of bounds');
    expect(broken([{ percent: 150 }])).toContain('clear+fair: demand of student out of bounds');
  });
});
