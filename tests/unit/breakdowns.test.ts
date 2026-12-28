import { describe, expect, it } from 'vitest';
import { contentTexts, validateNames } from '../../scripts/validate-content';
import { faults } from '../../src/content/breakdowns';
import { dishes, type Step } from '../../src/content/dishes';
import { breakdownOf } from '../../src/core/breakdowns';
import { districtDays } from '../../src/core/district';

const seeds = [0, 1, 0xffff_ffff, ...Array.from({ length: 40 }, (_, i) => Math.imul(i + 1, 2_654_435_761) >>> 0)];
const days = Array.from({ length: 200 }, (_, i) => i + 1);
const owned = [[], ['second-burner'], ['dishwasher'], ['second-burner', 'dishwasher']];
const runsWith = (items: readonly string[]) => seeds.map(seed => days.map(day => breakdownOf(seed, day, items)));
const everything = runsWith(owned[3]!);

describe('breakdownOf', () => {
  it('depends only on what it is given', () => {
    expect([...days].reverse().map(day => breakdownOf(seeds[5]!, day, owned[3]!))).toEqual([...everything[5]!].reverse());
    expect(new Set(everything.map(run => JSON.stringify(run))).size).toBe(seeds.length);
  });

  it('is rare, never before Day 8, and three clear days from any other major event', () => {
    everything.forEach((run, i) => {
      const district = districtDays(seeds[i]!, days.length + 3);
      const broken = days.filter(day => run[day - 1]);
      const major = days.filter(day => district[day - 1]!.event?.major);
      const heavy = [...broken, ...major, ...[201, 202, 203].filter(day => district[day - 1]!.event?.major)].sort((a, b) => a - b);
      expect(broken.length).toBeGreaterThan(3);
      expect(broken.length).toBeLessThan(30);
      expect(Math.min(...broken)).toBeGreaterThanOrEqual(8);
      // No day has two, and no two days are closer than four apart.
      expect(Math.min(...heavy.slice(1).map((day, j) => day - heavy[j]!))).toBeGreaterThanOrEqual(4);
    });
  });

  it('never leaves a dish of the menu without a way to cook it', () => {
    for (const items of owned) {
      const stations: Record<Step, string[]> = {
        take: ['dry-shelf', 'fridge', 'tea-corner'], chop: ['cutting-board'], mix: ['counter'], assemble: ['counter'], plate: ['counter'],
        heat: items.includes('second-burner') ? ['stove', 'stove2'] : ['stove'],
      };
      for (const breakdown of runsWith(items).flat()) {
        if (breakdown?.mode !== 'out') continue;
        for (const step of new Set(dishes.flatMap(dish => dish.steps))) expect(stations[step].some(id => id !== breakdown.fault.id), `${breakdown.fault.id} ${step}`).toBe(true);
        // The dishes need clean ware: one way to wash is left.
        expect(breakdown.fault.id).not.toBe('sink');
      }
    }
  });

  it('breaks only what is there, and the same day whatever else is owned', () => {
    owned.forEach(items => runsWith(items).forEach((run, i) => run.forEach((breakdown, day) => {
      if (!breakdown) return;
      expect(!breakdown.fault.needs || items.includes(breakdown.fault.needs)).toBe(true);
      expect(breakdown.fault.id).toBe(everything[i]![day]!.fault.id);
      expect(breakdown.repairMinor).toBe(everything[i]![day]!.repairMinor);
    })));
  });

  it('takes a stove out only when the second one can stand in', () => {
    const stove = (items: string[]) => runsWith(items).flat().filter(breakdown => breakdown?.fault.id === 'stove').map(breakdown => breakdown!.mode);
    expect(new Set(stove([]))).toEqual(new Set(['slow']));
    expect(new Set(stove(['second-burner']))).toEqual(new Set(['out']));
  });

  it('brings every fault with a repair price in whole tens of hryvnias within its range', () => {
    const all = everything.flat().flatMap(breakdown => breakdown ? [breakdown] : []);
    expect(new Set(all.map(({ fault }) => fault.id))).toEqual(new Set(faults.map(({ id }) => id)));
    for (const { fault, repairMinor, stillWorks } of all) {
      expect(repairMinor % 1000).toBe(0);
      expect(repairMinor).toBeGreaterThanOrEqual(fault.repairMinor.from);
      expect(repairMinor).toBeLessThanOrEqual(fault.repairMinor.to);
      expect(stillWorks).toBeTruthy();
    }
  });

  it('speaks Ukrainian', () => {
    const texts = contentTexts();
    for (const { headline, forecast } of faults) expect(texts.map(([, text]) => text)).toEqual(expect.arrayContaining([headline, forecast]));
    expect(validateNames(texts)).toEqual([]);
  });
});
