// The family laboratory and book in play (Q30): a failed and a good trial, a named dish that survives a
// reload, is cooked, served and paid for by real taps, and Міра's copy of the book.
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, heroes, savedSlots, seedSave, targetPoint, test } from './fixtures';
import { strips } from '../../src/content/comics';
import { heroRoles } from '../../src/content/heroes';
import { startLayout } from '../../src/content/layout';
import { createGameState, type GameState } from '../../src/core/state';

const DISH = 'toast-cheese-mozzarella';
const NAME = 'Тепла мрія';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const hero = (page: Page, n: 1 | 2) => page.getByRole('button', { name: new RegExp(`^${heroRoles[`hero-${n}`].name},`) });
const saved = async (page: Page) => (await savedSlots(page)).primary!.state;
const advance = (page: Page, frames: number) => page.evaluate(n => window.__bistro!.advanceFrames!(n), frames);
const tapTarget = async (page: Page, id: string) => {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
};

async function resume(page: Page) {
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}
async function load(page: Page, state: GameState) {
  await seedSave(page, state);
  await page.reload();
  await resume(page);
}
/** Lets a timed task run by itself and waits until the food in Лев's hands has had that many steps. */
async function finishStep(page: Page, steps: number) {
  const letWork = button(page, 'Хай робить сам');
  await expect(letWork).toBeVisible();
  await letWork.tap();
  await expect.poll(async () => { await advance(page, 60); return (await heroes(page))[0]!.carrying?.stepsDone; }, { timeout: 20_000 }).toBe(steps);
}

test('a trial becomes a named dish that is cooked, sold and written out', async ({ page }) => {
  test.setTimeout(150_000);
  const night = createGameState(1);
  night.phase = 'night';
  night.story = { learned: strips.map(({ id }) => id), hints: false };
  night.skills = ['F05', 'F06', 'D01', 'D02', 'J01'];
  night.batches = [
    { id: 'bread', ingredientId: 'bread', count: 4, unitCostMinor: 700, expiresDay: 3 },
    { id: 'mozzarella', ingredientId: 'mozzarella', count: 3, unitCostMinor: 2000, expiresDay: 8 },
    { id: 'tomato', ingredientId: 'tomato', count: 2, unitCostMinor: 1200, expiresDay: 5 },
    { id: 'cheese', ingredientId: 'cheese', count: 2, unitCostMinor: 1100, expiresDay: 8 },
  ];
  await page.goto('/?renderer=canvas');
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await load(page, night);

  await button(page, 'Лабораторія').tap();
  const lab = page.getByRole('region', { name: 'Сімейна лабораторія' });
  await lab.getByLabel('Заміна').selectOption('toast-bread-tomato');
  await button(page, 'Лев пробує').tap();
  await expect(lab).toContainText('Остання проба: не вдалася');
  await expect(lab.getByLabel('Назва від Міри')).toHaveCount(0);
  await lab.getByLabel('Заміна').selectOption(DISH);
  // Sooner than this a second tap on the button reads as a double tap, which spends nothing twice.
  await page.waitForTimeout(600);
  await button(page, 'Лев пробує').tap();
  await expect(lab).toContainText('Остання проба: вдалася');
  await lab.getByLabel('Назва від Міри').fill(NAME);
  await button(page, 'Записати').tap();
  await expect(lab).toContainText(`Міра записала: ${NAME}`);
  await expect.poll(async () => (await saved(page)).lab.book).toEqual([{ variantId: DISH, name: NAME }]);
  expect((await saved(page)).reputation).toBe(night.reputation);

  await page.reload();
  await resume(page);
  await button(page, 'Меню').tap();
  await button(page, `Додати: ${NAME}`).tap();
  await expect.poll(async () => (await saved(page)).menu).toContain(DISH);
  await page.screenshot({ path: test.info().outputPath('family-menu.png') });

  // The next day has one guest, already waiting for the named dish; the rest is real taps.
  const day = await saved(page);
  Object.assign(day, { day: 2, phase: 'service', phaseStartTick: day.tick, arrivals: [], ledger: { openingMinor: day.cashMinor, entries: [] } });
  day.guests = [{ id: 'g2-1', tick: 0, type: 'student', budgetMinor: 8000, returnsDishes: false, substituted: false, greeted: false, warned: false, patience: 2700,
    phase: 'waiting-food', sinceTick: day.tick, quality: null, ware: null, tableId: 'table-1', cell: { ...startLayout.guestCells.seats['table-1']! }, path: [], stepTicks: 0 }];
  day.orders = [{ id: 'g2-1', guestId: 'g2-1', dishId: DISH, priceMinor: day.prices[DISH]! }];
  // A save is seeded from the title screen.
  await button(page, 'Назад').tap();
  await load(page, day);
  const ticket = page.locator('.ticket');
  await expect(ticket).toContainText(NAME);

  await tapTarget(page, 'counter');
  await finishStep(page, 1);
  await tapTarget(page, 'stove');
  await expect.poll(async () => { await advance(page, 30); return ticket.getAttribute('aria-label'); }, { timeout: 30_000 }).toMatch(/Готова/);
  await tapTarget(page, 'stove');
  await expect.poll(async () => { await advance(page, 10); return (await heroes(page))[0]!.carrying?.stepsDone; }).toBe(2);
  await tapTarget(page, 'counter');
  await finishStep(page, 3);
  await expect(hero(page, 1)).toContainText(NAME);
  await tapTarget(page, 'pass');
  await expect.poll(async () => { await advance(page, 20); return (await heroes(page))[0]!.carrying; }).toBeNull();
  await page.screenshot({ path: test.info().outputPath('family-pass.png') });
  await hero(page, 2).tap();
  await tapTarget(page, 'pass');
  await expect.poll(async () => { await advance(page, 20); return (await heroes(page))[1]!.carrying?.dishId; }).toBe(DISH);
  await tapTarget(page, 'table-1');
  await expect.poll(async () => { await advance(page, 20); return (await heroes(page))[1]!.carrying; }).toBeNull();
  await expect.poll(async () => { await advance(page, 100); return (await saved(page)).guests[0]?.phase; }, { timeout: 30_000 }).toBe('paying');
  await tapTarget(page, 'cash-desk');
  await expect.poll(async () => { await advance(page, 20); return (await saved(page)).tally.paid; }).toBe(1);
  const sold = await saved(page);
  expect(sold.tally.served).toEqual({ [DISH]: 1 });
  expect(sold.mastery).toEqual({ [DISH]: 1 });
  expect(sold.ledger.entries).toContainEqual(expect.objectContaining({ kind: 'cogs', amountMinor: 2700 }));
  expect(sold.ledger.entries).toContainEqual(expect.objectContaining({ kind: 'sale', amountMinor: 7500 }));

  await expect.poll(async () => { await advance(page, 8000); return (await saved(page)).phase; }, { timeout: 60_000 }).toBe('evening');
  await expect(page.getByText(`${NAME} · 1`)).toBeVisible();
  await button(page, 'До ночі').tap();
  await button(page, 'Лабораторія').tap();
  const download = page.waitForEvent('download');
  await button(page, 'Міра: зберегти книгу у файл').tap();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Сімейна книга.txt');
  const text = await readFile((await file.path())!, 'utf8');
  expect(text).toContain(`1. ${NAME}`);
  expect(text).toContain('Продукти: хліб, моцарела');
  expect(text).toContain('Майстерність: знайомство, подач: 1');
  await page.screenshot({ path: test.info().outputPath('family-lab.png') });
});
