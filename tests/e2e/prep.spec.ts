// Prepared portions on a small phone (TR §3.3 «T25 prep»): cut in the morning from the board's
// chooser, served twice from the container with a reload in between, and the rest written off in the
// report. Only the waiting is hurried by the test clock.
import type { Locator, Page } from '@playwright/test';
import { advanceUntil, cameraSettled, expect, heroes, savedSlots, seedSave, targetPoint, test } from './fixtures';
import { heroRoles } from '../../src/content/heroes';
import { findDish } from '../../src/content/dishes';
import { money } from '../../src/content/money';
import { createGameState } from '../../src/core/state';
import { ingredients } from '../../src/content/ingredients';
import { awaitEggs, costOf } from '../unit/waiting';

test.use({ viewport: { width: 667, height: 320 } });

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const hero = (page: Page, n: 1 | 2) => button(page, new RegExp(`^${heroRoles[`hero-${n}`].name},`)).tap();
const saved = async (page: Page) => (await savedSlots(page)).primary!.state;
const containers = (page: Page) => page.evaluate(() => window.__bistro?.containers?.() ?? null);
const carried = async (page: Page, index: number) => (await heroes(page))[index]!.carrying;

async function tap(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

async function resume(page: Page) {
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  // No fullscreen here, so the Home Screen note comes up as on an iPhone; a player puts it away.
  await button(page, 'Зрозуміло').tap();
}

/** Hurries the clock until the screen that ends it is up. */
async function until(page: Page, shown: Locator) {
  await expect(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(2000));
    await expect(shown).toBeVisible({ timeout: 200 });
  }).toPass({ timeout: 30_000 });
}

/** Lev plates a portion at the counter and passes it; Mira takes it to the table. */
async function serveSalad(page: Page, tableId: string) {
  await hero(page, 1);
  await tap(page, 'shelf');
  await advanceUntil(page, async () => (await carried(page, 0))?.stepsDone).toBe(2);
  await tap(page, 'counter');
  await advanceUntil(page, async () => (await carried(page, 0))?.stepsDone).toBe(3);
  await tap(page, 'pass');
  await advanceUntil(page, () => carried(page, 0)).toBeNull();
  await hero(page, 2);
  await tap(page, 'pass');
  await advanceUntil(page, async () => (await carried(page, 1))?.dishId).toBe('salad');
  await tap(page, tableId);
  await advanceUntil(page, () => carried(page, 1)).toBeNull();
}

