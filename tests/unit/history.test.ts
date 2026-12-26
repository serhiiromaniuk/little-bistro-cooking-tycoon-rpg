import { expect, test } from 'vitest';
import { dayReport, emptyTally, HISTORY_DAYS, startNextDay, type DayRecord } from '../../src/core/day';
import { keptDays, periodSummary } from '../../src/core/history';
import { closeBooks, post } from '../../src/core/ledger';
import { createGameState } from '../../src/core/state';

const record = (day: number, over: Partial<DayRecord> = {}): DayRecord => ({ day, openingMinor: 0, closingMinor: 0,
  revenueMinor: day * 1000, cogsMinor: day * 100, wasteMinor: day * 10, upkeepMinor: 10_000, repairMinor: 0, wagesMinor: day, purchasesMinor: 0, equipmentMinor: 0, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0,
  tally: { ...emptyTally(), arrived: 3, paid: 2, lost: { queue: 1 }, served: { tea: 1, toast: day % 2 }, missing: day % 2 ? { tea: 1 } : {}, wasted: { burnt: day * 10 } },
  reputation: 6500, reviewCount: 0, ...over });

test('adds up only the latest days of the period, as their records say', () => {
  const records = Array.from({ length: 30 }, (_, index) => record(index + 1));
  for (const period of [7, 30] as const) {
    const chosen = records.slice(-period), summary = periodSummary(records, period);
    const total = (read: (day: DayRecord) => number) => chosen.reduce((sum, day) => sum + read(day), 0);
    expect(summary.days.map(({ day }) => day)).toEqual(chosen.map(({ day }) => day));
    expect(summary.days.map(({ resultMinor }) => resultMinor)).toEqual(chosen.map(day => dayReport(day).resultMinor));
    for (const key of ['revenueMinor', 'cogsMinor', 'wasteMinor', 'upkeepMinor', 'wagesMinor'] as const) expect(summary[key]).toBe(total(day => day[key]));
    expect(summary.resultMinor).toBe(total(day => dayReport(day).resultMinor));
    expect(summary.tally).toMatchObject({ arrived: 3 * period, paid: 2 * period, lost: { queue: period },
      served: { tea: period, toast: total(({ day }) => day % 2) }, missing: { tea: total(({ day }) => day % 2) }, wasted: { burnt: total(({ tally }) => tally.wasted.burnt!) } });
    expect(summary.averageCheckMinor).toBe(Math.round(total(day => day.revenueMinor) / (2 * period)));
  }
});

test('keeps a loss below zero and has no average check without a paid order', () => {
  const summary = periodSummary([record(1, { revenueMinor: 0, tally: emptyTally() })], 7);
  expect(summary.resultMinor).toBe(-100 - 10 - 10_000 - 1);
  expect(summary.days[0]!.resultMinor).toBe(summary.resultMinor);
  expect(summary.averageCheckMinor).toBe(0);
});

test('the first evening is a single day, the one being closed', () => {
  const state = createGameState(1);
  post(state, 'sale', 7000, 'order');
  closeBooks(state);
  const days = keptDays(state);
  expect(days.map(({ day }) => day)).toEqual([1]);
  expect(periodSummary(days, 30)).toMatchObject({ revenueMinor: 7000, upkeepMinor: 10_000, resultMinor: -3000 });
});

test('the day being closed joins the kept ones, which stay at thirty', () => {
  const state = createGameState(1);
  for (let day = 1; day <= HISTORY_DAYS + 2; day++) {
    state.phase = 'night';
    startNextDay(state);
  }
  post(state, 'sale', 500, 'order');
  const days = keptDays(state);
  expect(days).toHaveLength(HISTORY_DAYS);
  expect(days.at(-1)).toMatchObject({ day: HISTORY_DAYS + 3, revenueMinor: 500 });
  expect(days[0]!.day).toBe(4);
});
