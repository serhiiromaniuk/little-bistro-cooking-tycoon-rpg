// One guest from the real day plan, with both heroes and a reload before payment (Q07, Q11).
import type { Page } from '@playwright/test';
import { expect, heroes, savedSlots, startSeeded, targetPoint, test } from './fixtures';

async function tapTarget(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

const ticket = (page: Page) => page.locator('.ticket');
const hero = (page: Page, n: number) => page.getByRole('button', { name: new RegExp(`Герой ${n}`) });

test('a guest orders, receives eggs over the pass and pays once after reload', async ({ page }) => {
  test.setTimeout(90_000);
  await startSeeded(page, false, true);
  // The arrival and seating are driven by the normal clock and the seeded day plan.
  await hero(page, 2).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.spritePosition?.('g1-1')), { timeout: 10_000 }).not.toBeNull();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.guests[0]?.phase, { timeout: 10_000 }).toBe('ordering');
  await tapTarget(page, 'table-1');
  await expect(ticket(page)).toContainText('Чекає', { timeout: 10_000 });
  await hero(page, 1).tap();
  await tapTarget(page, 'stove');
  await expect(ticket(page)).toContainText('Готується', { timeout: 10_000 });
  await expect(ticket(page)).toContainText('Готова', { timeout: 20_000 });
  await tapTarget(page, 'stove');
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.dishId).toBe('fried-eggs');
  await tapTarget(page, 'pass');
  await expect(ticket(page)).toContainText('На видачі', { timeout: 10_000 });
  await hero(page, 2).tap();
  await tapTarget(page, 'pass');
  await expect.poll(async () => (await heroes(page))[1]!.carrying?.dishId, { timeout: 10_000 }).toBe('fried-eggs');
  await tapTarget(page, 'table-1');
  await expect(ticket(page)).toContainText('Їсть', { timeout: 10_000 });
  await expect(ticket(page)).toContainText('Платить', { timeout: 20_000 });
  await expect.poll(async () => (await savedSlots(page)).primary?.state.guests[0]?.phase, { timeout: 10_000 }).toBe('paying');
  await page.getByRole('button', { name: 'Пауза' }).tap();
  expect((await savedSlots(page)).primary!.state.cashMinor).toBe(90_000);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(ticket(page)).toContainText('Платить');
  await tapTarget(page, 'cash-desk');
  await expect(page.locator('.hud-info')).toContainText('Каса: 970 ₴', { timeout: 10_000 });
  await expect(ticket(page)).toHaveCount(0);
  await tapTarget(page, 'cash-desk');
  await expect.poll(async () => (await savedSlots(page)).primary?.state.cashMinor).toBe(97_000);
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.locator('.hud-info')).toContainText('Каса: 970 ₴');
  expect((await savedSlots(page)).primary!.state.orders).toHaveLength(0);
});
