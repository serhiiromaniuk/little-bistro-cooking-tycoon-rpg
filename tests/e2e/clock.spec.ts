import type { Page } from '@playwright/test';
import { expect, startNewGame, test } from './fixtures';

const tick = (page: Page) => page.evaluate(() => window.__bistro?.session?.().tick);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const clock = (ticks: number) => new RegExp(`День 1 · 08:${30 + Math.floor(ticks / 20)}`);

/** The stored primary slot. Call only once the app has opened its database. */
const savedSlot = (page: Page) => page.evaluate(() => new Promise<{ saveRevision: number; state: { tick: number } } | undefined>((resolve, reject) => {
  const open = indexedDB.open('little-bistro-save');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const request = open.result.transaction('slots').objectStore('slots').get('primary');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      open.result.close();
      resolve(request.result?.value);
    };
  };
}));

for (const fps of [30, 60]) {
  test(`session advances at ${fps} FPS and a confirmed new game starts fresh`, async ({ page }) => {
    await page.goto(`/?renderer=canvas&fps=${fps}`);
    await button(page, 'Грати').tap();
    await expect(page.getByText(clock(0))).toBeVisible();
    await expect.poll(() => tick(page)).toBeGreaterThan(0);
    await expect.poll(() => tick(page)).toBeGreaterThanOrEqual(20);
    await expect(page.getByText(clock(20))).toBeVisible();
    const snapshot = await page.evaluate(() => window.__bistro!.session!());
    expect(snapshot).toMatchObject({ phase: 'morning', paused: false, reasons: [] });
    await button(page, 'Назад').tap();
    await expect(button(page, 'Продовжити')).toBeVisible();
    await expect(button(page, 'Грати')).toHaveCount(0);
    await startNewGame(page);
    await expect(page.getByText(clock(0))).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(() => tick(page)).toBeLessThan(20);
    // The new game has taken the slot.
    await button(page, 'Назад').tap();
    await expect(button(page, 'Продовжити')).toBeVisible();
    expect((await savedSlot(page))!.state.tick).toBeLessThan(20);
  });
}

test('a reload restores the saved tick and holds it until «Продовжити» is tapped', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await button(page, 'Грати').tap();
  await expect.poll(() => tick(page)).toBeGreaterThan(25);
  await expect.poll(async () => (await savedSlot(page))?.state.tick).toBeGreaterThanOrEqual(20);
  await page.reload();

  // Declining a new game leaves the save as it was, also across another reload.
  await expect(button(page, 'Продовжити')).toBeVisible();
  const saved = (await savedSlot(page))!;
  await button(page, 'Нова гра').tap();
  await test.info().attach('confirm-new-game', { body: await page.screenshot(), contentType: 'image/png' });
  await button(page, 'Скасувати').tap();
  expect(await savedSlot(page)).toEqual(saved);
  await page.reload();
  await expect(button(page, 'Продовжити')).toBeVisible();
  expect(await savedSlot(page)).toEqual(saved);
  await test.info().attach('saved-title', { body: await page.screenshot(), contentType: 'image/png' });

  await button(page, 'Продовжити').tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  await expect(page.getByText(clock(saved.state.tick))).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__bistro!.session!())).toEqual({ tick: saved.state.tick, phase: 'morning', paused: true, reasons: ['restored'] });
  expect(await savedSlot(page)).toEqual(saved);
  await test.info().attach('restored', { body: await page.screenshot(), contentType: 'image/png' });

  await button(page, 'Продовжити').tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => tick(page)).toBeGreaterThan(saved.state.tick);
  expect(await tick(page)).toBeLessThan(saved.state.tick + 20);
  expect(await page.evaluate(() => window.__bistro!.session!().reasons)).toEqual([]);
});

test('a timed benchmark run starts fresh and leaves the save alone', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await button(page, 'Грати').tap();
  await expect.poll(() => tick(page)).toBeGreaterThan(3);
  await button(page, 'Назад').tap();
  await expect(button(page, 'Продовжити')).toBeVisible();
  const saved = await savedSlot(page);

  await button(page, '10 хв').tap();
  await expect(button(page, 'Нова гра')).toHaveCount(0);
  await button(page, 'Грати').tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => tick(page)).toBeGreaterThan(25);
  await button(page, 'Пауза').tap();
  await button(page, 'Назад').tap();
  // Back to a normal game: the earlier one is still offered, unchanged.
  await button(page, 'Без запису').tap();
  await expect(button(page, 'Продовжити')).toBeVisible();
  expect(await savedSlot(page)).toEqual(saved);
});

test('opening early starts the service clock at nine', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await button(page, 'Грати').tap();
  await expect(page.getByText(/День 1 · 08:30/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('morning-hud.png') });
  await button(page, 'Відкрити').tap();
  await expect(page.getByText(/День 1 · 09:00/)).toBeVisible();
  await expect(button(page, 'Відкрити')).toHaveCount(0);
  expect((await page.evaluate(() => window.__bistro!.session!())).phase).toBe('service');
});
