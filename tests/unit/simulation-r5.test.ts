/// <reference types="node" />
// The R5 check (Roadmap §8): the three builds over 100 days. Minutes long, so it runs only by `npm run test:sim`.
import { describe, expect, it, vi } from 'vitest';
import type * as clock from '../../src/core/clock';
import { guestTypes } from '../../src/content/guests';
import { findSkill } from '../../src/content/skills';
import { variants } from '../../src/content/variants';
import { ALONE, BY_HAND, QUICK } from './player';
import { authorRun, familyRun, simulate, staffedRun, type Strategy } from './simulation';

/** The core step budget of TR §6.1, in ms. Here it is measured on a desktop, so it says nothing of a phone. */
const STEP_BUDGET_MS = 3;
const LATE_FROM_DAY = 71;
const SEEDS = [7, 19, 31];

const stepMs = vi.hoisted((): number[] => []);
vi.mock('../../src/core/clock', async importOriginal => {
  const core = await importOriginal<typeof clock>();
  const step: typeof core.step = (state, pause, events) => {
    if (state.day < LATE_FROM_DAY) return core.step(state, pause, events);
    const start = performance.now();
    const moved = core.step(state, pause, events);
    stepMs.push(performance.now() - start);
    return moved;
  };
  return { ...core, step };
});

/** The author with the breakfast book too, so that all four family dishes can be found. */
const wholeBook: Strategy = {
  ...authorRun, items: ['breakfast-book', ...authorRun.items],
  familyNames: { ...authorRun.familyNames, 'pancakes-milk-cream': 'Вершкові млинці' },
};

const builds = [
  ...[familyRun, staffedRun, authorRun].flatMap(strategy => SEEDS.map(seed => ({ name: strategy.name, strategy, seed }))),
  { name: 'author, whole book', strategy: wholeBook, seed: SEEDS[0]! },
];

/** What each build earned over the hundred days, by name and seed. */
const results = new Map<string, number>();

describe.skipIf(!process.env.SIM_LONG)('R5 hundred-day builds', () => {
  it.each(builds)('$name, seed $seed', ({ strategy, seed }) => {
    stepMs.length = 0;
    const author = !!strategy.familyNames;
    const { row, state, log, daily, longDays, restoredAt } = simulate(seed, 100, strategy, { habits: QUICK, ...author && { restoreDay: 80 } });
    stepMs.sort((a, b) => a - b);
    const at = (share: number) => +stepMs[Math.floor((stepMs.length - 1) * share)]!.toFixed(3);
    const late = daily.slice(LATE_FROM_DAY - 1);
    const saveKB = (days: typeof daily) => Math.round(Math.max(...days.map(day => day.saveBytes)) / 1024);
    /** Long days on which Ostap took every order before Lev could. */
    const levIdleDays = longDays.filter(day => !day.levServed).length;
    const came = guestTypes.filter(({ id }) => state.book.totals[id]).map(({ id }) => id);
    console.log(JSON.stringify({
      ...row, lossDays: daily.filter(day => day.resultMinor < 0).length,
      lateResultPerDay: Math.round(late.reduce((sum, day) => sum + day.resultMinor, 0) / late.length / 100),
      saveKB: [saveKB(daily.slice(30, 60)), saveKB(late)], stepMs: { steps: stepMs.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) },
      levIdleDays, skills: state.skills.length, items: state.items.length, guestTypes: came.length, familyDishes: state.lab.book.length,
    }));

    results.set(`${strategy.name} ${seed}`, row.result);
    expect(row.result).toBeGreaterThan(0);
    expect(row.till).toBeGreaterThan(0);
    expect([row.loans, row.supplies]).toEqual([0, 0]);
    expect(late.reduce((sum, day) => sum + day.resultMinor, 0)).toBeGreaterThan(0);
    // The history, the book and the ledger are all trimmed, so a late save is no larger than a middle one.
    expect(saveKB(late)).toBeLessThanOrEqual(saveKB(daily.slice(30, 60)) * 1.1);
    expect(at(0.95)).toBeLessThanOrEqual(STEP_BUDGET_MS);
    // Ms. Oksana and Mr. Taras come only to a place for regulars (J05), which keystones.test covers.
    expect(came).toEqual(guestTypes.map(({ id }) => id).filter(id => state.skills.includes('J05') || (id !== 'oksana' && id !== 'taras')));
    if (strategy.shiftHours) {
      expect(state.shiftHours).toBe(15);
      expect(longDays.length).toBeGreaterThanOrEqual(80);
      for (const day of longDays) expect(Math.min(day.cookServed, day.paidAfterStop)).toBeGreaterThan(0);
      // Both heroes matter beside the cook (GDD §2): Lev cooks a good share, and on every long day.
      expect(row.levServed / (row.levServed + row.cookServed)).toBeGreaterThanOrEqual(0.35);
      expect(levIdleDays).toBe(0);
    }
    if (author) {
      expect(restoredAt).toBeGreaterThan(0);
      const names = Object.keys(strategy.familyNames!);
      expect(state.lab.book.map(entry => entry.variantId).sort()).toEqual(names.sort());
      for (const id of names) expect(log.some(event => event.type === 'FOOD_SERVED' && event.dishId === id)).toBe(true);
    }
    if (strategy === wholeBook) expect(state.lab.book).toHaveLength(variants.filter(({ quality }) => quality === 'good').length);
  }, 600_000);

  // The larger hall and fifteen hours against six (GDD §15 «growth pays off»).
  it('pays the staffed team about twice what the family earns', () => {
    for (const seed of SEEDS) {
      const ratio = results.get(`${staffedRun.name} ${seed}`)! / results.get(`${familyRun.name} ${seed}`)!;
      expect(ratio, `seed ${seed}`).toBeGreaterThanOrEqual(1.9);
      expect(ratio, `seed ${seed}`).toBeLessThanOrEqual(2.5);
    }
  });
});

