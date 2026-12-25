// «Останні дні»: the kept days added up over a chosen period. Nothing here is saved.
import { addUp, dayReport, HISTORY_DAYS, todayRecord, type DayRecord, type DayReport } from './day.ts';
import type { GameState } from './state.ts';

export const PERIODS = [7, HISTORY_DAYS] as const;
export type Period = typeof PERIODS[number];

/** The kept days and the one being closed, the oldest first, at most as many as are kept. */
export function keptDays(state: GameState): DayRecord[] {
  return [...state.history, todayRecord(state)].slice(-HISTORY_DAYS);
}

/** Counts by ID or reason, the largest first. */
export function ranked<K extends string>(counts: Partial<Record<K, number>>): [K, number][] {
  return (Object.entries(counts) as [K, number][]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** The latest `period` of these days, or all of them when there are fewer. */
export function periodSummary(records: readonly DayRecord[], period: Period) {
  const days: DayReport[] = records.slice(-period).map(dayReport);
  const sums = addUp(days);
  return { ...sums, days, averageCheckMinor: sums.tally.paid ? Math.round(sums.revenueMinor / sums.tally.paid) : 0 };
}
