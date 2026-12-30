import type { Page } from '@playwright/test';
import { leaveShift, cameraSettled, expect, savedSlots, seedSave, targetPoint, test } from './fixtures';
import { explanations, lessons } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import { wantDish } from '../unit/waiting';

const pause = createPauseController();
const run = (state: GameState, command: Command) => expect(dispatch(state, pause, command)).toMatchObject({ accepted: true });
const until = (state: GameState, done: () => boolean) => {
  for (let i = 0; i < 20_000 && !done(); i++) step(state, pause);
  expect(done()).toBe(true);
};
const saved = async (page: Page) => (await savedSlots(page)).primary!.state;

async function resume(page: Page) {
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
}

/** Leaves to the title, so that nothing writes over the save put there, and continues from it. */
async function continueFrom(page: Page, state: GameState) {
  await leaveShift(page);
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  await seedSave(page, state);
  await page.reload();
  await resume(page);
}

/** Every table of the larger hall is whole on the screen with no control over any part of its tap area. */
async function expectTablesClear(page: Page) {
  await cameraSettled(page);
  const covered = () => page.evaluate(() => {
    const controls = [...document.querySelectorAll('button, .hud-info, .ticket, .ticket-more, .hint-card, .notice, .fullscreen-note, .story-lines, .switch-prompt')]
      .map(element => ({ name: element.textContent!.slice(0, 40), box: element.getBoundingClientRect() })).filter(({ box }) => box.width && box.height);
    return [1, 2, 3, 4, 5, 6].flatMap(number => {
      const table = window.__bistro!.targetRect!(`table-${number}`)!;
      const off = table.left < 0 || table.top < 0 || table.right > innerWidth || table.bottom > innerHeight ? [`table-${number} off screen`] : [];
      return [...off, ...controls.filter(({ box }) => box.left < table.right && box.right > table.left && box.top < table.bottom && box.bottom > table.top)
        .map(({ name }) => `table-${number} under «${name}»`)];
    });
  });
  await expect.poll(covered).toEqual([]);
}

