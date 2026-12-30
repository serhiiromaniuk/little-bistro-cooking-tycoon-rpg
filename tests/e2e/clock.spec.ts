import type { Page } from '@playwright/test';
import { cameraSettled, leaveShift, expect, startNewGame, test, playMorning, waitForLane } from './fixtures';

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
    await playMorning(page);
    await expect(page.getByText(clock(0))).toBeVisible();
    await expect.poll(() => tick(page)).toBeGreaterThan(0);
    await expect.poll(() => tick(page)).toBeGreaterThanOrEqual(20);
    await expect(page.getByText(clock(20))).toBeVisible();
    const snapshot = await page.evaluate(() => window.__bistro!.session!());
    expect(snapshot).toMatchObject({ phase: 'morning', paused: false, reasons: [] });
    await leaveShift(page);
    await expect(button(page, 'Продовжити')).toBeVisible();
    await expect(button(page, 'Грати')).toHaveCount(0);
    await startNewGame(page);
    await expect(page.getByText(clock(0))).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(() => tick(page)).toBeLessThan(20);
    // The new game has taken the slot.
    await leaveShift(page);
    await expect(button(page, 'Продовжити')).toBeVisible();
    expect((await savedSlot(page))!.state.tick).toBeLessThan(20);
  });
}

test('opening early starts the service clock at nine', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await expect(page.getByText(/День 1 · 08:30/)).toBeVisible();
  await waitForLane(page);
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('morning-hud.png') });
  await button(page, 'Відкрити').tap();
  await expect(page.getByText(/День 1 · 09:00/)).toBeVisible();
  await expect(button(page, 'Відкрити')).toHaveCount(0);
  expect((await page.evaluate(() => window.__bistro!.session!())).phase).toBe('service');
});
