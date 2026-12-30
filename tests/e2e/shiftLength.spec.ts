import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { explanations, lessons } from '../../src/content/story';
import { awaitEggs } from '../unit/waiting';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { expect, savedSlots, seedSave, test, oneEngine } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page): Promise<GameState | undefined> => (await savedSlots(page)).primary?.state;

async function reloadAndContinue(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('note').getByRole('button', { name: 'Зрозуміло' }).tap();
}

test('an eight-hour shift is chosen at night, spends Lev’s budget and ends at 17:00', async ({ page }) => {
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

  await button(page, 'Герої').tap();
  await expect(page.getByRole('button', { name: /Скрипить, але тримається, вивчено/ })).toBeAttached();
  await expect(page.getByRole('button', { name: /Здоровий темп/ })).toBeAttached();
  await page.getByRole('button', { name: /Здоровий темп/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('skill-map.png') });

  await button(page, 'Зміна').tap();
  await page.getByRole('region', { name: 'Зміна 10 год' }).locator('summary').tap();
  await expect(page.getByRole('region', { name: 'Зміна 10 год' }).getByRole('button')).toBeDisabled();
  await page.getByRole('region', { name: 'Зміна 8 год' }).locator('summary').tap();
  await page.screenshot({ path: test.info().outputPath('shift-night.png') });
  await button(page, 'Працювати 8 год').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Зміна 8 год' }).locator('summary')).toBeFocused();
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

test('a trained cook covers midnight through reload, wages and report, then closes early the next day', oneEngine, async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(1);
  Object.assign(state, { day: 5, phase: 'night', skills: ['F07', 'F09', 'F10', 'D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D08'], wroteOff: true, menu: ['tea', 'toast'], cashMinor: 200_000 });
  state.ledger.openingMinor = state.cashMinor;
  // Hints are on, and only the late shift still has something to tell.
  state.story.learned = ['intro', ...lessons.map(({ id }) => id), ...explanations.map(({ id }) => id).filter(id => id !== 'late-shift')];
  expect(dispatch(state, createPauseController(), { type: 'HIRE_WORKER', workerId: 'cook-1' }).accepted).toBe(true);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);
  await button(page, 'Зміна').tap();
  const card = page.getByRole('region', { name: 'Підказка' });
  await expect(card).toHaveCount(0);
  await page.getByRole('region', { name: 'Зміна 15 год' }).locator('summary').tap();
  await button(page, 'Працювати 15 год').tap();
  await expect(card).toContainText('Коли Лев відпрацює, готуватиме Остап');
  await expect(card).toContainText('день скоротиться');
  await expect(card).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: test.info().outputPath('late-shift-card.png') });
  await card.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(card).toHaveCount(0);
  await expect(page.getByText('Фактично завтра: до 00:00.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Районний радар' })).toContainText('23:00–00:00');
  await page.screenshot({ path: test.info().outputPath('midnight-shift.png') });
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(1000));
    return (await saved(page))?.tick;
  }, { timeout: 60_000 }).toBeGreaterThan(8000);
  await reloadAndContinue(page);
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(1000));
    return (await saved(page))?.phase;
  }, { timeout: 60_000 }).toBe('evening');
  const evening = (await saved(page))!;
  expect(evening.day).toBe(6);
  expect(evening.ledger.entries.filter(entry => entry.kind === 'wages').map(entry => entry.amountMinor)).toEqual([20_000]);
  await expect(page.locator('.report-grid')).toContainText('Зарплата');
  await expect(page.locator('.report-helper')).toContainText('Остап');
  await button(page, 'До ночі').tap();
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();
  await page.locator('button.hud-info').tap();
  await button(page, 'Зачинити раніше').tap();
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(700));
    return (await saved(page))?.phase;
  }, { timeout: 30_000 }).toBe('evening');
  expect((await saved(page))!.day).toBe(7);
  await expect(page.locator('.report-rating')).toContainText('Зачинилися раніше');
});
