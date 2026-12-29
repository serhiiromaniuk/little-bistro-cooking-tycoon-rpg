import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { lessons } from '../../src/content/story';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, savedSlots, seedSave, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page): Promise<GameState | undefined> => (await savedSlots(page)).primary?.state;
const sign = (page: Page) => page.evaluate(() => window.__bistro?.doorSign?.() ?? null);

async function reloadAndContinue(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

test('the clock opens D05, hangs the sign and closes early with one review for it', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  Object.assign(state, { day: 2, phase: 'service', skills: ['D03', 'D04', 'D05'] });
  state.story.learned = ['intro', 'delay-warning', ...lessons.map(({ id }) => id)];
  awaitEggs(state);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);

  // The browser refuses fullscreen here, and its note holds the card back.
  await page.getByRole('note').getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(page.locator('.hint-card')).toHaveAttribute('data-lesson', 'early-close');
  await button(page, 'Зрозуміло').tap();

  const clock = page.locator('button.hud-info');
  const panel = page.locator('.shift-choices');
  await clock.tap();
  // Both prices and buttons fit inside the day panel's scroll port.
  await expect(panel).toContainText('без відгуку, але й без оплати');
  await expect(panel).toContainText('Відгук про надійність: 0 зі 100');
  await expect(panel).toContainText('Без замовлення підуть: 0. Прийняті замовлення (1)');
  for (const price of await panel.locator('.shift-choice p').all()) expect(await price.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  for (const name of ['Повісити табличку', 'Зачинити раніше']) {
    await button(page, name).scrollIntoViewIfNeeded();
    // A fraction of a pixel may stay under the edge of the scroll port.
    await expect(button(page, name)).toBeInViewport({ ratio: 0.98 });
  }
  await page.screenshot({ path: test.info().outputPath('shift-panel.png') });

  await button(page, 'Повісити табличку').tap();
  await expect.poll(() => sign(page)).toBe('Повна посадка');
  await expect.poll(async () => (await saved(page))?.seatingStopped).toBe(true);
  await button(page, 'Закрити').tap();
  await expect(panel).toHaveCount(0);
  // The door is in Mira's half of the room.
  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('shift-sign.png') });

  await clock.tap();
  await button(page, 'Зачинити раніше').tap();
  await expect(panel).toHaveCount(0);
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => sign(page)).toBeNull();
  await expect.poll(async () => (await saved(page))?.phase).toBe('closing');

  await reloadAndContinue(page);
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(700));
    return (await saved(page))?.phase;
  }, { timeout: 30_000 }).toBe('evening');
  const rating = page.locator('.report-rating');
  await expect(rating).toContainText('Один відгук лише про надійність: 0 зі 100.');
  // The order left uncooked is judged by its guest, beside the one review for closing.
  await expect(rating).toContainText('відгуків: 2');
  await expect(page.locator('.report-grid').first()).toContainText('Втрачено');
  await expect(page.locator('.report-grid').first()).toContainText('Бістро зачинилося');
  await page.setViewportSize({ width: 844, height: 390 });
  await rating.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('shift-report.png') });
  await reloadAndContinue(page);
  await expect(rating).toContainText('відгуків: 2');
});
