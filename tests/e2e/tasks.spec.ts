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

// `demo.spec.ts` covers swipes across a hero switch and a single completion.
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
