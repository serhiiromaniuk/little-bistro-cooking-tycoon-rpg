// Recipes of several stations (T22): a night's shopping and a new recipe on the menu, then a salad and
// a pasta cooked and served by real taps. Only the waiting is hurried by the test clock.
import type { Page } from '@playwright/test';
import { bothSizes, collect, advanceUntil, expect, heroes, savedSlots, seedSave, targetPoint, test, ticketOf, oneEngine } from './fixtures';
import { paintedIcons } from './icons';
import { ingredients } from '../../src/content/ingredients';
import { heroRoles } from '../../src/content/heroes';
import { findDish } from '../../src/content/dishes';
import { findSkill } from '../../src/content/skills';
import { knownDishes } from '../../src/core/items';
import { createGameState } from '../../src/core/state';
import { awaitEggs, plated, takeWares } from '../unit/waiting';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const hero = (page: Page, n: 1 | 2) => button(page, new RegExp(`^${heroRoles[`hero-${n}`].name},`)).tap();
const saved = async (page: Page) => (await savedSlots(page)).primary!.state;
// Only the first card shows its step; every card's button says its own.
const onTicket = (page: Page, dish: string) => ticketOf(page, dish).getByRole('button');
const saying = (words: string) => new RegExp(`\\. ${words}\\. `);
const carried = async (page: Page, index = 0) => (await heroes(page))[index]!.carrying;
const advance = (page: Page, ticks: number) => page.evaluate((count) => window.__bistro!.advanceFrames!(count), ticks);

async function tap(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

async function resume(page: Page) {
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  // No fullscreen here, so the Home Screen note comes up as on an iPhone; a player puts it away.
  await button(page, 'Зрозуміло').tap();
  // The dialogs are up before the room can be asked about its heroes.
  await page.waitForFunction(() => window.__bistro?.heroes);
}

/** Taps the station and waits until the food in the cook's hands has that many steps done. */
async function work(page: Page, station: string, stepsDone: number) {
  await tap(page, station);
  await advanceUntil(page, async () => (await carried(page))?.stepsDone).toBe(stepsDone);
  await expect.poll(async () => (await carried(page))?.stepsDone, { timeout: 20_000 }).toBe(stepsDone);
}

async function pass(page: Page) {
  await tap(page, 'pass');
  await advanceUntil(page, () => carried(page)).toBeNull();
  await expect.poll(async () => carried(page), { timeout: 15_000 }).toBeNull();
}

/** The daughter takes the dish from the pass to its table. */
async function serve(page: Page, dishId: string, tableId: string) {
  await hero(page, 2);
  await tap(page, 'pass');
  await advanceUntil(page, async () => (await carried(page, 1))?.dishId).toBe(dishId);
  await expect.poll(async () => (await carried(page, 1))?.dishId, { timeout: 15_000 }).toBe(dishId);
  await tap(page, tableId);
  await advanceUntil(page, () => ticketOf(page, findDish(dishId)!.name).evaluate((el) => el.className)).toMatch(/ticket-(eating|paying)/);
  await expect(ticketOf(page, findDish(dishId)!.name)).toHaveClass(/ticket-(eating|paying)/, { timeout: 15_000 });
}

test('menu, stock and order rows show the pictures of their dishes and products at 667×320', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  // Both books and a family variation: every product is sold and the variation is a dish of its own.
  const night = createGameState(0);
  // The family book opens with J01, which a stable dish unlocks.
  Object.assign(night, { day: 6, phase: 'night', items: ['breakfast-book', 'italian-book'], mastery: { tea: 8 }, story: { learned: ['first-dish'], opened: [], hints: false } });
  const learn = (id: string) => { findSkill(id)!.prerequisites.forEach(learn); if (!night.skills.includes(id)) night.skills.push(id); };
  ['F05', 'J01'].forEach(learn);
  night.lab.book.push({ variantId: 'pancakes-milk-cream', name: 'Святкові' });
  const dishIcons = knownDishes(night).map(({ id }) => `dish-${id}`);
  expect(dishIcons).toContain('dish-pancakes-milk-cream');
  await seedSave(page, night);
  await page.reload();
  await resume(page);
  const panel = page.locator('.night-panel');

  await button(page, 'Меню').tap();
  await expect(panel.locator('.icon')).toHaveCount(dishIcons.length);
  expect(await paintedIcons(panel)).toEqual(dishIcons);
  await panel.locator('.night-row').first().evaluate(element => element.scrollIntoView());
  await page.screenshot({ path: test.info().outputPath('icons-menu.png') });

  await button(page, 'Запаси').tap();
  await expect(panel.locator('.icon')).toHaveCount(ingredients.length + dishIcons.length);
  expect(await paintedIcons(panel)).toEqual([...ingredients.map(({ id }) => `ingredient-${id}`), ...dishIcons]);
  await panel.locator('.night-row').first().evaluate(element => element.scrollIntoView());
  await page.screenshot({ path: test.info().outputPath('icons-stock.png') });

  const service = awaitEggs(createGameState(0), 2);
  Object.assign(service, { phase: 'service', phaseStartTick: service.tick, items: night.items, skills: night.skills, mastery: night.mastery, lab: night.lab, story: night.story });
  const ordered = ['mushroom-pasta', 'pancakes-milk-cream'];
  for (const [i, dishId] of ordered.entries()) Object.assign(service.orders[i]!, { dishId, priceMinor: findDish(dishId)!.priceMinor });
  await page.goto('about:blank');
  await page.goto('/?renderer=canvas');
  await seedSave(page, service);
  await page.reload();
  await resume(page);
  await expect(page.locator('.ticket')).toHaveCount(2);
  expect(await paintedIcons(page.locator('.tickets'), 'hud')).toEqual(ordered.map(id => `dish-${id}`));
  // Nothing of an order's words is cut off beside its picture.
  expect(await page.locator('.ticket').evaluateAll(all => all.flatMap(row => [...row.querySelectorAll('button *')]
    .filter(el => el.getBoundingClientRect().right > row.getBoundingClientRect().right || (el.clientWidth && el.scrollWidth > el.clientWidth))
    .map(el => el.textContent)))).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('icons-orders.png') });
});