test('portions cut in the morning serve two orders and the rest expires in the report', async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const morning = createGameState(0);
  // The tomatoes are on their last day, and there are only enough for the three portions.
  Object.assign(morning, { day: 4, menu: ['tea', 'salad'], items: ['containers'], skills: ['F07'], wroteOff: true, story: { learned: [], opened: [], hints: false },
    batches: ([['tomato', 3, 4], ['cucumber', 6, 5], ['oil', 6, null]] as const).map(([ingredientId, count, expiresDay]) => ({ id: ingredientId, ingredientId, count, unitCostMinor: ingredients.find(({ id }) => id === ingredientId)!.unitCostMinor, expiresDay })) });
  await seedSave(page, morning);
  await page.reload();
  await resume(page);
  await expect.poll(() => containers(page)).toEqual(['Контейнери порожні']);

  // With nothing on order, a tap on the board asks what to prepare.
  await tap(page, 'cutting-board');
  const chooser = page.getByRole('dialog', { name: 'Заготовка' });
  await expect(chooser.getByRole('button', { name: findDish('salad')!.name })).toHaveAttribute('aria-pressed', 'true');
  await expect(chooser).toContainText(`Продукти: ${money(costOf('salad'))}`);
  await expect(chooser).toContainText('Нарізати: 4,5\u00a0с, руками 2,3\u00a0с');
  await chooser.getByRole('button', { name: 'Більше порцій' }).tap();
  await chooser.getByRole('button', { name: 'Більше порцій' }).tap();
  // A fourth has no tomato.
  await expect(chooser.getByRole('button', { name: 'Більше порцій' })).toBeDisabled();
  await expect(chooser).toContainText(`Продукти: ${money(3 * costOf('salad'))}`);
  await expect(chooser).toContainText('Нарізати: 9\u00a0с, руками 4,5\u00a0с');
  await expect(chooser).toContainText('Зберігати до Дня 4');
  await page.screenshot({ path: test.info().outputPath('chooser.png') });
  const confirm = chooser.getByRole('button', { name: 'Нарізати 3 порції' });
  await expect(confirm).toBeInViewport({ ratio: 1 });
  await confirm.tap();
  await expect(chooser).toHaveCount(0);
  const listed = (portions: number) => ['Контейнери', `${findDish('salad')!.name}\n×${portions} · ⚠ сьогодні`];
  await advanceUntil(page, () => containers(page)).toEqual(listed(3));

  // Two guests at the tables who ordered it.
  await button(page, 'Пауза').tap();
  await expect.poll(async () => (await saved(page)).preps.length).toBe(1);
  const service = awaitEggs(await saved(page), 2);
  service.guests.forEach(guest => Object.assign(guest, { budgetMinor: 8000, patience: 2700 }));
  service.orders.forEach(order => Object.assign(order, { dishId: 'salad', priceMinor: 7500 }));
  Object.assign(service, { phase: 'service', phaseStartTick: service.tick });
  // From the title, where no running game writes over the seeded one.
  await page.goto('about:blank');
  await page.goto('/?renderer=canvas');
  await seedSave(page, service);
  await page.reload();
  await resume(page);
  await expect(page.locator('.ticket strong')).toHaveText(['Візьми порцію з полиці']);
  await expect(page.locator('.ticket').nth(1).getByRole('button')).toHaveAttribute('aria-label', /Забрати порцію з полиці/);

  await serveSalad(page, 'table-1');
  await expect.poll(() => containers(page)).toEqual(listed(2));
  await button(page, 'Пауза').tap();
  await expect.poll(async () => (await saved(page)).preps[0]!.costsMinor.length).toBe(2);
  await page.reload();
  await resume(page);
  await expect.poll(() => containers(page)).toEqual(listed(2));
  await serveSalad(page, 'table-2');
  await expect.poll(() => containers(page)).toEqual(listed(1));
  await hero(page, 1);
  await cameraSettled(page);
  // The box of the one prep left stands whole on the screen.
  const { boxes } = await page.evaluate(() => window.__bistro!.signs!());
  expect(boxes).toHaveLength(1);
  const buttons = await Promise.all((await page.locator('.hud-bottom button').all()).map(async found => (await found.boundingBox())!));
  for (const { left, top, right, bottom } of boxes) {
    expect(left >= 0 && top >= 0 && right <= 667 && bottom <= 320).toBe(true);
    expect(buttons.filter(({ x, y, width, height }) => left < x + width && x < right && top < y + height && y < bottom)).toEqual([]);
  }
  await page.screenshot({ path: test.info().outputPath('containers.png') });

  await until(page, button(page, 'До ночі'));
  await button(page, 'До ночі').tap();
  await expect(page.locator('.stock-warning')).toContainText(`${findDish('salad')!.name} (заготовка) — порцій: 1.`);
  await expect(page.getByRole('region', { name: 'Заготовки в контейнерах' })).toContainText('викинуть до ранку');
  await button(page, 'Перейти до ранку').tap();
  await expect.poll(() => containers(page)).toEqual(['Контейнери порожні']);

  await until(page, button(page, 'До ночі'));
  await expect(page.locator('.report-detail', { hasText: 'з них прострочено' })).toContainText(money(costOf('salad')));
});


test('the board prepares portions during quiet service', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = createGameState(0);
  Object.assign(state, { day: 4, phase: 'service', phaseStartTick: state.tick, menu: ['tea', 'salad'], items: ['containers'], skills: ['F07'], wroteOff: true, story: { learned: [], opened: [], hints: false },
    batches: ([['tomato', 3, 5], ['cucumber', 3, 5], ['oil', 3, null]] as const).map(([ingredientId, count, expiresDay]) => ({ id: ingredientId, ingredientId, count, unitCostMinor: ingredients.find(item => item.id === ingredientId)!.unitCostMinor, expiresDay })) });
  await seedSave(page, state);
  await page.reload();
  await resume(page);
  await tap(page, 'cutting-board');
  const chooser = page.getByRole('dialog', { name: 'Заготовка' });
  await expect(chooser).toBeVisible();
  await chooser.getByRole('button', { name: 'Нарізати 1 порцію' }).tap();
  await advanceUntil(page, () => containers(page)).toEqual(['Контейнери', `${findDish('salad')!.name}\n×1`]);
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('service-containers.png') });
});
