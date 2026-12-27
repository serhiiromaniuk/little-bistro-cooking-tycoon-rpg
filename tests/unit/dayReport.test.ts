import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { DayReport } from '../../src/ui/DayReport';
import { countEvents, eveningReport, startNextDay, todayRecord } from '../../src/core/day';
import { projects } from '../../src/content/projects';
import { reputationAfter, reviewOf } from '../../src/core/reviews';
import type { Guest } from '../../src/core/guests';
import { reviewTexts } from '../../src/content/reviews';
import { closeBooks, post } from '../../src/core/ledger';
import { createGameState } from '../../src/core/state';

const render = (state: ReturnType<typeof createGameState>) => renderToStaticMarkup(createElement(DayReport, { name: 'Бістро', seed: 1, items: [], report: eveningReport(state), next: () => {} }));

test('reports the GDD day without wages, with purchases and equipment separate', () => {
  const state = createGameState(1);
  // The night before, as the shop left it: the report comes before its own day's night.
  Object.assign(state, { phase: 'night', cashMinor: 126_000 });
  state.ledger.openingMinor = 126_000;
  post(state, 'purchase', 20_000, 'batch');
  post(state, 'equipment', 25_000, 'item');
  post(state, 'resale', 4_000, 'item');
  startNextDay(state);
  post(state, 'sale', 90_000, 'order');
  post(state, 'cogs', 26_000, 'order');
  post(state, 'waste', 3_000, 'dish');
  closeBooks(state);
  countEvents(state.tally, [{ type: 'ORDER_PAID' }]);
  const html = render(state);
  for (const text of ['900 ₴', '260 ₴', '30 ₴', '100 ₴', '510 ₴', '850 ₴', '1 650 ₴', '200 ₴', '250 ₴', '40 ₴']) expect(html).toContain(text);
});

test('shows served dishes and every loss reason counted from events', () => {
  const state = createGameState(1);
  const events: { type: string; reason?: string; dishId?: string }[] = [
    ...['full', 'queue', 'service', 'food', 'refused', 'stockout', 'informed', 'closed'].map(reason => ({ type: 'GUEST_LEFT', reason })),
    { type: 'GUEST_ARRIVED' }, { type: 'ORDER_PAID' },
    { type: 'FOOD_SERVED', dishId: 'tea' }, { type: 'FOOD_SERVED', dishId: 'tea' }, { type: 'FOOD_SERVED', dishId: 'toast' },
  ];
  countEvents(state.tally, events);
  const html = render(state);
  for (const text of ['Немає місць', 'Не дочекалися в черзі', 'Не дочекалися замовлення', 'Не дочекалися страви', 'Замовлення відхилено', 'Немає продуктів', 'Пішли, прочитавши дошку чи табличку', 'Бістро зачинилося', 'Чай · 2', 'Обслуговано', 'Втрачено']) expect(html).toContain(text);
});

function guest(id: string, over: Partial<Guest>): Guest {
  return { id, tick: 0, type: 'grandma', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 3600,
    phase: 'waiting-food', sinceTick: 0, quality: null, ware: null, tableId: null, cell: { x: 0, y: 0 }, path: [], stepTicks: 0, ...over };
}

test('tells what moved the rating after a slow, a refused and a happy guest, and nothing else', () => {
  const state = createGameState(1);
  state.reviews = [
    // A student nobody came to: speed pulls 15 * 70, the bare room only 10 * 20.
    reviewOf(guest('g1-1', { type: 'student', phase: 'ordering', patience: 0 }), 'service', 1)!,
    // A grandma refused at once: hospitality 40 pulls 30 * 30, the missing dish 10 * 70.
    reviewOf(guest('g1-2', {}), 'refused', 1)!,
    // A greeted grandma with a perfect dish: quality pulls 30 * 30, the greeting 30 * 15.
    reviewOf(guest('g1-3', { greeted: true, warned: false, phase: 'paying', quality: 100 }), 'paid', 1)!,
  ];
  state.reputation = reputationAfter(6500, state.reviews);
  const report = eveningReport(state);
  expect(report.groups).toEqual([
    { factor: 'speed', good: false, count: 1 },
    { factor: 'hospitality', good: false, count: 1 },
    { factor: 'quality', good: true, count: 1 },
  ]);
  const html = render(state);
  expect(html).toContain('Було 3,6 ★ → стало 3,4 ★ · відгуків: 3');
  const told = [reviewTexts.speed.bad, reviewTexts.hospitality.bad, reviewTexts.quality.good];
  for (const line of Object.values(reviewTexts).flatMap(({ good, bad }) => [good, bad])) expect(html.includes(line), line).toBe(told.includes(line));
});

