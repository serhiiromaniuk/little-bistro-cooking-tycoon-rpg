import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { DayReport } from '../../src/ui/DayReport';
import { countEvents, dayReport, todayRecord } from '../../src/core/day';
import { closeBooks, post } from '../../src/core/ledger';
import { createGameState } from '../../src/core/state';

const render = (state: ReturnType<typeof createGameState>) => renderToStaticMarkup(createElement(DayReport, { report: dayReport(todayRecord(state)), next: () => {} }));

test('reports the GDD day without wages, with purchases and equipment separate', () => {
  const state = createGameState(1);
  state.cashMinor = state.ledger.openingMinor = 85_000;
  post(state, 'sale', 90_000, 'order');
  post(state, 'cogs', 26_000, 'order');
  post(state, 'waste', 3_000, 'dish');
  closeBooks(state);
  post(state, 'purchase', 20_000, 'batch');
  post(state, 'equipment', 25_000, 'item');
  countEvents(state.tally, [{ type: 'ORDER_PAID' }]);
  const html = render(state);
  for (const text of ['900 ₴', '260 ₴', '30 ₴', '100 ₴', '510 ₴', '850 ₴', '1 200 ₴', '200 ₴', '250 ₴']) expect(html).toContain(text);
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
  for (const text of ['Немає місць', 'Не дочекалися в черзі', 'Не дочекалися замовлення', 'Не дочекалися страви', 'Замовлення відхилено', 'Немає продуктів', 'Пішли після дошки меню', 'Бістро зачинилося', 'Чай · 2', 'Обслуговано', 'Втрачено']) expect(html).toContain(text);
});
