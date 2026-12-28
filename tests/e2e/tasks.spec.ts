import { collect, expect, heroes, startSeeded, targetPoint, test } from './fixtures';
import type { Page } from '@playwright/test';

/** A seeded toast order, so the counter has something to assemble. */
async function startAssembly(page: Page) {
  // Playwright cannot resize a fullscreen window.
  await page.addInitScript(() => { Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }); });
  await startSeeded(page, 'toast');
  await collect(page);
  const counter = await targetPoint(page, 'counter');
  await page.touchscreen.tap(counter.x, counter.y);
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
  await startAssembly(page);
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
