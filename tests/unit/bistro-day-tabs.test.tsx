import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { createSession } from '../../src/app/session';
import { createGameState } from '../../src/core/state';
import { DayMenuTab } from '../../src/ui/MenuTab';
import { DayStockTab } from '../../src/ui/StockTab';
import type { BistroData } from '../../src/ui/NightScreen';

function today(): BistroData {
  const state = createGameState(1);
  state.day = 2;
  state.phase = 'service';
  state.batches = [
    { id: 'today', ingredientId: 'tomato', count: 3, unitCostMinor: 500, expiresDay: 2 },
    { id: 'expired', ingredientId: 'tomato', count: 9, unitCostMinor: 500, expiresDay: 1 },
  ];
  state.deliveries = [{ supplierId: 'farmer', day: 3, batches: [{ id: 'delivery', ingredientId: 'tomato', count: 4, unitCostMinor: 500, expiresDay: 6 }] }];
  const session = createSession(() => {}, { state });
  expect(session.openBistroView()).toBe(true);
  return JSON.parse(session.bistroSnapshot()) as BistroData;
}

test('daytime menu shows only current menu dishes and no editing controls', () => {
  const data = today();
  const html = renderToStaticMarkup(<DayMenuTab data={data} />);
  expect(html).toContain('Сьогоднішнє меню');
  expect(html).toContain('Майстерність:');
  expect(html).not.toContain('<button');
  expect(html).not.toContain('новий рецепт');
});

test('daytime stock excludes expired batches and deliveries while retaining supplier cards', () => {
  const html = renderToStaticMarkup(<DayStockTab data={today()} cash={50000} />);
  expect(html).toContain('Томат: 3');
  expect(html).toContain('Томат — 4 шт.');
  expect(html).not.toContain('Томат: 12');
  expect(html).toContain('Фермерка Оксана');
  expect(html).not.toContain('Купити запаси');
  expect(html).not.toContain('basket-controls');
});
