import type { Page } from '@playwright/test';
import { expect, savedSlots, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { explanations, lessons } from '../../src/content/story';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const saved = async (page: Page) => (await savedSlots(page)).primary!.state;

async function resume(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

test('an order from the wholesaler is in the stock two mornings later', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 844, height: 390 });
  const state = createGameState(5);
  Object.assign(state, { day: 3, phase: 'night', story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await resume(page);

  const order = button(page, 'Купити запаси');
  await button(page, /^Оптова база/).tap();
  for (let i = 0; i < 26; i++) await button(page, 'Більше: Яйця').tap();
  await expect(page.getByText('Мінімальне замовлення: 400 ₴ · бракує ще 2,2 ₴')).toBeVisible();
  await expect(order).toBeDisabled();
  await button(page, 'Більше: Яйця').tap();
  await expect(button(page, /^Оптова база/)).toContainText('Прибуде зранку Дня 5');
  await button(page, /^Оптова база/).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('suppliers.png') });
  await order.tap();
  await expect.poll(async () => (await saved(page)).deliveries.length).toBe(1);
  const way = page.getByRole('region', { name: 'Замовлення в дорозі' });
  await expect(way).toContainText('Оптова база · прибуде зранку Дня 5: Яйця — 27 шт.');
  await expect(page.getByText('Яйця: 6 (у дорозі: 27)', { exact: false })).toBeVisible();

  // The first morning brings nothing yet.
  await button(page, 'Перейти до ранку').tap();
  await expect(button(page, 'Відкрити')).toBeVisible();
  expect((await saved(page)).deliveries).toHaveLength(1);
  await button(page, 'Відкрити').tap();
  // The clock takes no frames until the new phase is committed.
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().phase)).toBe('service');
  await expect.poll(async () => (await saved(page)).phase).toBe('service');
  for (const phase of ['closing', 'evening'] as const) {
    await page.evaluate(() => window.__bistro!.advanceFrames!(8000));
    await expect.poll(async () => (await saved(page)).phase, { timeout: 15_000 }).toBe(phase);
  }
  await button(page, 'До ночі').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('night');
  await resume(page);
  await expect(way).toContainText('Яйця — 27 шт.');
  const had = (await saved(page)).batches.reduce((sum, batch) => batch.ingredientId === 'eggs' ? sum + batch.count : sum, 0);

  await button(page, 'Перейти до ранку').tap();
  await expect.poll(async () => (await saved(page)).day).toBe(5);
  await resume(page);
  const morning = await saved(page);
  expect(morning.deliveries).toEqual([]);
  expect(morning.batches.reduce((sum, batch) => batch.ingredientId === 'eggs' ? sum + batch.count : sum, 0)).toBe(had + 27);
});
