// The Roadmap §5 demo from the evening on: the report, a night's shopping that falls short, and a
// Day 2 on which the chalkboard has to say what ran out (Q08, Q19). Every move is a real tap; only
// the waiting is hurried by the test clock.
import type { Page } from '@playwright/test';
import { collect, advanceUntil, expect, heroes, leaveShift, savedSlots, seedSave, targetPoint, test, ticketOf, oneEngine } from './fixtures';
import { paintedIcons } from './icons';
import { items } from '../../src/content/items';
import { heroRoles } from '../../src/content/heroes';
import { findDish } from '../../src/content/dishes';
import { guestTypes } from '../../src/content/guests';
import { fullPatience, mealTicks } from '../../src/core/guests';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { post } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { chooseDish } from '../../src/core/recipes';
import { createGameState, type GameState } from '../../src/core/state';
import { consumeIngredients } from '../../src/core/stock';
import { takeWares } from '../unit/waiting';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const ticket = (page: Page) => page.locator('.ticket');
const saved = async (page: Page) => (await savedSlots(page)).primary!.state;
const tickNow = (page: Page) => page.evaluate(() => window.__bistro!.session!().tick);
const hero = (page: Page, n: 1 | 2) => button(page, new RegExp(`^${heroRoles[`hero-${n}`].name},`)).tap();

/** The end of Day 1: one meal sold, and of everything only one portion of tea left. */
function seededEvening(seed: number) {
  const state = createGameState(seed);
  Object.assign(state, { tick: 6599, phase: 'service', phaseStartTick: 600 });
  state.guests = [{ id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 2000,
    phase: 'eating', sinceTick: 6599, quality: 80, ware: 'plate', tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0 }];
  state.orders = [{ id: 'g1-1', guestId: 'g1-1', dishId: 'fried-eggs', priceMinor: 7000 }];
  takeWares(state);
  post(state, 'cogs', consumeIngredients(state.batches, findDish('fried-eggs')!.ingredients)!, 'g1-1');
  state.tally = { arrived: 1, paid: 0, lost: {}, served: { 'fried-eggs': 1 }, servedByStaff: {}, tipsMinor: 0, missing: {}, wasted: {}, helped: {} };
  for (const batch of state.batches) batch.count = batch.ingredientId === 'tea' || batch.ingredientId === 'water' ? 1 : 0;
  while (state.phase !== 'evening') step(state, createPauseController());
  state.story.learned.push('first-evening');
  return state;
}

/** Three office guests of Day 2, the first of whom asks for eggs, far enough apart to serve each by hand whatever the balance is. */
function threeGuests(state: GameState) {
  const { budgetMax } = guestTypes.find(({ id }) => id === 'office')!;
  state.arrivals = [20, 1520, 3020].map((after, i) => ({ id: `g2-${i + 1}`, tick: state.tick + after, type: 'office' as const, budgetMinor: budgetMax, returnsDishes: true, patience: fullPatience('office', state.day) }));
  for (state.rngState = 0; state.rngState < 500; state.rngState++) {
    const ahead = structuredClone(state), pause = createPauseController();
    while (ahead.phase === 'service' && ahead.guests[0]?.phase !== 'ordering') step(ahead, pause);
    const guest = ahead.guests[0];
    if (guest && chooseDish(ahead, guest)?.id === 'fried-eggs') return;
  }
  throw new Error('No draw makes the first guest ask for eggs');
}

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

/** Hurries the real frame driver on to that tick. */
async function skipTo(page: Page, tick: number) {
  const left = tick - await tickNow(page);
  if (left > 0) await page.evaluate((count) => window.__bistro!.advanceFrames!(count), left);
}

