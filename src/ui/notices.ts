import type { HeatStage } from '../core/heat';

export type Notice = { id: string; urgency: 'critical' | 'warning' | 'info'; reason: string };

const rank: Record<Notice['urgency'], number> = { critical: 0, warning: 1, info: 2 };

/** One summary, with every reason ordered by urgency and then stable ID. */
export function aggregateNotices(notices: readonly Notice[]) {
  const reasons = [...notices].sort((a, b) => rank[a.urgency] - rank[b.urgency] || a.id.localeCompare(b.id, 'en'));
  return reasons.length ? { urgency: reasons[0]!.urgency, reasons } : null;
}

/** Heating needs nobody yet, so it has no notice. */
const stove: Partial<Record<HeatStage, Omit<Notice, 'id'>>> = {
  ready: { urgency: 'warning', reason: 'Яєчня готова: зніми з плити' },
  overcooking: { urgency: 'critical', reason: 'Яєчня перестоює: зніми зараз' },
  burnt: { urgency: 'info', reason: 'Яєчня згоріла: викинь її' },
};

/** The stove is offscreen only while the dining room is framed: the kitchen and the overview show it. */
export function heatNotices(stage: HeatStage | null, framing: 'kitchen' | 'dining' | 'overview'): Notice[] {
  const notice = framing === 'dining' && stage ? stove[stage] : undefined;
  return notice ? [{ id: 'stove', ...notice }] : [];
}

/** Guests need attention only when the dining room is outside the current frame. */
export function guestNotices(guests: readonly { id: string; phase: string; patience: number }[], framing: 'kitchen' | 'dining' | 'overview'): Notice[] {
  if (framing !== 'kitchen') return [];
  return guests.flatMap(({ id, phase, patience }) => {
    const notices: Notice[] = [];
    if (phase === 'ordering') notices.push({ id: `${id}-order`, urgency: 'warning', reason: 'Гість хоче замовити' });
    if (phase === 'paying') notices.push({ id: `${id}-pay`, urgency: 'warning', reason: 'Гість хоче заплатити' });
    if (['queue', 'ordering', 'waiting-food', 'paying'].includes(phase) && patience < 0.25) {
      notices.push({ id: `${id}-patience`, urgency: 'critical', reason: 'У гостя закінчується терпіння' });
    }
    return notices;
  });
}