test('counts equal reasons together, complaints first, and starts from yesterday', () => {
  const state = createGameState(1);
  const waited = (id: string) => reviewOf(guest(id, { type: 'student', phase: 'queue', patience: 0 }), 'queue', 1)!;
  const quick = reviewOf(guest('g1-3', { type: 'student', phase: 'queue', patience: 2700 }), 'queue', 1)!;
  state.reviews = [quick, waited('g1-1'), waited('g1-2')];
  state.history = [{ ...eveningReport(createGameState(1)), reputation: 7000 }];
  expect(eveningReport(state)).toMatchObject({ reputationBefore: 7000, groups: [{ factor: 'speed', good: false, count: 2 }, { factor: 'speed', good: true, count: 1 }] });
  expect(render(state)).toContain('Було 3,8 ★');
});

test('says that a day without reviews moved nothing', () => {
  const html = render(createGameState(1));
  expect(html).toContain('Було 3,6 ★ → стало 3,6 ★ · відгуків: 0');
  expect(html).not.toContain('<ul>');
});

test('shows the XP of the day, the level and the free SP of each hero', () => {
  const state = createGameState(1);
  state.growth = { 'hero-1': { level: 2, xp: 7, sp: 1, today: 40 }, 'hero-2': { level: 1, xp: 25, sp: 0, today: 10 } };
  const html = render(state).replace(/<[^>]+>/g, '');
  expect(html).toContain('Лев · +40 досвіду · рівень 2 (7/45) · вільних очок навичок: 1');
  expect(html).toContain('Міра · +10 досвіду · рівень 1 (25/30) · вільних очок навичок: 0');
});

test('shows the loan of the night before, what was paid back and what is still owed', () => {
  const state = createGameState(1);
  expect(render(state)).not.toContain('позик');
  Object.assign(state, { phase: 'night' });
  post(state, 'loan', 40_000, 'loan-1');
  state.loan = { borrowedDay: 1, owedMinor: 40_000, repaidDay: null };
  startNextDay(state);
  post(state, 'repayment', 3_700, '2');
  state.loan.owedMinor = 36_300;
  const html = render(state);
  for (const text of ['Позика', '400 ₴', 'Повернення позики', '37 ₴', 'Лишилося повернути', '363 ₴']) expect(html).toContain(text);
});

test('the evening report prints tomorrow’s district forecast', () => {
  const state = createGameState(1);
  state.day = 7;
  const html = render(state);
  expect(html).toContain('Районний вісник · завтра');
  expect(html).toContain('Дощ на весь день');
  expect(html).toContain('На площі вирує ярмарок');
  expect(html).toContain('10:00–16:00');
});

test('says how the change of rating moves tomorrow\'s flow, in words and without numbers', () => {
  const state = createGameState(1);
  const line = () => render(state).match(/<p>([^<]*Новини й персонал[^<]*)<\/p>/)![1];
  const apart = ' Новини й персонал рахуються окремо.';
  const cases: [number, string][] = [
    [6500, 'Зміна рейтингу майже не позначиться на гостях: за нинішніх планів завтра їх буде стільки ж.'],
    [6700, 'Через зміну рейтингу завтра за нинішніх планів гостей буде трохи більше.'],
    [7500, 'Через зміну рейтингу завтра за нинішніх планів гостей буде помітно більше.'],
    [6300, 'Через зміну рейтингу завтра за нинішніх планів гостей буде трохи менше.'],
    [5000, 'Через зміну рейтингу завтра за нинішніх планів гостей буде помітно менше.'],
  ];
  for (const [reputation, text] of cases) {
    state.reputation = reputation;
    expect(line()).toBe(text + apart);
  }
  // The staff are apart from it; the rooms are part of today's plans and count as the rating lets them.
  state.reputation = 6500;
  const plain = eveningReport(state).flowRatio;
  state.history.push({ ...todayRecord(state), reputation: 5000 });
  const bare = eveningReport(state).flowRatio;
  state.built.push(projects.find(({ demandPercent }) => demandPercent > 100)!.id);
  expect(plain).toBe(1);
  expect(eveningReport(state).flowRatio).toBeGreaterThan(bare);
});