/** Hero 1 cooks and plates, hero 2 takes the order to table 1 and then the money at the desk. */
async function serveAndCharge(page: Page, dishId: 'tea' | 'fried-eggs') {
  const { name, heatingTicks } = findDish(dishId)!;
  await hero(page, 1);
  await collect(page, dishId === 'tea' ? 'tea-corner' : 'fridge');
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await saved(page)).stations.stove?.food.dishId).toBe(dishId);
  await expect.poll(async () => (await saved(page)).stations.stove?.food.dishId).toBe(dishId);
  await skipTo(page, (await saved(page)).stations.stove!.startTick + heatingTicks);
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(2);
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(2);
  await tap(page, 'counter');
  await advanceUntil(page, async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(3);
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.stepsDone, { timeout: 15_000 }).toBe(3);
  await tap(page, 'pass');
  await advanceUntil(page, () => ticket(page).and(page.getByLabel(new RegExp(`${name}.*На видачі`))).count()).toBe(1);
  await expect(ticket(page)).toHaveAttribute('aria-label', new RegExp(`${name}.*На видачі`), { timeout: 10_000 });
  await hero(page, 2);
  await tap(page, 'pass');
  await advanceUntil(page, async () => (await heroes(page))[1]!.carrying?.dishId).toBe(dishId);
  await expect.poll(async () => (await heroes(page))[1]!.carrying?.dishId, { timeout: 10_000 }).toBe(dishId);
  await tap(page, (await saved(page)).guests.find(({ phase }) => phase === 'waiting-food')!.tableId!);
  await advanceUntil(page, () => ticket(page).and(page.getByLabel(/Їсть/)).count()).toBe(1);
  await expect(ticket(page)).toHaveAttribute('aria-label', /Їсть/, { timeout: 10_000 });
  const eating = (await saved(page)).guests.find(guest => guest.phase === 'eating')!;
  await skipTo(page, eating.sinceTick + mealTicks(eating.type) + 1);
  await expect(ticket(page)).toHaveAttribute('aria-label', /Платить/, { timeout: 20_000 });
  // The ticket says so while the guest is still on the way, by the hatch, to the desk.
  await skipTo(page, await tickNow(page) + 60);
  await tap(page, 'cash-desk');
  await advanceUntil(page, () => ticket(page).count()).toBe(0);
  await expect(ticket(page)).toHaveCount(0, { timeout: 10_000 });
}

/** Mira goes to whoever is ready to order, at either table. */
async function takeOrder(page: Page, dish: string) {
  await hero(page, 2);
  const asking = () => page.evaluate(() => window.__bistro!.state!().guests.find(({ phase }) => phase === 'ordering')?.tableId ?? null);
  await advanceUntil(page, asking).not.toBeNull();
  await tap(page, (await asking())!);
  await advanceUntil(page, () => ticketOf(page, dish).count()).toBe(1);
}

async function writeBoard(page: Page, crossed: string[]) {
  await tap(page, 'entrance');
  await advanceUntil(page, async () => (await saved(page)).stopList).toEqual(crossed);
  await expect.poll(async () => (await saved(page)).stopList, { timeout: 20_000 }).toEqual(crossed);
}

