// The order of work, shown in the room with hints off: «Першим» changes what the stove shows, and a
// dish is followed from the pass to either table that ordered it. Only the waiting is hurried.
import type { Page } from '@playwright/test';
import { advanceUntil, expect, heroes, seedSave, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const marks = (page: Page) => page.evaluate(() => window.__bistro!.marks!());
const mark = async (page: Page, key: string) => {
  const found = (await marks(page)).find(item => item.key === key);
  return found ? [found.text, found.dish] : null;
};
const carried = async (page: Page, index = 0) => (await heroes(page))[index]!.carrying;

async function tap(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

test('the third order goes first, and its dish is followed from the pass to a table', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  // The larger hall gives a third table; it can stand only from Day 7.
  const fresh = createGameState(1);
  fresh.day = 7;
  const service = awaitEggs(fresh, 2);
  service.built = ['larger-hall'];
  for (const table of ['table-3', 'table-4', 'table-5', 'table-6']) service.tableWares[table] = null;
  service.guests.push({ ...service.guests[1]!, id: 'g7-3', tableId: 'table-3', cell: { x: 8, y: 8 } });
  service.orders.push({ ...service.orders[1]!, id: 'g7-3', guestId: 'g7-3' });
  Object.assign(service.orders[0]!, { dishId: 'tea', priceMinor: 3000 });
  for (const guest of service.guests) guest.patience = 3600;
  Object.assign(service, { phase: 'service', phaseStartTick: service.tick, story: { learned: [], opened: [], hints: false } });

  await page.goto('/?renderer=canvas');
  await seedSave(page, service);
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await button(page, 'Зрозуміло').tap();
  await expect(page.locator('.hint-card')).toHaveCount(0);

  await expect.poll(() => mark(page, 'station-stove')).toEqual(['1', 'tea']);
  await button(page, /^Першим: Яєчня, стіл 3/).tap();
  await expect.poll(() => mark(page, 'station-stove')).toEqual(['1', 'fried-eggs']);
  await page.screenshot({ path: test.info().outputPath('preview.png') });

  await tap(page, 'stove');
  await expect(page.getByRole('button', { name: /^Лев, іде готувати яєчню/ })).toBeVisible();
  await advanceUntil(page, async () => mark(page, 'pan-stove')).toEqual(['1', 'fried-eggs']);
  await expect(page.locator('.ticket').first()).toContainText('На плиті');
  expect((await mark(page, 'time-stove'))![0]).toMatch(/^\d+с$/);
  await tap(page, 'stove');
  await expect(page.getByText(/^Яєчня ще готується · ще \d+ с$/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('pan.png') });
  await page.evaluate(() => window.__bistro!.advanceFrames!(120));
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await carried(page))?.stepsDone).toBe(1);
  await tap(page, 'counter');
  await advanceUntil(page, async () => (await carried(page))?.stepsDone).toBe(2);
  await tap(page, 'pass');
  await advanceUntil(page, () => carried(page)).toBeNull();

  await expect.poll(() => mark(page, 'pass')).toEqual(['→ стіл 2, 3', null]);
  await page.screenshot({ path: test.info().outputPath('pass.png') });
  await button(page, /^Міра,/).tap();
  await tap(page, 'pass');
  await advanceUntil(page, async () => (await carried(page, 1))?.dishId).toBe('fried-eggs');
  await expect.poll(async () => (await marks(page)).filter(({ key }) => key.startsWith('table-')).map(({ key }) => key).sort()).toEqual(['table-table-2', 'table-table-3']);
  await page.screenshot({ path: test.info().outputPath('tables.png') });
  // Either will do: here the one whose guest is not first on the list.
  await tap(page, 'table-2');
  await advanceUntil(page, () => carried(page, 1)).toBeNull();
  await expect(page.locator('.ticket-eating')).toContainText('Стіл 2');
  expect((await marks(page)).filter(({ key }) => key.startsWith('table-'))).toEqual([]);
});
