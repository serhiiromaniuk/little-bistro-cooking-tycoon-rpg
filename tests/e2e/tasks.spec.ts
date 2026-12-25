import { expect, heroes, targetPoint, test } from './fixtures';
import type { Page } from '@playwright/test';

async function startChop(page: Page) {
  await page.goto('/?renderer=canvas');
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.getByRole('button', { name: 'Грати' }).tap();
  const board = await targetPoint(page, 'cutting-board');
  await page.touchscreen.tap(board.x, board.y);
  await expect(page.locator('.task-pad')).toBeVisible();
}

async function swipe(page: Page) {
  const box = (await page.locator('.task-pad').boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
}

const task = async (page: Page) => (await heroes(page))[0]!.task;

test('swipes preserve a chop through a hero switch and walk, then finish once', async ({ page }) => {
  await startChop(page);
  await page.evaluate(() => {
    let previous = true, completions = 0;
    const watch = () => {
      const current = !!window.__bistro!.heroes!()[0]!.task;
      if (previous && !current) completions++;
      previous = current;
      Object.assign(window, { chopCompletions: completions });
      requestAnimationFrame(watch);
    };
    watch();
  });
  for (let i = 0; i < 2; i++) {
    await swipe(page);
    await expect.poll(async () => (await task(page))?.boostTicks ?? 0).toBeGreaterThan(0);
    await expect.poll(async () => (await task(page))?.boostTicks ?? 0, { intervals: [20] }).toBe(0);
  }
  const before = (await task(page))!.progress;
  expect(before).toBeGreaterThanOrEqual(96);
  expect(before).toBeLessThan(200);
  await page.getByRole('button', { name: /Герой 2/ }).tap();
  await expect(page.locator('.task-panel')).toHaveCount(0);
  expect((await task(page))!.progress).toBeGreaterThanOrEqual(before);
  expect((await task(page))!.mode).toBe('passive');
  const point = await targetPoint(page, 'cash-desk');
  await page.touchscreen.tap(point.x, point.y);
  await expect.poll(async () => (await heroes(page))[1]!.walk?.targetId).toBe('cash-desk');
  const during = (await task(page))!.progress;
  expect(during).toBeGreaterThanOrEqual(before);
  await page.getByRole('button', { name: /Герой 1/ }).tap();
  await expect(page.locator('.task-pad')).toBeVisible();
  expect((await task(page))!.progress).toBeGreaterThanOrEqual(during);
  while (await page.locator('.task-pad').count()) {
    await swipe(page);
    await expect.poll(async () => (await task(page))?.boostTicks ?? 0, { intervals: [20] }).toBe(0);
  }
  expect(await task(page)).toBeNull();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { chopCompletions: number }).chopCompletions)).toBe(1);
});

test('cancel and resize drop a stroke and the pad still works', async ({ page }) => {
  await startChop(page);
  const pad = page.locator('.task-pad');
  const box = (await pad.boundingBox())!;
  for (const cause of ['cancel', 'resize'] as const) {
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 70, box.y + box.height / 2);
    if (cause === 'cancel') await pad.dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse' });
    else {
      await page.evaluate(() => window.addEventListener('resize', () => Object.assign(window, { resized: true }), { once: true }));
      await page.setViewportSize({ width: 850, height: 390 });
      await page.waitForFunction(() => (window as unknown as { resized?: boolean }).resized);
    }
    await page.mouse.up();
    expect((await task(page))!.boostTicks).toBe(0);
  }
  await swipe(page);
  await expect.poll(async () => (await task(page))?.boostTicks ?? 0).toBeGreaterThan(0);
});