test('the demo from the evening: shop short, run out, write the board and serve what is left', oneEngine, async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, seededEvening(0));
  await page.reload();
  await resume(page);

  // The report of Day 1.
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  await page.locator('.report-details summary').tap();
  const figure = (term: string) => page.locator('.report-grid dl > div', { has: page.locator('dt', { hasText: term }) }).locator('dd');
  await expect(figure('Виручка')).toHaveText('70 ₴');
  await expect(figure('Обслуговано')).toHaveText('1');
  await expect(figure('Каса зараз')).toHaveText('870 ₴');
  await button(page, 'До ночі').tap();

  // The night: set tomorrow's price, buy the chalkboard and one portion.
  await button(page, 'Меню').tap();
  await page.locator('.item-card summary', { hasText: 'Чай' }).tap();
  await button(page, 'Збільшити ціну: Чай').tap();
  await expect.poll(async () => (await saved(page)).prices.tea).toBe(3100);
  await page.screenshot({ path: test.info().outputPath('prices.png') });
  // Without D06 the shop says nothing about spending; with it, the estimate follows the purchase.
  const spending = page.getByRole('region', { name: 'Витрати за день' });
  await button(page, 'Магазин').tap();
  await page.locator('.night-item-card', { hasText: 'Дошка' }).locator('summary').tap();
  await expect(button(page, 'Купити: Дошка')).toBeVisible();
  await expect(spending).toHaveCount(0);
  await button(page, 'Герої').tap();
  await button(page, /^Я все порахувала,/).tap();
  await button(page, 'Вивчити').tap();
  await expect.poll(async () => (await saved(page)).skills).toEqual(['D06']);
  await button(page, 'Магазин').tap();
  await page.locator('.night-item-card', { hasText: 'Дошка' }).locator('summary').tap();
  await expect(spending).toContainText('Витрати за день: 100 ₴');
  await expect(spending).toContainText('Обладнання сьогодні не купували: ще 0 продажів.');
  await button(page, 'Купити: Дошка').tap();
  await expect(page.getByRole('button', { name: /^Куплено/ })).toBeVisible();
  await expect(spending).toContainText('Витрати за день: 350 ₴');
  await expect(spending).toContainText('Щоб окупити сьогоднішнє обладнання: ще 6 продажів.');
  await page.screenshot({ path: test.info().outputPath('spending.png') });
  await button(page, 'Запаси').tap();
  const back = (await button(page, 'Назад').boundingBox())!;
  for (const card of await page.locator('.night-stock-card summary').all()) await card.evaluate(el => (el.parentElement as HTMLDetailsElement).open = true);
  for (const plus of await button(page, /^Більше:/).all()) {
    const box = (await plus.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(back.x);
  }
  await button(page, 'Більше: Яйця').tap();
  await button(page, 'Більше: Масло').tap();
  await page.screenshot({ path: test.info().outputPath('night.png') });
  await button(page, 'Купити запаси').tap();
  await expect.poll(async () => (await saved(page)).cashMinor).toBe(59_600);
  await page.reload();
  await resume(page);
  await expect(page.getByText('Каса: 596 ₴')).toBeVisible();
  await expect(page.getByText('Яйця: 1', { exact: false })).toBeVisible();
  await button(page, 'Магазин').tap();
  await page.locator('.night-item-card', { hasText: 'Дошка' }).locator('summary').tap();
  await expect(page.getByRole('button', { name: /^Куплено/ })).toBeVisible();

  // Day 2.
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('service');
  await leaveShift(page);
  // The last write of the shift is over once the title offers it.
  await expect(button(page, 'Продовжити')).toBeVisible();
  const opened = await saved(page);
  threeGuests(opened);
  await seedSave(page, opened);
  await page.reload();
  await resume(page);
  const [first, second, third] = opened.arrivals;
  await skipTo(page, first!.tick);
  await takeOrder(page, 'Яєчня');
  await expect(ticket(page)).toHaveAttribute('aria-label', /^Яєчня/, { timeout: 10_000 });
  await serveAndCharge(page, 'fried-eggs');
  await expect(page.locator('.hud-info')).toContainText('666 ₴');

  // The eggs are gone, and there never was bread: the daughter says so on the board.
  await writeBoard(page, ['toast', 'fried-eggs']);
  await page.reload();
  await resume(page);
  expect(await saved(page)).toMatchObject({ prices: { tea: 3100 }, day: 2, phase: 'service', stopList: ['toast', 'fried-eggs'], items: ['chalkboard'] });

  // The next guest reads it and orders what is left.
  await skipTo(page, second!.tick);
  await takeOrder(page, 'Чай');
  await expect(ticket(page)).toHaveAttribute('aria-label', /^Чай/, { timeout: 10_000 });
  await expect(ticket(page)).toHaveAttribute('aria-label', /31 ₴/);
  await page.screenshot({ path: test.info().outputPath('board.png') });
  await serveAndCharge(page, 'tea');
  await expect(page.locator('.hud-info')).toContainText('697 ₴');

  // Now nothing is left, and whoever comes next is turned away by the board.
  await writeBoard(page, ['tea', 'toast', 'fried-eggs']);
  await skipTo(page, third!.tick);
  await expect(page.getByText('Гість прочитав дошку · доступних страв немає')).toBeVisible();
  await expect.poll(async () => (await saved(page)).tally).toEqual({ arrived: 3, paid: 2, lost: { informed: 1 }, served: { 'fried-eggs': 1, tea: 1 }, servedByStaff: {}, tipsMinor: 0, missing: {}, wasted: {}, helped: {} });
  const end = await saved(page);
  expect(end.orders).toEqual([]);
  expect(end.ledger.entries.map(({ kind }) => kind)).toEqual(['cogs', 'sale', 'cogs', 'sale']);
  expect(end.cashMinor).toBe(end.ledger.openingMinor + 7000 + 3100);
});

