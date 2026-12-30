import { leaveShift, expect, test, playMorning, cameraSettled, savedSlots } from './fixtures';
import type { Page } from '@playwright/test';

async function settings(page: Page) {
  if (!await page.getByRole('dialog').isVisible()) await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
  await page.getByRole('button', { name: 'Графіка' }).tap();
}
async function resume(page: Page) { await page.getByRole('dialog').getByRole('button', { name: 'Продовжити' }).tap(); }
/** A portrait changes the framing immediately. Check the first drawn frame, even at the 30 FPS cap. */
async function expectSnap(page: Page) {
  const mira = page.getByRole('button', { name: 'Міра, готова' });
  await mira.evaluate(button => {
    const game = window.__bistro!;
    button.addEventListener('click', () => {
      const before = game.loopCounts!().draws;
      const read = () => {
        if (game.loopCounts!().draws === before) requestAnimationFrame(read);
        else button.dataset.firstFrame = JSON.stringify(game.camera!());
      };
      requestAnimationFrame(read);
    }, { once: true });
  });
  await mira.tap();
  await expect(mira).toHaveAttribute('data-first-frame', /"framing":"dining","settled":true/);
}
async function draws(page: Page) {
  return page.evaluate(() => new Promise<number>(resolve => {
    const first = window.__bistro!.loopCounts!().draws;
    setTimeout(() => resolve(window.__bistro!.loopCounts!().draws - first), 1200);
  }));
}

test('graphics modes change draws and motion, survive reload and preserve the save', { tag: '@timing' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await cameraSettled(page);
  await settings(page);
  await expect(page.getByLabel('Рух камери')).toHaveValue('system');
  await expect(page.getByText(/Очищення даних видалить/)).toBeVisible();
  await page.getByLabel('Частота кадрів').selectOption('30');
  await page.getByLabel('Непрозорі панелі').check();
  await page.screenshot({ path: test.info().outputPath('graphics.png') });
  await resume(page);
  expect(await page.locator('.hud-info').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(41, 52, 58)');
  await expect.poll(() => page.evaluate(() => window.__bistro?.perf?.().cap)).toBe(30);
  const slow = await draws(page);
  await expectSnap(page);
  await settings(page);
  await page.getByLabel('Частота кадрів').selectOption('60');
  await page.getByLabel('Рух камери').selectOption('full');
  await resume(page);
  const fast = await draws(page);
  expect(slow).toBeGreaterThan(20);
  expect(fast).toBeGreaterThan(slow * 1.3);
  await page.getByRole('button', { name: 'Лев, готовий' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro!.camera!().framing)).toBe('kitchen');
  expect((await page.evaluate(() => window.__bistro!.camera!())).settled).toBe(false);
  await cameraSettled(page);
  await leaveShift(page);
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  const saved = (await savedSlots(page)).primary!.state;
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().phase)).toBe(saved.phase);
  expect(await page.evaluate(() => window.__bistro!.session!().tick)).toBe(saved.tick);
  await settings(page);
  await expect(page.getByLabel('Частота кадрів')).toHaveValue('60');
  await expect(page.getByLabel('Рух камери')).toHaveValue('full');
  await expect(page.getByLabel('Непрозорі панелі')).toBeChecked();
});

test('denied preference storage leaves the game playable and harness cap wins', { tag: '@timing' }, async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
  });
  await page.goto('/?renderer=canvas&fps=30');
  await playMorning(page);
  await settings(page);
  await page.getByLabel('Частота кадрів').selectOption('60');
  await page.getByLabel('Рух камери').selectOption('reduce');
  await resume(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.perf?.().cap)).toBe(30);
  const count = await draws(page);
  expect(count).toBeGreaterThan(20);
  expect(count).toBeLessThan(50);
  await expectSnap(page);
});
