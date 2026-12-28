import { describe, expect, it } from 'vitest';
import { allStaffRun, authorRun, familyRun, hallRun, hiringRun, italianRun, paybackDay, prepRun, simulate, staffedRun, terraceRun } from './simulation';
import { ALONE, BY_HAND, QUICK } from './player';

/** Orders, waits and losses of a run, for the baseline in GDD §15. */
const measured = ({ row, shifts: { longestHeld, lost, ...shifts } }: ReturnType<typeof simulate>) =>
  ({ strategy: row.strategy, seed: row.seed, days: row.days, guests: row.guests, paid: row.paid, result: row.result, lost: JSON.stringify(lost), ...shifts, held: longestHeld.ticks / 10, by: `${longestHeld.who} ${longestHeld.what}` });

/** Average the daily books before looking for payback. One seed alone can move it by weeks. */
function mean(runs: ReturnType<typeof simulate>[]) {
  return {
    daily: runs[0]!.daily.map((day, i) => ({ ...day, resultMinor: runs.reduce((sum, run) => sum + run.daily[i]!.resultMinor, 0) / runs.length })),
    purchaseDays: Object.fromEntries(Object.keys(runs[0]!.purchaseDays).map(item => [item, Math.max(...runs.map(run => run.purchaseDays[item]!))])),
  };
}