test('every row of the shop and the decorations has its item\'s own picture at 667×320', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => { localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: true })); Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }); });
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  state.phase = 'night';
  await seedSave(page, state);
  await page.reload();
  await resume(page);

  for (const [tab, decorations] of [['Магазин', false], ['Декор', true]] as const) {
    await button(page, tab).tap();
    const wares = items.filter(item => !!item.category === decorations);
    await expect(page.locator('.night-item-card .icon')).toHaveCount(wares.length);
    expect(await paintedIcons(page.locator('.night-panel'))).toEqual(wares.map(({ id }) => `item-${id}`));
    for (const [index, item] of wares.entries()) {
      const card = page.locator('.night-item-card').nth(index);
      await expect(card.locator('summary')).toContainText(item.name);
      await card.locator('summary').tap();
      await expect(card.locator('.item-details')).toContainText('Продаж:');
      await expect(card.getByRole('button', { name: `Купити: ${item.name}` })).toBeVisible();
      expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await card.locator('summary').tap();
    }
    await page.locator('.night-item-card').first().evaluate(element => element.scrollIntoView());
    await page.screenshot({ path: test.info().outputPath(`icons-${decorations ? 'decor' : 'shop'}.png`) });
  }
});

test('daytime bistro shows the same shop and decor cards without purchase actions', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => { localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: true })); Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }); });
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  state.items = ['plant'];
  state.skills = ['D03', 'D11'];
  state.reachedBuildMoney = true;
  await seedSave(page, state);
  await page.reload();
  await resume(page);
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  await button(page, 'Бістро').tap();
  for (const [tab, decorations] of [['Магазин', false], ['Декор', true]] as const) {
    await button(page, tab).tap();
    const cards = page.locator('.night-item-card');
    const wares = items.filter(item => !!item.category === decorations);
    await expect(cards).toHaveCount(wares.length);
    for (const item of wares) {
      const card = cards.filter({ has: page.getByText(item.name, { exact: true }) });
      await expect(card.locator('summary')).toContainText(item.name);
      await card.locator('summary').tap();
      await expect(card.locator('.item-details')).toContainText('Продаж:');
      await expect(card.getByRole('button')).toHaveCount(0);
      await card.locator('summary').tap();
    }
  }
  await button(page, 'Будівництво').tap();
  const hall = page.locator('details[aria-label="Більша зала"]');
  await hall.locator('summary').tap();
  await expect(hall).toContainText('Ціна:');
  await expect(hall.getByRole('button')).toHaveCount(0);
});

test('ten units of one product come 5% cheaper once D07 is learned', oneEngine, async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  state.phase = 'night';
  state.skills = ['D06'];
  state.growth['hero-2'].sp = 1;
  await seedSave(page, state);
  await page.reload();
  await resume(page);

  await button(page, 'Герої').tap();
  await button(page, /^Копійка до копійки,/).tap();
  await button(page, 'Вивчити').tap();
  await expect.poll(async () => (await saved(page)).skills).toEqual(['D06', 'D07']);

  await button(page, 'Запаси').tap();
  const row = (name: string) => page.locator('.item-card', { has: button(page, `Більше: ${name}`) });
  for (const name of ['Хліб', 'Яйця', 'Вода']) await page.locator('.item-card summary', { hasText: name }).tap();
  for (let n = 0; n < 9; n++) await button(page, 'Більше: Хліб').click();
  for (let n = 0; n < 9; n++) await button(page, 'Більше: Яйця').click();
  await expect(row('Яйця')).not.toContainText('замість');
  await expect(page.getByText('Кошик: 225 ₴ · Залишиться: 675 ₴')).toBeVisible();
  await button(page, 'Більше: Яйця').click();
  await expect(row('Яйця')).toContainText('17,1 ₴ / шт. замість 18 ₴');
  await expect(row('Хліб')).not.toContainText('замість');
  await expect(page.getByText('Кошик: 234 ₴ · Знижка: 9 ₴ · Залишиться: 666 ₴')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('bulk.png') });

  // A kopiyka amount in the till: ten waters at 0,95 ₴.
  for (let n = 0; n < 10; n++) await button(page, 'Більше: Вода').click();
  await expect(page.getByText('Кошик: 243,5 ₴ · Знижка: 9,5 ₴ · Залишиться: 656,5 ₴')).toBeVisible();
  await button(page, 'Купити запаси').tap();
  await expect.poll(async () => (await saved(page)).cashMinor).toBe(65_650);
  await page.reload();
  await resume(page);
  await expect(page.getByText('Каса: 656,5 ₴')).toBeVisible();
  expect((await saved(page)).batches.slice(-3).map(({ count, unitCostMinor }) => [count, unitCostMinor])).toEqual([[9, 700], [10, 1710], [10, 95]]);
});

