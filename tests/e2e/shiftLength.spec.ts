import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { lessons } from '../../src/content/story';
import { awaitEggs } from '../unit/waiting';
import { expect, savedSlots, seedSave, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page): Promise<GameState | undefined> => (await savedSlots(page)).primary?.state;

async function reloadAndContinue(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('note').getByRole('button', { name: 'Зрозуміло' }).tap();
}

test('an eight-hour shift is chosen at night, spends Лев’s budget and ends at 17:00', async ({ page }) => {
  // The browser refuses fullscreen here, as an iPhone does.
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  Object.assign(state, { day: 3, phase: 'night', skills: ['F11', 'F12'], breaks: 3 });
  state.story.learned = ['intro', 'fourth-morning', ...lessons.map(({ id }) => id)];
  state.story.hints = false;
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);

  await button(page, 'Навички').tap();
  await expect(page.getByRole('button', { name: /Скрипить, але тримається, вивчено/ })).toBeAttached();
  await expect(page.getByRole('button', { name: /Здоровий темп/ })).toBeAttached();
  await page.getByRole('button', { name: /Здоровий темп/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('skill-map.png') });

  await button(page, 'Зміна').tap();
  await expect(page.getByRole('region', { name: 'Зміна 10 год' }).getByRole('button')).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath('shift-night.png') });
  await button(page, 'Працювати 8 год').tap();
  await expect(button(page, 'Обрано: 8 год')).toBeVisible();
  await expect.poll(async () => (await saved(page))?.shiftHours).toBe(8);

  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();
  const cook = page.getByRole('button', { name: /^Лев,/ });
  await expect(cook).toContainText('⏳ 7:00');
  await button(page, 'Перерва').tap();
  await expect(cook).toContainText('☕');
  await expect(button(page, 'Перерва')).toHaveCount(0);
  await expect.poll(async () => (await saved(page))?.breaks).toBe(4);
  await page.screenshot({ path: test.info().outputPath('shift-break.png') });

  // Ten ticks before the end of the eight hours, with one guest still waiting for eggs.
  await page.reload();
  const open = (await saved(page))!;
  Object.assign(open, { tick: open.phaseStartTick + 9590, arrivals: [], guests: [], orders: [] });
  await seedSave(page, awaitEggs(open));
  await reloadAndContinue(page);
  await expect(page.locator('.hud-info')).toContainText('17:00');
  await expect.poll(async () => (await saved(page))?.phase).toBe('closing');
  await page.screenshot({ path: test.info().outputPath('shift-closing.png') });
});
