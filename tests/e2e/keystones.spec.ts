// The joint choice in play (GDD §8, Q17): a place for regulars through its next shift and Mira's book,
// then the choice is given back for the future kitchen and its dearer upkeep.
import type { Page } from '@playwright/test';
import { strips } from '../../src/content/comics';
import { heroRoles } from '../../src/content/heroes';
import { explanations, lessons, scenes } from '../../src/content/story';
import { fullPatience } from '../../src/core/guests';
import { TICKS_PER_GAME_HOUR } from '../../src/core/shift';
import { createGameState, type GameState } from '../../src/core/state';
import { plated, takeWares } from '../unit/waiting';
import { expect, savedSlots, seedSave, targetPoint, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page): Promise<GameState> => (await savedSlots(page)).primary!.state;
const familiar = [{ type: 'oksana', name: 'Пані Оксана' }, { type: 'taras', name: 'Пан Тарас' }] as const;

/** The browser is refused fullscreen, so each way in from the title leaves its note over the screen. */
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

const guestOf = async (page: Page, type: string) => (await saved(page)).guests.find(guest => guest.type === type);
/** Turns the view to the hall; a reload goes back to Lev. */
const toHall = (page: Page) => page.getByRole('button', { name: new RegExp(`^${heroRoles['hero-2'].name},`) }).tap();
const clock = (ticks: number) => {
  const minutes = Math.floor(9 * 60 + ticks * 60 / TICKS_PER_GAME_HOUR);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

async function openDay(page: Page) {
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('service');
}

/** Runs the rest of the shift out with nobody left to come, up to the evening report. */
async function closeDay(page: Page) {
  await edit(page, state => Object.assign(state, { tick: state.phaseStartTick + state.shiftHours * TICKS_PER_GAME_HOUR - 10, arrivals: [], guests: [], orders: [] }));
  await until(page, async () => (await saved(page)).phase).toBe('evening');
}

const reportRow = (page: Page, label: string) => page.locator('.report-grid dl > div').filter({ hasText: label });
const upkeepRow = (page: Page) => reportRow(page, 'Утримання').locator('dd');
const tipsRow = (page: Page) => reportRow(page, 'Чайові').locator('dd');

test('a place for regulars brings its guests, then gives way to the future kitchen', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(1);
  // Of the opening stock only tea and water still keep by then.
  Object.assign(state, { day: 8, phase: 'night', wroteOff: true, menu: ['tea'], skills: ['F01', 'F03', 'F04', 'F05', 'F14', 'F07', 'F09', 'F10', 'D01', 'D02', 'D06', 'D08', 'D09', 'D10'] });
  for (const id of ['hero-1', 'hero-2'] as const) state.growth[id] = { level: 20, xp: 0, sp: 5, today: 0 };
  state.story = { learned: [...strips, ...scenes, ...lessons, ...explanations].map(({ id }) => id), opened: [], hints: false };
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);

  await button(page, 'Герої').tap();
  await page.getByRole('button', { name: /^Місце для своїх,/ }).tap();
  const details = page.locator('.skill-details');
  await expect(details).toContainText('Оксана й Тарас');
  await expect(details).toContainText('10 ₴ чайових');
  await expect(details).toContainText('на 5% менше');
  await details.getByRole('button', { name: 'Вивчити', exact: true }).tap();
  await expect(details.getByRole('alert')).toContainText('1 очко Лева і 1 очко Міри');
  await expect(details.getByRole('alert')).toContainText('«Свої» залишають по 10 ₴ чайових');
  await page.screenshot({ path: test.info().outputPath('keystone.png') });
  await details.getByRole('button', { name: 'Так, вивчити' }).tap();
  await expect.poll(async () => (await saved(page)).skills).toContain('J05');
  for (const name of ['Сімейні традиції', 'Кухня майбутнього']) {
    await page.getByRole('button', { name: new RegExp(`^${name},`) }).tap();
    await expect(details).toContainText('Спершу віддай «Місце для своїх»');
    await expect(details.getByRole('button', { name: 'Замкнено', exact: true })).toBeDisabled();
  }

  await button(page, 'Зміна').tap();
  const radar = page.getByRole('region', { name: 'Районний радар' });
  for (const { name } of familiar) await expect(radar).toContainText(`Ще зазирне ${name}, близько`);
  const foreseen = await radar.textContent();

  // The day plans its own visitors. The others are sent away, so that these two have the hall.
  await openDay(page);
  await edit(page, state => {
    state.arrivals = state.arrivals.filter(arrival => familiar.some(({ type }) => type === arrival.type));
    state.guests = [];
    state.orders = [];
  });
  const planned = await saved(page);
  expect(planned.arrivals.map(arrival => arrival.type).sort()).toEqual(['oksana', 'taras']);
  for (const arrival of planned.arrivals) {
    const { name } = familiar.find(({ type }) => type === arrival.type)!;
    expect(foreseen).toContain(`Ще зазирне ${name}, близько ${clock(arrival.tick - planned.phaseStartTick)}.`);
  }

  for (const { type, tick } of planned.arrivals) {
    // The wait for the visit is skipped; the visit itself is the planned one.
    await edit(page, state => { state.tick = Math.max(state.tick, tick - 5); });
    await toHall(page);
    await until(page, async () => (await guestOf(page, type))?.phase).toBe('ordering');
    await tapTarget(page, (await guestOf(page, type))!.tableId!);
    await until(page, async () => (await guestOf(page, type))?.phase).toBe('waiting-food');
  }

  await reloadAndContinue(page);
  const seated = (await saved(page)).guests;
  expect(seated.map(guest => guest.type).sort()).toEqual(['oksana', 'taras']);
  for (const guest of seated) {
    expect(guest.tableId).not.toBeNull();
    await expect.poll(() => page.evaluate(id => window.__bistro!.spriteFrame?.(id) ?? null, guest.id)).toBe(guest.type);
  }
  await toHall(page);
  await targetPoint(page, seated[0]!.tableId!);
  await page.screenshot({ path: test.info().outputPath('familiar-guests.png') });

  for (const { type } of familiar) {
    await edit(page, state => {
      // The test clock runs in jumps, longer on a busy machine: whoever still waits is given their patience back.
      for (const guest of state.guests) guest.patience = fullPatience(guest.type, state.day);
      const order = state.orders.find(order => order.guestId === state.guests.find(guest => guest.type === type)!.id)!;
      state.characters[1]!.carrying = { ...plated(100, order.dishId), platedTick: state.tick };
      takeWares(state);
    });
    await toHall(page);
    await tapTarget(page, (await guestOf(page, type))!.tableId!);
    await until(page, async () => (await guestOf(page, type))?.phase).toBe('paying');
    await tapTarget(page, 'cash-desk');
    await until(page, async () => await guestOf(page, type) ?? 'gone').toBe('gone');
  }
  await closeDay(page);
  await expect(upkeepRow(page)).toHaveText('100 ₴');
  // 10 ₴ from each of the two.
  await expect(tipsRow(page)).toHaveText('20 ₴');
  await button(page, 'До ночі').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('night');

  await reloadAndContinue(page);
  await button(page, 'Книга').tap();
  for (const { name } of familiar) {
    const card = page.getByRole('region', { name });
    await expect(card).toContainText('Обслужено: 1');
    await card.getByText('Замовлення та вподобання').tap();
    await expect(card).toContainText('Замовлень: 1');
    await expect(card).toContainText('День 9: Чай');
  }

  await button(page, 'Герої').tap();
  await page.getByRole('button', { name: /^Місце для своїх,/ }).tap();
  await details.getByRole('button', { name: 'Віддати', exact: true }).tap();
  await details.getByRole('button', { name: 'Так, віддати' }).tap();
  await expect.poll(async () => (await saved(page)).skills).not.toContain('J05');
  await button(page, 'Зміна').tap();
  await expect(page.getByText('Утримання 100 ₴ за день.')).toBeVisible();
  for (const { name } of familiar) await expect(radar).not.toContainText(name);

  await button(page, 'Герої').tap();
  await page.getByRole('button', { name: /^Кухня майбутнього,/ }).tap();
  await expect(details).toContainText('60 с від замовлення');
  const sp = (await saved(page)).growth;
  await details.getByRole('button', { name: 'Вивчити', exact: true }).tap();
  await expect(details.getByRole('alert')).toContainText('1 очко Лева і 1 очко Міри');
  await expect(details.getByRole('alert')).toContainText('Швидка подача приносить 5 ₴ чайових.');
  await expect(details.getByRole('alert')).toContainText('Утримання подорожчає на 95 ₴ за день.');
  await details.getByRole('button', { name: 'Так, вивчити' }).tap();
  await expect.poll(async () => (await saved(page)).skills).toContain('J04');
  for (const id of ['hero-1', 'hero-2'] as const) expect((await saved(page)).growth[id].sp).toBe(sp[id].sp - 1);
  await button(page, 'Зміна').tap();
  await expect(page.getByText('Утримання 195 ₴ за день, з них «Кухня майбутнього» — 95 ₴.')).toBeVisible();

  await openDay(page);
  await edit(page, state => { state.arrivals = state.arrivals.slice(0, 1); state.guests = []; state.orders = []; });
  const arrival = (await saved(page)).arrivals[0]!;
  await edit(page, state => { state.tick = Math.max(state.tick, arrival.tick - 5); });
  await toHall(page);
  await until(page, async () => (await saved(page)).guests[0]?.phase).toBe('ordering');
  await tapTarget(page, (await saved(page)).guests[0]!.tableId!);
  await until(page, async () => (await saved(page)).guests[0]?.phase).toBe('waiting-food');
  await edit(page, state => {
    const guest = state.guests[0]!;
    guest.patience = fullPatience(guest.type, state.day);
    guest.sinceTick = state.tick;
    // Wash the cups used by the previous two guests before preparing this dish.
    state.wares.cup.clean += state.wares.cup.dirty;
    state.wares.cup.dirty = 0;
    state.characters[1]!.carrying = { ...plated(100, state.orders[0]!.dishId), platedTick: state.tick };
    takeWares(state);
  });
  expect((await saved(page)).characters[1]!.carrying).not.toBeNull();
  await toHall(page);
  await tapTarget(page, (await saved(page)).guests[0]!.tableId!);
  await until(page, async () => (await saved(page)).guests[0]?.phase).toBe('paying');
  await tapTarget(page, 'cash-desk');
  await until(page, async () => (await saved(page)).guests.length).toBe(0);
  await closeDay(page);
  await expect(upkeepRow(page)).toHaveText('195 ₴');
  await expect(tipsRow(page)).toHaveText('5 ₴');
  await tipsRow(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('future-report.png') });
  const { ledger, day } = await saved(page);
  expect(ledger.entries.filter(entry => entry.kind === 'upkeep' && entry.entityId === String(day)).map(entry => entry.amountMinor)).toEqual([19_500]);
});
