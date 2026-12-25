// The district's weather and news (GDD §11; TR §3.3 «T36 district rules»). Numbers are TUNE. Not in the game yet.
// Node runs this file directly for validate:content.
import type { GuestTypeId } from './guests.ts';

export interface DemandEffect {
  /** From this hour up to that one; the whole day when absent. */
  hours?: { from: number; to: number };
  /** Who it is about; everyone when absent. */
  guest?: GuestTypeId;
  /** Change of demand in percent: 50 is half as many again, -30 is nearly a third fewer. */
  percent: number;
}

export interface DistrictNews {
  id: string;
  /** What the district paper says on the day itself. */
  headline: string;
  /** What it says the evening before. */
  forecast: string;
  effects: readonly DemandEffect[];
}

export interface DistrictEvent extends DistrictNews {
  /** A heavy blow to the day; these are kept apart. */
  major: boolean;
}

export interface Weather extends DistrictNews {
  /** How often it comes, against the other kinds. */
  weight: number;
}

/** What the weather and the event of one day may add up to, in percent of ordinary demand. */
export const MIN_DEMAND_PERCENT = 40;
export const MAX_DEMAND_PERCENT = 200;

/** The weather of the quiet first week; it changes nothing. */
export const QUIET_WEATHER = 'clear';

export const weathers: readonly Weather[] = [
  { id: 'clear', headline: 'Ясний спокійний день', forecast: 'Завтра ясно: звичайний день.', weight: 35, effects: [] },
  { id: 'sunny', headline: 'Сонячно й тепло', forecast: 'Завтра сонячно: чекайте на більше людей, особливо на пари.', weight: 25,
    effects: [{ percent: 5 }, { guest: 'couple', percent: 30 }] },
  { id: 'rain', headline: 'Дощ на весь день', forecast: 'Завтра дощ: людей поменшає, а бабусі радше лишаться вдома.', weight: 20,
    effects: [{ percent: -15 }, { guest: 'grandma', percent: -15 }] },
  { id: 'heat', headline: 'Спека у місті', forecast: 'Завтра спека: опівдні вулиці спорожніють.', weight: 10,
    effects: [{ hours: { from: 12, to: 17 }, percent: -20 }, { hours: { from: 17, to: 24 }, percent: 15 }] },
  { id: 'frost', headline: 'Мороз і слизькі тротуари', forecast: 'Завтра мороз: бабусі не ризикнуть, а офіс не піде обідати далеко.', weight: 10,
    effects: [{ guest: 'grandma', percent: -30 }, { guest: 'office', hours: { from: 12, to: 14 }, percent: 30 }] },
];

export const districtEvents: readonly DistrictEvent[] = [
  { id: 'fair', major: false, headline: 'На площі вирує ярмарок', forecast: 'Завтра ярмарок: удень буде людно.',
    effects: [{ hours: { from: 10, to: 16 }, percent: 30 }, { guest: 'grandma', hours: { from: 10, to: 16 }, percent: 20 }] },
  { id: 'football', major: false, headline: 'Увечері футбол: грає збірна', forecast: 'Завтра футбол: студенти зійдуться ще вдень, а пари ввечері сидітимуть удома.',
    effects: [{ guest: 'student', hours: { from: 13, to: 24 }, percent: 60 }, { guest: 'couple', hours: { from: 18, to: 24 }, percent: -30 }] },
  { id: 'school-holidays', major: false, headline: 'Почалися шкільні канікули', forecast: 'Завтра канікули: бабусі вийдуть з онуками, а в офісах поменшає людей.',
    effects: [{ guest: 'grandma', percent: 40 }, { guest: 'office', percent: -20 }] },
  { id: 'critic', major: false, headline: 'У районі помітили ресторанного критика', forecast: 'Завтра тут гулятиме критик: цінителів смаку побільшає.',
    effects: [{ guest: 'gourmet', percent: 80 }] },
  { id: 'conference', major: false, headline: 'У бізнес-центрі велика конференція', forecast: 'Завтра конференція: в обід наринуть офісні гості.',
    effects: [{ guest: 'office', hours: { from: 11, to: 15 }, percent: 70 }] },
  { id: 'exams', major: false, headline: 'В університеті розпал сесії', forecast: 'Завтра іспити: студенти шукатимуть сніданок зранку.',
    effects: [{ guest: 'student', hours: { from: 9, to: 13 }, percent: 60 }] },
  { id: 'pension-day', major: false, headline: 'Сьогодні принесли пенсію', forecast: 'Завтра пенсія: бабусі дозволять собі обід не вдома.',
    effects: [{ guest: 'grandma', percent: 60 }] },
  { id: 'park-concert', major: false, headline: 'Концерт просто неба в парку', forecast: 'Завтра концерт у парку: після обіду підуть пари та студенти.',
    effects: [{ guest: 'couple', hours: { from: 13, to: 24 }, percent: 60 }, { guest: 'student', hours: { from: 13, to: 24 }, percent: 20 }] },
  { id: 'roadworks', major: true, headline: 'Вулицю розрили: триває ремонт', forecast: 'Завтра ремонт вулиці: до нас буде важко дістатися.',
    effects: [{ percent: -30 }] },
  { id: 'flu', major: true, headline: 'Районом гуляє застуда', forecast: 'Завтра багато хто сидітиме вдома із застудою.',
    effects: [{ percent: -25 }] },
  { id: 'new-cafe', major: true, headline: 'Навпроти відкрили кав’ярню зі знижками', forecast: 'Завтра сусіди відкривають кав’ярню: студенти й офіс підуть подивитися.',
    effects: [{ guest: 'student', percent: -40 }, { guest: 'office', percent: -30 }] },
  { id: 'remote-day', major: true, headline: 'Офіси перейшли на роботу з дому', forecast: 'Завтра офіси працюють з дому: офісних гостей майже не буде.',
    effects: [{ guest: 'office', percent: -40 }] },
];