test('keyboard price changes keep focus on the dish even at the price limits', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  Object.assign(state, { phase: 'night' });
  state.prices.tea = 4400;
  await seedSave(page, state);
  await page.reload();
  await resume(page);

  await button(page, 'Меню').tap();
  const summary = page.locator('.item-card summary', { hasText: 'Чай' });
  await summary.tap();
  const increase = button(page, 'Збільшити ціну: Чай');
  const decrease = button(page, 'Зменшити ціну: Чай');
  await increase.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await saved(page)).prices.tea).toBe(4500);
  await expect(increase).toBeDisabled();
  await expect(summary).toBeFocused();
  await decrease.focus();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await saved(page)).prices.tea).toBe(4400);
  await expect(summary).toBeFocused();
});

test('the electronic queue takes the order of a guest who sits down, with no table tap', oneEngine, async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  Object.assign(state, { phase: 'night', cashMinor: 150_000, skills: ['D03', 'D11'] });
  state.ledger.openingMinor = state.cashMinor;
  await seedSave(page, state);
  await page.reload();
  await resume(page);

  await button(page, 'Магазин').tap();
  const row = page.locator('.night-item-card', { hasText: 'Електронна черга' });
  await expect(row).toContainText(/1\s200 ₴/);
  await row.locator('summary').tap();
  await expect(row).toContainText('Потрібна навичка «Я не можу розірватися»');
  await button(page, 'Купити: Електронна черга').tap();
  await expect(row.getByRole('button', { name: 'Куплено' })).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath('queue-shop.png') });
  await expect.poll(async () => (await saved(page)).items).toEqual(['e-queue']);
  await expect.poll(async () => (await saved(page)).cashMinor).toBe(30_000);

  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('service');
  const [first] = (await saved(page)).arrivals;
  await skipTo(page, first!.tick + 60);
  await expect(ticket(page)).toHaveCount(1);
  await expect.poll(() => saved(page)).toMatchObject({ orders: [{ guestId: first!.id }], guests: [{ id: first!.id, phase: 'waiting-food', greeted: false }] });
  await page.screenshot({ path: test.info().outputPath('queue-ticket.png') });
});

