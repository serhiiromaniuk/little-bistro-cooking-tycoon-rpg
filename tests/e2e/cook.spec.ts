import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { expect, savedSlots, seedSave, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page): Promise<GameState | undefined> => (await savedSlots(page)).primary?.state;
const says = (page: Page) => page.evaluate(() => window.__bistro?.staff?.()[0]?.says ?? null);

test('the cook is hired at night and brings his tea to the pass by himself, while Lev lines up a second job', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  // The queue takes orders at the table, so nothing has to be tapped for the cook to get one.
  Object.assign(state, { day: 2, phase: 'night', skills: ['F01', 'F07', 'F09', 'F10', 'D03', 'D11'], wroteOff: true, items: ['e-queue'], menu: ['tea', 'salad'], mastery: { salad: 15 } });
  state.wares.plate = { clean: 5, dirty: 1 };
  state.story.hints = false;
  state.story.learned = ['third-morning'];
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const cards = button(page, 'Зрозуміло');
  const dismiss = async () => { while (await cards.isVisible()) await cards.tap(); };
  await dismiss();

  await button(page, 'Персонал').tap();
  await button(page, 'Найняти: Остап').tap();
  await expect.poll(async () => (await saved(page))?.staff.map(({ id }) => id)).toEqual(['cook-1']);
  const card = page.getByRole('region', { name: 'Остап' });
  await expect(card).toContainText('Знає: Чай, Тост із сиром, Яєчня.');
  await button(page, 'Навчити: Овочевий салат').tap();
  await expect(card).toContainText('Вчить: Овочевий салат');
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('cook-tab.png') });
  await dismiss();
  await button(page, 'Перейти до ранку').tap();
  await dismiss();

  // Lev washes in the morning and can line another kitchen job up behind it.
  await expect.poll(() => page.evaluate(() => window.__bistro?.targetPoint?.('sink') ?? null)).not.toBeNull();
  const sink = (await page.evaluate(() => window.__bistro!.targetPoint!('sink')))!;
  await page.touchscreen.tap(sink.x, sink.y);
  await expect(button(page, 'Потім: нарізати')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('cook-queue-offers.png') });
  await button(page, 'Потім: стати за стільницю').tap();
  await expect(button(page, 'Прибрати з черги: стати за стільницю')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('cook-queue.png') });
  await button(page, 'Відкрити').tap();

  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(100));
    return says(page);
  }, { timeout: 30_000 }).toMatch(/^Остап · .*чай$/);
  expect(await page.evaluate(() => window.__bistro!.spriteFrame!('cook-1'))).toBe('cook');
  await page.screenshot({ path: test.info().outputPath('cook-works.png') });
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(20));
    return (await saved(page))?.pass.map(({ dishId, byStaff }) => [dishId, byStaff]);
  }, { timeout: 30_000 }).toContainEqual(['tea', true]);
  await expect(page.locator('.hud-info')).toContainText('Видача');
  await dismiss();
  await page.screenshot({ path: test.info().outputPath('cook-pass.png') });
});
