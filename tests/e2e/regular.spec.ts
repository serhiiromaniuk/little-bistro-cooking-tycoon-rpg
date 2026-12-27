// The regular across two days: Mira recognises him, offers the usual, and a reload forgets nothing.
import type { Page } from '@playwright/test';
import { findDish } from '../../src/content/dishes';
import { strips } from '../../src/content/comics';
import { lessons, scenes } from '../../src/content/story';
import { heroRoles } from '../../src/content/heroes';
import { createGameState, type GameState } from '../../src/core/state';
import { plated, takeWares } from '../unit/waiting';
import { expect, savedSlots, seedSave, targetPoint, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page): Promise<GameState> => (await savedSlots(page)).primary!.state;
const regularOf = async (page: Page) => (await saved(page)).guests.find(guest => guest.type === 'regular');

async function reloadAndContinue(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('note').getByRole('button', { name: 'Зрозуміло' }).tap();
}

/** Changes the stored game and continues from it. */
async function edit(page: Page, change: (state: GameState) => void) {
  await page.reload();
  const state = await saved(page);
  change(state);
  await seedSave(page, state);
  await reloadAndContinue(page);
}

async function tapTarget(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

const until = (page: Page, done: () => Promise<unknown>) => expect.poll(async () => {
  await page.evaluate(() => window.__bistro!.advanceFrames!(100));
  return done();
}, { timeout: 30_000 });

/** Opens the morning and leaves the regular as the next to come, with whoever is named beside him. */
async function openForRegular(page: Page, company: readonly 'freelancer'[] = []) {
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('service');
  await edit(page, state => {
    const regular = state.arrivals.find(arrival => arrival.type === 'regular')!;
    state.arrivals = [{ ...regular, tick: state.tick + 5 }, ...company.map((type, i) => ({ id: `g${state.day}-${90 + i}`, tick: state.tick + 6 + i,
      type, budgetMinor: 8000, returnsDishes: false, patience: 2600 }))];
    state.guests = [];
    state.orders = [];
  });
  await page.getByRole('button', { name: new RegExp(`^${heroRoles['hero-2'].name},`) }).tap();
  await until(page, async () => (await regularOf(page))?.phase).toBe('ordering');
}

/** Mira serves what was ordered, takes the money, and the day runs out. */
async function serveAndClose(page: Page) {
  await edit(page, state => {
    const order = state.orders.find(order => order.guestId === state.guests.find(guest => guest.type === 'regular')!.id)!;
    state.characters[1]!.carrying = { ...plated(100, order.dishId), platedTick: state.tick };
    takeWares(state);
  });
  await tapTarget(page, (await regularOf(page))!.tableId!);
  await until(page, async () => (await regularOf(page))?.phase).toBe('paying');
  await tapTarget(page, 'cash-desk');
  await until(page, async () => await regularOf(page) ?? 'gone').toBe('gone');
  await edit(page, state => Object.assign(state, { tick: state.phaseStartTick + state.shiftHours * 1200 - 10, arrivals: [], guests: [], orders: [] }));
  await until(page, async () => (await saved(page)).phase).toBe('evening');
  await button(page, 'До ночі').tap();
}

test('a regular is remembered from one day to the next and through a reload', async ({ page }) => {
  test.setTimeout(150_000);
  // The browser refuses fullscreen here, as an iPhone does.
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(4);
  // Only tea and water from the opening stock still keep on Day 8. A substitution would lower his review.
  Object.assign(state, { day: 7, phase: 'night', skills: ['D01'], menu: ['tea'] });
  state.story = { learned: [...strips, ...scenes, ...lessons].map(({ id }) => id), opened: [], hints: false };
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);

  await openForRegular(page);
  await tapTarget(page, (await regularOf(page))!.tableId!);
  await expect.poll(async () => (await saved(page)).orders.length).toBe(1);
  const usual = (await saved(page)).orders[0]!.dishId;
  expect(usual).toBe('tea');
  expect((await regularOf(page))!.substituted).toBe(false);
  await serveAndClose(page);
  await button(page, 'Книга').tap();
  const card = page.getByRole('region', { name: 'Сусід Марко' });
  await expect(card).toContainText(`Як завжди: ${findDish(usual)!.name}`);
  await expect(card).toContainText('Лояльність: 4 з 5');
  await expect(card).toContainText('Зазирне: день 9');
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('regular-book.png') });

  await openForRegular(page, ['freelancer']);
  await until(page, async () => (await saved(page)).guests.find(guest => guest.type === 'freelancer')?.phase).toBe('ordering');
  await page.screenshot({ path: test.info().outputPath('regular-and-freelancer.png') });
  await tapTarget(page, (await regularOf(page))!.tableId!);
  await expect(page.getByText(`Міра впізнала Марка: «як завжди» · ${findDish(usual)!.name}`)).toBeVisible();
  await expect.poll(async () => (await saved(page)).orders.map(order => order.dishId)).toEqual([usual]);
  await reloadAndContinue(page);
  expect((await saved(page)).regular).toEqual({ loyalty: 4, favorite: usual, lastDay: 9 });
  await serveAndClose(page);
  await button(page, 'Книга').tap();
  await expect(card).toContainText('Лояльність: 5 з 5');
  await expect(card).toContainText(`Як завжди: ${findDish(usual)!.name}`);
});