test('a new recipe is stocked and added at night, then salad and pasta are served by taps', async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  // The night after Day 2, when the pasta enters the book.
  const night = createGameState(0);
  Object.assign(night, { day: 2, phase: 'night', story: { learned: [], opened: [], hints: false } });
  await seedSave(page, night);
  await page.reload();
  await resume(page);

  const card = page.getByRole('region', { name: 'Новий рецепт: Паста з томатами' });
  await expect(card).toContainText('Шлях: Продукти → нарізати → на плиту');
  await bothSizes(page, card, 'recipe-card');
  for (const name of ['Томат', 'Томат', 'Огірок', 'Олія', 'Олія', 'Паста']) await button(page, `Більше: ${name}`).tap();
  await button(page, 'Купити запаси').tap();
  await expect.poll(async () => (await saved(page)).cashMinor).toBe(90_000 - 6100);
  await button(page, 'Меню').tap();
  await button(page, 'Додати: Овочевий салат').tap();
  await button(page, 'Додати: Паста з томатами').tap();
  await expect(button(page, 'Прибрати: Паста з томатами')).toBeVisible();
  await expect(page.locator('.night-panel').getByText('Шлях: Продукти → нарізати → на плиту → зняти з плити → викласти → видача')).toBeVisible();
  await bothSizes(page, button(page, 'Прибрати: Паста з томатами'), 'menu');
  await button(page, 'Перейти до ранку').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('morning');

  // Seat two guests who can afford their orders.
  const service = awaitEggs(await saved(page), 2);
  Object.assign(service.guests[0]!, { budgetMinor: 8000, patience: 1800 });
  Object.assign(service.guests[1]!, { type: 'couple', budgetMinor: 12000, patience: 2200 });
  expect(service.menu).toEqual(['tea', 'toast', 'fried-eggs', 'salad', 'pasta']);
  Object.assign(service, { phase: 'service', phaseStartTick: service.tick });
  for (const [i, dishId] of ['salad', 'pasta'].entries()) Object.assign(service.orders[i]!, { dishId, priceMinor: findDish(dishId)!.priceMinor });
  // From the title, where no running game writes over the seeded one.
  await page.goto('about:blank');
  await page.goto('/?renderer=canvas');
  await seedSave(page, service);
  await page.reload();
  await resume(page);

  await collect(page);
  await expect(onTicket(page, 'Овочевий салат')).toHaveAttribute('aria-label', saying('Наріж на дошці · стіл 1'));
  await work(page, 'cutting-board', 2);
  await expect(onTicket(page, 'Овочевий салат')).toHaveAttribute('aria-label', saying('Виклади на стільниці · стіл 1'));
  await work(page, 'counter', 3);
  await pass(page);

  // Pause to commit the work in progress before reloading between autosaves.
  await collect(page);
  await tap(page, 'cutting-board');
  await advanceUntil(page, async () => (await heroes(page))[0]!.task?.progress ?? 0).toBeGreaterThan(30);
  await expect.poll(async () => (await heroes(page))[0]!.task?.progress ?? 0, { timeout: 15_000 }).toBeGreaterThan(30);
  await button(page, 'Пауза').tap();
  await expect.poll(async () => (await saved(page)).characters[0]!.task?.progress ?? 0).toBeGreaterThan(30);
  await page.reload();
  await resume(page);
  expect((await heroes(page))[0]!.task).toMatchObject({ operationId: 'chop', dishId: 'pasta', stage: 'working' });
  expect((await heroes(page))[0]!.task!.progress).toBeGreaterThan(30);
  await advanceUntil(page, async () => (await carried(page))?.stepsDone).toBe(2);
  await expect.poll(async () => (await carried(page))?.stepsDone, { timeout: 20_000 }).toBe(2);
  await expect(onTicket(page, 'Паста з томатами')).toHaveAttribute('aria-label', saying('Поставити на плиту'));
  await tap(page, 'stove');
  await advanceUntil(page, () => onTicket(page, 'Паста з томатами').getAttribute('aria-label')).toMatch(saying('Зачекати біля плити'));
  await expect(onTicket(page, 'Паста з томатами')).toHaveAttribute('aria-label', saying('Зачекати біля плити'), { timeout: 15_000 });

  // It boils while the daughter serves the salad.
  await serve(page, 'salad', 'table-1');
  await advance(page, findDish('pasta')!.heatingTicks);
  await hero(page, 1);
  await expect(onTicket(page, 'Паста з томатами')).toHaveAttribute('aria-label', saying('Зніми з плити · стіл 2'));
  await work(page, 'stove', 3);
  await expect(onTicket(page, 'Паста з томатами')).toHaveAttribute('aria-label', saying('Виклади на стільниці · стіл 2'));
  await work(page, 'counter', 4);
  await page.screenshot({ path: test.info().outputPath('pasta.png') });
  await pass(page);
  await serve(page, 'pasta', 'table-2');

  // Both eat and pay; the desk takes one guest at a time.
  const cash = (await saved(page)).cashMinor;
  await advance(page, 1000);
  for (const left of [1, 0]) {
    await tap(page, 'cash-desk');
    await advanceUntil(page, () => page.locator('.ticket').count()).toBe(left);
    await expect(page.locator('.ticket')).toHaveCount(left, { timeout: 15_000 });
  }
  await expect.poll(async () => (await saved(page)).cashMinor).toBe(cash + 7500 + 10_000);
  expect((await saved(page)).ledger.entries.filter(({ kind }) => kind === 'cogs').map(({ amountMinor }) => amountMinor)).toEqual([2600, 3500]);
});

