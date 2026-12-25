// What the player reads about the rating (GDD §7). A line must stay true for every review it can stand for.
import type { Factor } from './guests.ts';

/** The atmosphere score of a bare room, and the most that decorations can raise it to (GDD §7). */
export const BASE_ATMOSPHERE = 50;
export const MAX_ATMOSPHERE = 100;

/** `1 + 4 * R / 100` stars with one decimal, from a rating in hundredths. */
export function starsText(reputation: number): string {
  return `${(Math.round((10_000 + 4 * reputation) / 1000) / 10).toFixed(1).replace('.', ',')} ★`;
}

export const reviewTexts: Record<Factor, { name: string; good: string; bad: string }> = {
  quality: { name: 'Якість', good: 'Страва сподобалась: готуй так само.', bad: 'Страва вийшла слабкою: доводь її руками й подавай свіжою.' },
  speed: { name: 'Швидкість', good: 'Чекали недовго: тримай такий темп.', bad: 'Чекали задовго: приймай, готуй і подавай раніше.' },
  hospitality: { name: 'Гостинність', good: 'Привітання сподобалось: хай донька й далі зустрічає гостей.', bad: 'Відмова засмутила: відмовляй, лише коли справді не встигнеш.' },
  atmosphere: { name: 'Атмосфера', good: 'Зал сподобався.', bad: 'Залу бракує затишку: додай прикрас із «Магазину» або візьми смаком і увагою.' },
  price: { name: 'Ціна', good: 'Страва варта своєї ціни: так тримати.', bad: 'Страва не варта своєї ціни: поліпшуй якість або знизь ціну.' },
  reliability: { name: 'Надійність', good: 'Отримали саме те, що замовили: стеж за запасами.', bad: 'Лишились без бажаної страви: поповнюй запаси й бери посильні замовлення.' },
};