// The baseline of GDD §15 «human pace»: the books, the ware and an empty house every evening are
// checked inside `simulate`, so what is asserted here is only that both ways of playing live.
describe.skipIf(!process.env.SIM_LONG)('a hundred days at a human pace', () => {
  it.each([familyRun, staffedRun].flatMap(strategy => [ALONE, BY_HAND].flatMap(habits => SEEDS.map(seed => ({ name: strategy.name, strategy, habits, byHand: habits.byHand, seed })))))('$name, hand work $byHand, seed $seed', ({ strategy, habits, byHand, seed }) => {
    const { row, state, daily, shifts, purchaseDays } = simulate(seed, 100, strategy, { habits });
    console.log(JSON.stringify({ pace: 'human', strategy: row.strategy, byHand, seed, guests: row.guests, paid: row.paid, result: row.result, till: row.till, lossDays: daily.filter(day => day.resultMinor < 0).length,
      hall: purchaseDays['larger-hall'], longDays: row.longDays, levShare: +(row.levServed / (row.levServed + row.cookServed)).toFixed(2), ...shifts }));
    expect(row.result).toBeGreaterThan(0);
    expect(row.till).toBeGreaterThan(0);
    expect([row.loans, row.supplies]).toEqual([0, 0]);
    if (strategy.shiftHours) expect(state.shiftHours).toBe(15);
  }, 600_000);
});

// The same family earns the prerequisites in ordinary play, then chooses one specialization.
describe.skipIf(!process.env.SIM_LONG)('R5 joint specializations over 30 days', () => {
  it('compares the three choices with the same seed and menu', () => {
    const choices = ['J03', 'J04', 'J05'] as const;
    const common = ['D01', 'D02', 'D06', 'D08', 'D09', 'D10', 'F01', 'F03', 'F04', 'F05', 'F14', 'F07', 'F09', 'F10'];
    const runs = choices.map(choice => {
      const strategy: Strategy = { ...familyRun, skills: [...common, choice], items: ['comfy-chairs', 'chalkboard', 'second-burner'] };
      const run = simulate(7, 30, strategy, { restoreSkill: choice, habits: QUICK });
      const learned = run.skillDays[choice];
      expect(learned).toBeGreaterThan(0);
      expect(learned).toBeLessThan(30);
      expect(run.restoredAt).toBeGreaterThan(0);
      expect(choices.filter(id => run.state.skills.includes(id))).toEqual([choice]);
      expect(run.daily.slice(learned!).every(day => day.upkeepMinor === (choice === 'J04' ? 10_000 + findSkill('J04')!.upkeepMinor! : 10_000))).toBe(true);
      expect(run.row.upkeep).toBe(30 * 100 + (choice === 'J04' ? (30 - learned!) * findSkill('J04')!.upkeepMinor! / 100 : 0));
      expect(run.row.result).toBeGreaterThan(0);
      console.log(JSON.stringify({ choice, learned, paid: run.row.paid, lost: run.row.lost, upkeep: run.row.upkeep, profit: run.row.result }));
      return run;
    });
    expect(runs[1]!.menus).toEqual(runs[0]!.menus);
    expect(runs[2]!.menus).toEqual(runs[0]!.menus);
    const regulars = runs[2]!;
    for (const type of ['oksana', 'taras']) {
      const served = regulars.state.book.orders.filter(order => order.type === type && order.servedTick !== null);
      expect(served.length, type).toBeGreaterThan(0);
      expect(served.some(order => regulars.log.some(event => event.type === 'ORDER_PAID' && event.orderId === order.id)), type).toBe(true);
    }
  }, 600_000);
});