// The books, XP, bounds and the absence of deadlock are checked inside `simulate`.
describe('long-running player simulations', () => {
  // Two seconds from seeing a move to tapping it (player.ts).
  it.each([{ habits: ALONE, seeds: [1, 2, 3, 4] }, { habits: BY_HAND, seeds: [1, 2] }].map(play => ({ ...play, byHand: play.habits.byHand })))('keeps both strategies alive for 30 days, hand work $byHand', ({ habits, seeds }) => {
    const family = seeds.map(seed => simulate(seed, 30, familyRun, { habits }));
    const hiring = seeds.slice(0, 2).map(seed => simulate(seed, 30, hiringRun, { habits }));
    console.table([...family, ...hiring].map(run => run.row));
    console.table([...family, ...hiring].map(measured));
    if (!habits.byHand) {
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
        const together = mean(runs);
        const payback = paybackDay(mean(family), together, item);
        expect(payback).not.toBeNull();
        expect(payback).toBeGreaterThan(together.purchaseDays[item]!);
        expect(payback).toBeLessThanOrEqual(30);
      }
    }
    for (const { row, state } of [...family, ...hiring]) {
      expect(row.result).toBeGreaterThan(0);
      expect(row.till).toBeGreaterThan(0);
      expect(state.history).toHaveLength(30);
    }
    for (const { state, row } of family) {
      expect(state.staff).toEqual([]);
      expect(state.items).toContain('second-burner');
      expect([row.wages, row.cleared, row.carried, row.washed]).toEqual([0, 0, 0, 0]);
    }
    for (const { state, row } of hiring) {
      expect(state.skills).toContain('D11');
      expect(state.items).toEqual(expect.arrayContaining(['dishwasher', 'e-queue']));
      expect(state.staff).toMatchObject([{ id: 'helper-1' }]);
      expect(row.wages).toBeGreaterThan(0);
      expect(row.cleared).toBeGreaterThan(0);
      expect(row.carried).toBeGreaterThan(0);
    }
    // About 50 s on its own, more beside the other files.
  }, 150_000);

  it('counts payback only from the morning after the purchase', () => {
    const daily = (results: number[]) => results.map(resultMinor => ({ resultMinor, wasteMinor: 0, lost: 0, saveBytes: 0 }));
    const baseline = { daily: daily([0, 0, 10_000, 10_000, 10_000]) };
    const run = { daily: daily([100_000, 100_000, 20_000, 20_000, 20_000]), purchaseDays: { 'italian-book': 2 } };
    expect(paybackDay(baseline, run, 'italian-book')).toBe(5);
    expect(paybackDay(baseline, { ...run, daily: run.daily.slice(0, 4) }, 'italian-book')).toBeNull();
    expect(paybackDay(baseline, { ...run, purchaseDays: {} }, 'italian-book')).toBeNull();
  });

  it('runs 30 days with the larger hall', () => {
    const { row, state, log } = simulate(1, 30, hallRun);
    console.table([row]);
    expect(state.built).toEqual(['larger-hall']);
    expect(log.some(event => event.type === 'GUEST_SEATED' && Number(event.tableId.slice('table-'.length)) > 2)).toBe(true);
    expect(row.result).toBeGreaterThan(0);
    expect(row.till).toBeGreaterThan(0);
    expect(state.history).toHaveLength(30);
  }, 30_000);

  it.each([{ habits: ALONE, seeds: [7, 19, 31] }, { habits: QUICK, seeds: [31] }])('pays the terrace back by Day 40, seeds $seeds', ({ habits, seeds }) => {
    const family = seeds.map(seed => simulate(seed, 45, familyRun, { habits }));
    const terrace = seeds.map(seed => simulate(seed, 45, terraceRun, { habits }));
    for (const run of terrace) {
      expect(run.state.built).toEqual(['terrace']);
      expect(run.log.some(event => event.type === 'GUEST_SEATED' && (event.tableId === 'table-7' || event.tableId === 'table-8'))).toBe(true);
    }
    const day = paybackDay(mean(family), mean(terrace), 'terrace');
    console.log({ seeds, reaction: habits.reaction, day });
    expect(day).not.toBeNull();
    expect(day).toBeLessThanOrEqual(40);
  }, 300_000);

  it('runs 30 days with all four workers', () => {
    const { row, state, log } = simulate(1, 30, allStaffRun);
    console.table([row]);
    expect(state.staff.map(worker => worker.id).sort()).toEqual(['assistant-1', 'cook-1', 'helper-1', 'waiter-1']);
    for (const id of ['helper-1', 'waiter-1', 'cook-1']) {
      expect(log.some(event => event.type === 'WORKER_DONE' && event.workerId === id)).toBe(true);
    }
    expect(state.assistantPrep).toEqual({ dishId: 'salad', count: 2 });
    expect(row.wages).toBeGreaterThan(0);
    expect(row.fullStaffDays).toBeGreaterThan(0);
    expect(row.assistantPrepped).toBeGreaterThan(0);
    expect(state.history).toHaveLength(30);
  }, 30_000);

  // At a human pace the hall is paid for in the third week.
  it.each([{ seed: 1, habits: ALONE }, { seed: 2, habits: ALONE }, { seed: 1, habits: BY_HAND }].map(play => ({ ...play, byHand: play.habits.byHand })))('pays for a fifteen-hour day with a trained cook and a larger hall, seed $seed, hand work $byHand', ({ seed, habits }) => {
    const run = simulate(seed, 40, staffedRun, { habits });
    const { row, state, log, longDays } = run;
    console.table([row]);
    console.table([measured(run)]);
    expect(state.training.taught).toEqual(['salad']);
    expect(state.built).toEqual(['larger-hall']);
    expect(log.some(event => event.type === 'GUEST_SEATED' && Number(event.tableId.slice('table-'.length)) > 2)).toBe(true);
    expect(state.shiftHours).toBe(15);
    // A long day needs the washing carried and done after Lev stops.
    expect(state.staff.map(({ id, works }) => `${id} ${works}`).sort()).toEqual(['assistant-1 true', 'cook-1 true', 'helper-1 true']);
    expect(longDays.length).toBeGreaterThanOrEqual(10);
    // Both kitchens and the hall go on: Lev cooks until he stops, and the orders after that are paid.
    for (const day of longDays) {
      expect(day.levServed).toBeGreaterThan(0);
      expect(day.cookServed).toBeGreaterThan(0);
      expect(day.paidAfterStop).toBeGreaterThan(0);
    }
    expect(row.cleared).toBeGreaterThan(0);
    expect(row.carried).toBeGreaterThan(0);
    expect(row.washed).toBeGreaterThan(0);
    expect(row.wages).toBeGreaterThan(0);
    // Results are after wages and upkeep.
    expect(longDays.reduce((sum, day) => sum + day.resultMinor, 0)).toBeGreaterThan(0);
    expect(row.result).toBeGreaterThan(0);
    expect(row.till).toBeGreaterThan(0);
    expect(state.book.orders.length).toBeGreaterThan(0);
    expect(state.history).toHaveLength(30);
  }, 60_000);

  it.each([1, 2])('runs an author’s kitchen from a new game and goes on from its save, seed %i', (seed) => {
    const { row, state, log, restoredAt } = simulate(seed, 40, authorRun, { restoreDay: 15 });
    console.table([row]);
    // A save made with a family dish on order plays on as the game that was never closed.
    expect(restoredAt).toBeGreaterThan(0);
    const unbroken = simulate(seed, 40, authorRun);
    expect(log).toEqual(unbroken.log);
    expect(state).toEqual(unbroken.state);

    expect(log).toContainEqual({ type: 'SKILL_ALLOCATED', skillId: 'J01' });
    // Toast, salad and soup: one swap of each makes a dish and the other is only a lesson.
    expect(row.trials).toBe(6);
    expect(row.trialsCost).toBeGreaterThan(0);
    const names = authorRun.familyNames!;
    expect(Object.fromEntries(state.lab.book.map(({ variantId, name }) => [variantId, name]))).toEqual(names);
    for (const id of Object.keys(names)) {
      expect(state.menu).toContain(id);
      expect(state.mastery[id]).toBeGreaterThan(0);
    }
    expect(Math.max(...Object.keys(names).map(id => state.mastery[id]!))).toBeGreaterThanOrEqual(15);
    // The family dishes have taken the place of the ones they came from.
    for (const id of ['toast', 'salad', 'soup']) expect(state.menu).not.toContain(id);
    expect(state.prices['toast-cheese-mozzarella']).toBe(8600);
    expect(row.familySold).toBeGreaterThan(40);
    expect(row.result).toBeGreaterThan(0);
    expect(row.till).toBeGreaterThan(0);
    expect(state.history).toHaveLength(30);
  }, 60_000);

  it('cooks every family dish often, on the mean of four seeds', () => {
    // Guests draw their dishes, so one seed alone gives the soup anything from 6 to 27 orders.
    const runs = [1, 2, 3, 4].map(seed => simulate(seed, 40, authorRun));
    for (const id of Object.keys(authorRun.familyNames!)) {
      expect(runs.reduce((sum, { state }) => sum + state.mastery[id]!, 0) / runs.length).toBeGreaterThanOrEqual(8);
    }
  }, 120_000);

  it('recovers from a short till with the loan and pays it back', () => {
    const { row, state } = simulate(3, 30, familyRun, { splurgeNights: [1, 2] });
    console.table([row]);
    expect(row.loans).toBe(1);
    expect(row.repaid).toBe(400);
    expect(state.loan).toMatchObject({ owedMinor: 0 });
    expect(row.till).toBeGreaterThan(200);
  }, 20_000);

  it.each([ALONE, BY_HAND].map(habits => ({ habits, byHand: habits.byHand })))('replays a seed to the same events and state, hand work $byHand', ({ habits }) => {
    const [first, second] = [simulate(5, 10, hiringRun, { habits }), simulate(5, 10, hiringRun, { habits })];
    expect(second.log).toEqual(first.log);
    expect(second.state).toEqual(first.state);
    expect(second.shifts).toEqual(first.shifts);
    expect(simulate(6, 10, hiringRun, { habits }).log).not.toEqual(first.log);
  }, 30_000);
});