test('the breakfast book unlocks pancakes for shopping and service', oneEngine, async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const night = createGameState(0);
  Object.assign(night, { phase: 'night', skills: ['F05'], story: { learned: [], opened: [], hints: false } });
  await seedSave(page, night);
  await page.reload();
  await resume(page);
  await button(page, 'Магазин').tap();
  await page.locator('.night-item-card summary', { hasText: 'Книга «Домашні сніданки»' }).tap();
  await expect(page.getByText('Потрібна навичка «Кулінарні спогади»')).toBeVisible();
  await button(page, 'Купити: Книга «Домашні сніданки»').tap();
  await expect.poll(async () => (await saved(page)).items).toContain('breakfast-book');
  await button(page, 'Запаси').tap();
  for (const name of ['Борошно', 'Молоко']) await button(page, `Більше: ${name}`).tap();
  await button(page, 'Купити запаси').tap();
  await button(page, 'Меню').tap();
  await button(page, 'Додати: Млинці').tap();
  await expect(page.getByText('Продукти: борошно, яйця, молоко, масло')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('pancakes-menu.png') });
  await button(page, 'Перейти до ранку').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('morning');

  const service = awaitEggs(await saved(page));
  Object.assign(service.guests[0]!, { type: 'grandma', budgetMinor: 9500, patience: 3600 });
  Object.assign(service, { phase: 'service', phaseStartTick: service.tick });
  Object.assign(service.orders[0]!, { dishId: 'pancakes', priceMinor: 9500 });
  await page.goto('about:blank');
  // The clock skips most of the shift. Keep the backing canvas small for the repeated draws.
  await page.goto('/?renderer=canvas&size=960x540');
  await seedSave(page, service);
  await page.reload();
  await resume(page);
  await collect(page);
  await expect(onTicket(page, 'Млинці')).toHaveAttribute('aria-label', saying('Збий тісто на стільниці · стіл 1'));
  await work(page, 'counter', 2);
  await tap(page, 'stove');
  await advanceUntil(page, () => onTicket(page, 'Млинці').getAttribute('aria-label')).toMatch(saying('Зачекай біля плити · стіл 1'));
  await expect(onTicket(page, 'Млинці')).toHaveAttribute('aria-label', saying('Зачекай біля плити · стіл 1'), { timeout: 15_000 });
  await advance(page, 140);
  await work(page, 'stove', 3);
  await work(page, 'counter', 4);
  await pass(page);
  await serve(page, 'pancakes', 'table-1');
  const cash = (await saved(page)).cashMinor;
  await advance(page, 1000);
  await tap(page, 'cash-desk');
  await advanceUntil(page, () => page.locator('.ticket').count()).toBe(0);
  await expect(page.locator('.ticket')).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(async () => (await saved(page)).cashMinor).toBe(cash + 9500);
  expect((await saved(page)).ledger.entries.filter(({ kind }) => kind === 'cogs').map(({ amountMinor }) => amountMinor)).toEqual([3200]);
});

