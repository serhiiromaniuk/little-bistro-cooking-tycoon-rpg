import { describe, expect, it } from 'vitest';
import { allStaffRun, familyRun, hiringRun, prepRun, simulate } from './simulation';

// The books, XP, bounds and the absence of deadlock are checked inside `simulate`.
describe('long-running player simulations', () => {
  // A decision every 0.5 s and every 3 s.
  it.each([{ interval: 5, seeds: [1, 2] }, { interval: 30, seeds: [1] }])('keeps both strategies alive for 30 days, deciding every $interval ticks', ({ interval, seeds }) => {
    const family = seeds.map(seed => simulate(seed, 30, familyRun, { interval }));
    const hiring = seeds.map(seed => simulate(seed, 30, hiringRun, { interval }));
    console.table([...family, ...hiring].map(run => run.row));
    for (const { row, state } of [...family, ...hiring]) {
      expect(row.result).toBeGreaterThan(0);
      expect(row.till).toBeGreaterThan(0);
      expect(state.history).toHaveLength(30);
    }
    for (const { state, row } of family) {
      expect(state.staff).toEqual([]);
      expect(state.items).toContain('second-burner');
      expect([row.wages, row.cleared, row.washed]).toEqual([0, 0, 0]);
    }
    for (const { state, row } of hiring) {
      expect(state.skills).toContain('D11');
      expect(state.items).toEqual(expect.arrayContaining(['dishwasher', 'e-queue']));
      expect(state.staff).toMatchObject([{ id: 'helper-1' }]);
      expect(row.wages).toBeGreaterThan(0);
      expect(row.cleared).toBeGreaterThan(0);
      expect(row.washed).toBeGreaterThan(0);
    }
  }, 30_000);

  it('keeps exact books for 30 days of preparing every morning', () => {
    const { row, state, log } = simulate(1, 30, prepRun);
    console.table([row]);
    expect(state.skills).toContain('F07');
    expect(state.items).toContain('containers');
    // Day 1 has no dish for the board.
    expect(row.prepDays).toBeGreaterThanOrEqual(20);
    expect(row.prepped).toBeGreaterThan(40);
    expect(log.some(event => event.type === 'FOOD_SERVED' && event.dishId === 'salad')).toBe(true);
    expect(row.result).toBeGreaterThan(0);
    expect(row.till).toBeGreaterThan(0);
    expect(state.history).toHaveLength(30);
  }, 30_000);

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

  it('recovers from a short till with the loan and pays it back', () => {
    const { row, state } = simulate(3, 30, familyRun, { splurgeNights: [1, 2] });
    console.table([row]);
    expect(row.loans).toBe(1);
    expect(row.repaid).toBe(400);
    expect(state.loan).toMatchObject({ owedMinor: 0 });
    expect(row.till).toBeGreaterThan(200);
  }, 20_000);

  it('replays a seed to the same events and state', () => {
    const [first, second] = [simulate(5, 10, hiringRun), simulate(5, 10, hiringRun)];
    expect(second.log).toEqual(first.log);
    expect(second.state).toEqual(first.state);
    expect(simulate(6, 10, hiringRun).log).not.toEqual(first.log);
  }, 20_000);
});
