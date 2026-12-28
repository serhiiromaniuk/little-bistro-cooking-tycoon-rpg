/// <reference types="node" />
// Each joint choice is worth taking (GDD §15): more money in its own build, and no ruin in the others.
// Minutes long, so it runs only by `npm run test:sim`, a file for each choice to share the cores.
import { describe, expect, it } from 'vitest';
import { findSkill } from '../../src/content/skills';
import { QUICK } from './player';
import { authorRun, familyRun, simulate, staffedRun } from './simulation';

const DAYS = 45;
const SEEDS = [7, 19, 31];
const builds = [familyRun, staffedRun, authorRun];

const prerequisitesOf = (id: string): string[] => [...new Set(findSkill(id)!.prerequisites.flatMap(before => [...prerequisitesOf(before), before]))];

export function describeChoice(choice: 'J03' | 'J04' | 'J05', own: typeof builds[number]['name']) {
  describe.skipIf(!process.env.SIM_LONG)(`${findSkill(choice)!.name} over ${DAYS} days`, () => {
    it.each(builds.flatMap(build => SEEDS.map(seed => ({ name: build.name, build, seed }))))('$name, seed $seed', ({ build, seed }) => {
      // The same path and order either way; the choice is the last thing learned.
      const before = prerequisitesOf(choice);
      const skills = [...before, ...build.skills.filter(id => !before.includes(id))];
      const without = simulate(seed, DAYS, { ...build, skills }, { habits: QUICK });
      const chosen = simulate(seed, DAYS, { ...build, skills: [...skills, choice] }, { habits: QUICK });
      expect(chosen.skillDays[choice]).toBeGreaterThan(0);
      const ratio = chosen.row.result / without.row.result;
      console.log(JSON.stringify({ choice, build: build.name, seed, learned: chosen.skillDays[choice], without: without.row.result, with: chosen.row.result, percent: +(ratio * 100).toFixed(1) }));
      if (build.name === own) {
        expect(ratio).toBeGreaterThanOrEqual(1.03);
        expect(ratio).toBeLessThanOrEqual(1.15);
      } else expect(ratio).toBeGreaterThanOrEqual(0.92);
    }, 600_000);
  });
}