test('a decoration sold back pays half, once, and the till keeps it after a reload', oneEngine, async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  Object.assign(state, { phase: 'night', items: ['plant', 'breakfast-book'], menu: ['pancakes'] });
  await seedSave(page, state);
  await page.reload();
  await resume(page);

  await button(page, 'Магазин').tap();
  await page.locator('.night-item-card', { hasText: 'Книга «Домашні сніданки»' }).locator('summary').tap();
  await expect(button(page, 'Продати за 150 ₴: Книга «Домашні сніданки»')).toBeDisabled();
  await expect(page.getByText('Спершу додай у меню страву не з цієї книги')).toBeVisible();
  await button(page, 'Декор').tap();
  await page.locator('.night-item-card', { hasText: 'Рослина' }).locator('summary').tap();
  await button(page, 'Продати за 40 ₴: Рослина').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Купити: Рослина')).toBeVisible();
  await expect(page.locator('.night-item-card', { hasText: 'Рослина' }).locator('summary')).toBeFocused();
  await expect(button(page, /^Продати .*Рослина$/)).toHaveCount(0);
  await expect(page.getByText('Продано обладнання сьогодні: +40 ₴')).toBeVisible();
  await expect(page.getByText('Каса: 940 ₴')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('sold.png') });
  await page.reload();
  await resume(page);
  await expect(page.getByText('Каса: 940 ₴')).toBeVisible();
  await button(page, 'Декор').tap();
  await page.locator('.night-item-card', { hasText: 'Рослина' }).locator('summary').tap();
  await expect(button(page, 'Купити: Рослина')).toBeVisible();
  expect(await saved(page)).toMatchObject({ cashMinor: 94_000, items: ['breakfast-book'], soldItems: ['plant'] });
});

/** A night of Day 1 with an empty pantry and too little money. */
function shortNight(seed: number) {
  const state = createGameState(seed);
  Object.assign(state, { phase: 'night', cashMinor: 10_000, batches: [] });
  state.ledger.openingMinor = state.cashMinor;
  return state;
}

/** A seed whose first guest of Day 2 asks for tea when only the emergency menu is in stock. */
function findTeaSeed(): number {
  for (let seed = 0; seed < 5000; seed++) {
    const state = shortNight(seed);
    const pause = createPauseController();
    for (const command of [{ type: 'TAKE_LOAN' }, { type: 'BUY_ITEM', itemId: 'record-player' }, { type: 'TAKE_SUPPLIES' },
      { type: 'START_NEXT_DAY' }, { type: 'OPEN_BISTRO' }] satisfies Command[]) dispatch(state, pause, command);
    while (state.phase === 'service' && state.guests[0]?.phase !== 'ordering') step(state, pause);
    const guest = state.guests[0];
    if (guest && chooseDish(structuredClone(state), guest)?.id === 'tea') return seed;
  }
  throw new Error('No seed has such a first guest');
}

test('after a loan is spent the emergency menu feeds the next day', oneEngine, async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, shortNight(findTeaSeed()));
  await page.reload();
  await resume(page);

  await button(page, 'Позичити 400 ₴').tap();
  await expect.poll(async () => (await saved(page)).cashMinor).toBe(50_000);
  const offer = page.getByRole('region', { name: 'Аварійне меню' });
  await expect(offer).toHaveCount(0);
  await button(page, 'Декор').tap();
  await page.locator('.night-item-card', { hasText: 'Вініловий програвач' }).locator('summary').tap();
  await button(page, 'Купити: Вініловий програвач').tap();
  await expect(offer).toContainText('запасів лише на 0 з 6 порцій');
  await page.screenshot({ path: test.info().outputPath('supplies-offer.png') });
  await button(page, 'Прийняти продукти').tap();
  await expect(offer).toHaveCount(0);
  await button(page, 'Запаси').tap();
  await expect(page.getByText('Хліб: 6 (з них аварійних: 6)', { exact: false })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('supplies-stock.png') });
  await button(page, 'Меню').tap();
  await page.locator('.item-card summary', { hasText: 'Чай' }).tap();
  await expect(button(page, 'Прибрати: Чай')).toBeDisabled();
  await page.reload();
  await resume(page);
  await expect(offer).toHaveCount(0);

  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('service');
  const [first] = (await saved(page)).arrivals;
  await skipTo(page, first!.tick + 60);
  await hero(page, 2);
  await tap(page, 'table-1');
  await expect(ticket(page)).toHaveAttribute('aria-label', /^Чай/, { timeout: 10_000 });
  await serveAndCharge(page, 'tea');
  await expect(page.locator('.hud-info')).toContainText('80 ₴');
  const end = await saved(page);
  // The tea was free, so there is money in and no cost of goods.
  expect(end.ledger.entries.map(({ kind }) => kind)).toEqual(['sale']);
  expect(end.batches.filter(batch => batch.ingredientId === 'tea')).toMatchObject([{ count: 5, emergency: true }]);
});