async function tapTarget(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

test('the works are bought at night, finish after five days and a new table serves a guest', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: true })));
  await page.goto('/?renderer=canvas');
  const night = createGameState(1);
  // Everything else has been read, so that only the card about building is left to show.
  const learned = [...lessons.map(({ id }) => id), ...explanations.map(({ id }) => id).filter(id => id !== 'works'), 'intro', 'first-evening', 'first-week'] as const;
  Object.assign(night, { day: 8, phase: 'night', skills: ['D03', 'D11'], cashMinor: 1_000_000, ledger: { openingMinor: 1_000_000, entries: [] }, story: { learned: [...learned], opened: [], hints: true } });
  await seedSave(page, night);
  await page.reload();
  await resume(page);

  await page.getByRole('button', { name: 'Будівництво' }).tap();
  await expect(page.getByRole('region', { name: 'Підказка' })).toContainText('Бістро можна розширити');
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  const hall = page.locator('details[aria-label="Більша зала"]');
  await hall.locator('summary').tap();
  // All eight sections stay within reach on the narrowest phone.
  const tabs = page.locator('.night-tabs button');
  await expect(tabs).toHaveCount(8);
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 });
  for (const text of ['Ціна: 3 500 ₴', 'Роботи: 5 днів', 'коротші на 25%: 6 год — лише до 13:30', 'утримання 180 ₴ за день замість 100 ₴']) await expect(hall).toContainText(text);
  await page.screenshot({ path: testInfo.outputPath('before.png') });
  await hall.getByRole('button', { name: 'Почати: Більша зала' }).tap();
  await expect(hall).toContainText('зроблено 0 з 5, лишилося 5 днів');
  await page.getByRole('button', { name: 'Зміна', exact: true }).tap();
  await expect(page.getByText('коли відкриється «Більша зала» — 180 ₴')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Зміна 6 год' })).toContainText('до 13:30');
  await page.getByRole('button', { name: 'Персонал' }).tap();
  await expect(page.getByText('коли відкриється «Більша зала» — 180 ₴')).toBeVisible();

  // Four working days pass in the core; the browser closes the fifth.
  await expect.poll(async () => (await saved(page)).works?.daysLeft).toBe(5);
  let state = await saved(page);
  for (let day = 0; day < 4; day++) {
    run(state, { type: 'START_NEXT_DAY' });
    until(state, () => state.phase === 'evening');
    run(state, { type: 'GO_TO_NIGHT' });
  }
  run(state, { type: 'START_NEXT_DAY' });
  const ahead = structuredClone(state);
  until(ahead, () => ahead.phase === 'evening');
  until(state, () => state.tick === ahead.phaseStartTick - 10);
  await continueFrom(page, state);
  await page.getByRole('button', { name: 'До ночі' }).or(page.getByRole('button', { name: 'Запаси' })).first().tap();
  await page.getByRole('button', { name: 'Будівництво' }).tap();
  await hall.locator('summary').tap();
  await expect(hall).toContainText('нові кімнати відкриються зранку');
  const rooms = () => page.evaluate(() => window.__bistro!.rooms!());
  expect(await rooms()).toEqual(['room']);
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  await expect(page.getByRole('button', { name: 'Відкрити' })).toBeVisible();
  await expect.poll(async () => (await saved(page)).built).toEqual(['larger-hall']);
  // The larger picture is downloaded only now, and the smaller one is dropped.
  await expect.poll(rooms).toEqual(['room-large']);
  await expect(page.locator('[data-scene="larger-hall"]')).toBeVisible();

  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await expectTablesClear(page);
  for (const id of ['table-3', 'table-4', 'table-5', 'table-6']) expect(await targetPoint(page, id)).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('focus.png') });
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await expectTablesClear(page);
  await page.screenshot({ path: testInfo.outputPath('overview.png') });
  for (const id of ['table-3', 'table-4', 'table-5', 'table-6']) {
    await tapTarget(page, id);
    await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(id);
  }

  // Guests fill the tables in order; the third one sits at the first new table.
  state = await saved(page);
  state.reputation = 8000;
  state.batches = createGameState(1).batches.map(batch => ({ ...batch, expiresDay: batch.expiresDay === null ? null : state.day + 2 }));
  run(state, { type: 'OPEN_BISTRO' });
  const newGuest = () => state.guests.find(guest => guest.tableId === 'table-3');
  until(state, () => newGuest()?.phase === 'ordering');
  wantDish(state, newGuest()!, 'tea');
  await continueFrom(page, state);
  await page.getByRole('button', { name: /^Міра/ }).tap();
  await expectTablesClear(page);
  await tapTarget(page, 'table-3');
  await expect.poll(async () => (await saved(page)).guests.find(guest => guest.tableId === 'table-3')?.phase).toBe('waiting-food');

  // The tea is made in the core; Mira carries it from the pass in the browser.
  state = await saved(page);
  const hero = () => state.characters[0]!;
  const arrived = () => !hero().walk && !hero().task;
  run(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'tea-corner' });
  until(state, arrived);
  run(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' });
  until(state, () => !!state.stations.stove);
  until(state, () => state.tick - state.stations.stove!.startTick >= 80);
  run(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' });
  until(state, () => !!hero().carrying);
  run(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble', targetId: 'counter' });
  until(state, arrived);
  run(state, { type: 'WALK', characterId: 'hero-1', targetId: 'pass' });
  until(state, () => state.pass.length === 1);
  await continueFrom(page, state);
  await page.getByRole('button', { name: /^Міра/ }).tap();
  await expectTablesClear(page);
  await tapTarget(page, 'pass');
  await expect.poll(() => page.evaluate(() => window.__bistro!.heroes!()[1]!.carrying?.dishId)).toBe('tea');
  await tapTarget(page, 'table-3');
  await expect.poll(async () => (await saved(page)).guests.find(guest => guest.tableId === 'table-3')?.phase).toBe('eating');
  await page.screenshot({ path: testInfo.outputPath('served.png') });
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await expectTablesClear(page);
});