test('the Italian book is bought and its salad is cooked, served and learned', oneEngine, async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const night = createGameState(0);
  Object.assign(night, { phase: 'night', skills: ['F05'], story: { learned: [], opened: [], hints: false } });
  await seedSave(page, night);
  await page.reload();
  await resume(page);
  await button(page, 'Магазин').tap();
  await page.locator('.night-item-card summary', { hasText: 'Книга італійської кухні' }).tap();
  await button(page, 'Купити: Книга італійської кухні').tap();
  await expect.poll(async () => (await saved(page)).items).toContain('italian-book');
  await button(page, 'Запаси').tap();
  for (const name of ['Моцарела', 'Базилік', 'Томат', 'Олія']) await button(page, `Більше: ${name}`).tap();
  await button(page, 'Купити запаси').tap();
  await button(page, 'Меню').tap();
  await button(page, 'Додати: Салат капрезе').tap();
  await expect(page.getByText('знайомство, +0 до якості · ще 3 подачі — і освоєння').first()).toBeVisible();
  await button(page, 'Перейти до ранку').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('morning');

  // An office guest waits for it, and the other new dishes are in sight to check their pictures.
  const service = awaitEggs(await saved(page), 2);
  Object.assign(service.guests[0]!, { type: 'office', budgetMinor: 11_000, patience: 2800 });
  Object.assign(service.guests[1]!, { phase: 'eating', sinceTick: service.tick, quality: 80, ware: 'plate', patience: 2700 });
  Object.assign(service, { phase: 'service', phaseStartTick: service.tick, items: [...service.items, 'breakfast-book', 'chalkboard'] });
  service.menu = knownDishes(service).map(dish => dish.id);
  Object.assign(service.orders[0]!, { dishId: 'caprese', priceMinor: 10_000 });
  Object.assign(service.orders[1]!, { dishId: 'bruschetta', priceMinor: 9500 });
  service.pass.push(plated(100, 'pizza'), plated(100, 'mushroom-pasta'));
  takeWares(service);
  await page.goto('about:blank');
  await page.goto('/?renderer=canvas');
  await seedSave(page, service);
  await page.reload();
  await resume(page);
  await collect(page);
  await expect(onTicket(page, 'Салат капрезе')).toHaveAttribute('aria-label', saying('Наріж на дошці · стіл 1'));
  await work(page, 'cutting-board', 2);
  await work(page, 'counter', 3);
  await pass(page);
  await page.screenshot({ path: test.info().outputPath('italian-kitchen.png') });
  await serve(page, 'caprese', 'table-1');
  await expect.poll(async () => (await saved(page)).mastery).toEqual({ caprese: 1 });
  const state = await saved(page);
  expect(state.mastery).toEqual({ caprese: 1 });
  expect(state.ledger.entries.filter(({ kind }) => kind === 'cogs').map(({ amountMinor }) => amountMinor)).toEqual([3100]);
});
