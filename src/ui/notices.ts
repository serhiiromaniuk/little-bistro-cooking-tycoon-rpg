import { agree, dishPhrase, type Dish } from '../content/dishes';
import { startLayout, type StoveSlot } from '../content/layout';
import type { HeroId } from '../core/state';
import type { StoveSign } from '../core/heat';
import { dishOf, type LabBookEntry } from '../core/lab';

export type Notice = {
  id: string; urgency: 'critical' | 'warning' | 'info'; reason: string; short?: string;
  /** Whose work it is: their portrait says it. Without one, the portrait of the hero behind does. */
  hero?: HeroId;
};

const rank: Record<Notice['urgency'], number> = { critical: 0, warning: 1, info: 2 };

/** One summary, with every reason ordered by urgency and then stable ID. */
export function aggregateNotices(notices: readonly Notice[]) {
  const reasons = [...notices].sort((a, b) => rank[a.urgency] - rank[b.urgency] || a.id.localeCompare(b.id, 'en'));
  return reasons.length ? { urgency: reasons[0]!.urgency, reasons } : null;
}

/** Heating needs nobody yet, so it has no notice until F04 warns of its end. */
/** What a portrait says of each notice (content/cues.ts). */
export const NOTICE_CUES = { soon: 'Скоро готово', ready: 'Зніми з плити', overcooking: 'Зніми зараз', burnt: 'Згоріло', order: 'Прийми замовлення', pay: 'Прийми оплату', patience: 'Мало терпіння' } as const;

const stove: Partial<Record<StoveSign, { urgency: Notice['urgency']; short: string; reason: (dish: Dish) => string }>> = {
  soon: { short: NOTICE_CUES.soon, urgency: 'info', reason: (dish) => `${dishPhrase(dish)} ось-ось буде ${agree(dish, 'готова', 'готовий')}` },
  ready: { short: NOTICE_CUES.ready, urgency: 'warning', reason: (dish) => `${dishPhrase(dish)} ${agree(dish, 'готова', 'готовий')}: зніми з плити` },
  overcooking: { short: NOTICE_CUES.overcooking, urgency: 'critical', reason: (dish) => `${dishPhrase(dish)} перестоює: зніми зараз` },
  burnt: { short: NOTICE_CUES.burnt, urgency: 'info', reason: (dish) => `${dishPhrase(dish)} ${agree(dish, 'згоріла: викинь її', 'згорів: викинь його')}` },
};

/** A pan needs a notice only while the player does not see its stove. */
export function heatNotices(stage: StoveSign | null, dishId: string | null, unseen: ReadonlySet<string>, slot: StoveSlot = 'stove', book: readonly LabBookEntry[] = []): Notice[] {
  const notice = unseen.has(slot) && stage ? stove[stage] : undefined;
  // The second pan is named, or two of the same dish would read alike.
  const where = slot === 'stove' ? '' : ` (${startLayout.entries.find(({ id }) => id === slot)!.name})`;
  return notice && dishId ? [{ id: slot, hero: 'hero-1', urgency: notice.urgency, short: notice.short, reason: notice.reason(dishOf(book, dishId)!) + where }] : [];
}

/** A guest needs a notice only while the player does not see them. */
export function guestNotices(guests: readonly { id: string; phase: string; patience: number }[], unseen: ReadonlySet<string>): Notice[] {
  return guests.filter(({ id }) => unseen.has(id)).flatMap(({ id, phase, patience }) => {
    const notices: Notice[] = [];
    const hero = 'hero-2';
    if (phase === 'ordering') notices.push({ id: `${id}-order`, hero, urgency: 'warning', short: NOTICE_CUES.order, reason: 'Гість хоче замовити' });
    if (phase === 'paying') notices.push({ id: `${id}-pay`, hero, urgency: 'warning', short: NOTICE_CUES.pay, reason: 'Гість хоче заплатити' });
    if (['queue', 'ordering', 'waiting-food', 'paying'].includes(phase) && patience < 0.25) {
      notices.push({ id: `${id}-patience`, hero, urgency: 'critical', short: NOTICE_CUES.patience, reason: 'У гостя закінчується терпіння' });
    }
    return notices;
  });
}
