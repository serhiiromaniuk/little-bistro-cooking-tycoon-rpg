import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { findDish } from '../../src/content/dishes';
import { lookOf } from '../../src/content/looks';
import { hireWorker } from '../../src/core/staff';
import { awaitEggs, pan, raw, takeWares } from '../unit/waiting';
import { advanceUntil, expect, resumeWithLooks, savedSlots, seedSave, targetPoint, test, ticketOf } from './fixtures';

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
  await page.locator('.hud-info').tap();
  await expect(page.locator('.shift-panel')).toContainText('Видача 1/3');
  await button(page, 'Закрити').tap();
  await dismiss();
  await page.screenshot({ path: test.info().outputPath('cook-pass.png') });
});

test('Ostap says why he waits with a toast while Lev’s pans fill both burners, and goes on when Lev lifts one', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1), 2);
  Object.assign(state.orders[1]!, { dishId: 'toast', priceMinor: findDish('toast')!.priceMinor });
  for (const guest of state.guests) guest.patience = 3600;
  Object.assign(state, { skills: ['F01', 'F07', 'F09', 'F10'], wroteOff: true, phase: 'night', items: ['second-burner'], story: { learned: [], opened: [], hints: false } });
  expect(typeof hireWorker(state, 'cook-1')).toBe('object');
  Object.assign(state, { phase: 'service', tick: 1000, phaseStartTick: 1000 });
  // The eggs of table 1, and a pan whose guest has gone.
  Object.assign(state.stations, { stove: pan(1000), stove2: pan(1000) });
  state.staff[0]!.carrying = { ...raw('toast'), byStaff: true };
  takeWares(state);

  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
  const note = page.locator('.fullscreen-note button');
  if (await note.isVisible()) await note.tap();
  await page.addStyleTag({ content: '.dev-panel { display: none; }' });

  const why = 'Остап чекає: обидві конфорки зайняті';
  // Not the first order, so the reason is in what its button says, not on the card.
  const ticket = ticketOf(page, 'Тост із сиром').getByRole('button');
  await advanceUntil(page, () => says(page)).toBe('Остап · чекає: обидві конфорки зайняті · тост із сиром');
  await expect(page.getByRole('status').filter({ hasText: why })).toBeVisible();
  await expect(ticket).toHaveAttribute('aria-label', new RegExp(why));
  await page.screenshot({ path: test.info().outputPath('cook-waits.png') });

  // The eggs get ready: he leaves both pans where they are, and the reason stays up.
  await advanceUntil(page, () => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(1125);
  await expect(ticket).toHaveAttribute('aria-label', new RegExp(why));
  await expect(page.getByRole('status').filter({ hasText: why })).toBeVisible();
  const stove = await targetPoint(page, 'stove');
  await page.touchscreen.tap(stove.x, stove.y);
  await advanceUntil(page, () => says(page)).toBe('Остап · стежить за плитою');
  await expect(ticket).toHaveAttribute('aria-label', /Готує Остап/);
  await expect(page.getByRole('status').filter({ hasText: why })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('cook-goes-on.png') });
  await advanceUntil(page, async () => (await saved(page))?.pass.map(({ dishId, byStaff }) => [dishId, byStaff])).toEqual([['toast', true]]);
});
