export type Notice = { id: string; urgency: 'critical' | 'warning' | 'info'; reason: string };

const rank: Record<Notice['urgency'], number> = { critical: 0, warning: 1, info: 2 };

/** One summary, with every reason ordered by urgency and then stable ID. */
export function aggregateNotices(notices: readonly Notice[]) {
  const reasons = [...notices].sort((a, b) => rank[a.urgency] - rank[b.urgency] || a.id.localeCompare(b.id, 'en'));
  return reasons.length ? { urgency: reasons[0]!.urgency, reasons } : null;
}
