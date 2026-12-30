// «Тераса» (GDD §10): bought at night, seats a guest on a dry day and stands closed in rain.
import type { Page } from '@playwright/test';
import { leaveShift, cameraSettled, expect, resumeWithLooks, savedSlots, seedSave, targetPoint, test } from './fixtures';
import { guestTypes } from '../../src/content/guests';
import { explanations, lessons } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { weatherOf } from '../../src/core/district';
import { fullPatience } from '../../src/core/guests';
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

async function resume(page: Page, guests = 0) {
  if (guests) await resumeWithLooks(page, guests);
  else {
    await page.getByRole('button', { name: 'Продовжити' }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  }
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
}

/** Leaves to the title, so that nothing writes over the save put there, and continues from it. */
async function continueFrom(page: Page, state: GameState) {
  await leaveShift(page);
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  await seedSave(page, state);
  await page.reload();
  await resume(page, state.guests.length);
}

/** These tables are whole on the screen with no control over any part of their tap area. */
async function expectClear(page: Page, ids: string[]) {
  await cameraSettled(page);
  const covered = () => page.evaluate((ids) => {
    const controls = [...document.querySelectorAll('button, .hud-info, .ticket, .ticket-more, .hint-card, .notice, .fullscreen-note, .story-lines, .switch-prompt')]
      .map(element => ({ name: element.textContent!.slice(0, 40), box: element.getBoundingClientRect() })).filter(({ box }) => box.width && box.height);
    return ids.flatMap(id => {
      const table = window.__bistro!.targetRect!(id)!;
      const off = table.left < 0 || table.top < 0 || table.right > innerWidth || table.bottom > innerHeight ? [`${id} off screen`] : [];
      return [...off, ...controls.filter(({ box }) => box.left < table.right && box.right > table.left && box.top < table.bottom && box.bottom > table.top)
        .map(({ name }) => `${id} under «${name}»`)];
    });
  }, ids);
  await expect.poll(covered).toEqual([]);
}

/** Opens to three students who come at once: two sit inside, the third outside if it is open. */
function crowd(state: GameState): void {
  state.batches = createGameState(1).batches.map(batch => ({ ...batch, expiresDay: batch.expiresDay === null ? null : state.day + 2 }));
  run(state, { type: 'OPEN_BISTRO' });
  const budgetMinor = guestTypes.find(type => type.id === 'student')!.budgetMax;
  state.arrivals = [1, 2, 3].map(i => ({ id: `g${state.day}-${i}`, tick: state.tick + i * 5, type: 'student' as const, budgetMinor, returnsDishes: true, patience: fullPatience('student', state.day) }));
}

const terrace = (page: Page) => page.evaluate(() => [window.__bistro?.terrace?.(), window.__bistro?.terraceSign?.()]);

test('the terrace is built, seats a guest on a dry day and is closed in rain', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  // Bought on the night of Day 8, it opens on the first dry day after its three days of work.
  let seed = 1;
  while (weatherOf(seed, 12).id !== 'clear') seed++;
  let rainy = 13;
  while (weatherOf(seed, rainy).id !== 'rain') rainy++;
  const learned = [...lessons.map(({ id }) => id), ...explanations.map(({ id }) => id), 'intro', 'first-evening', 'first-week'] as const;
  const night = createGameState(seed);
  Object.assign(night, { day: 8, phase: 'night', cashMinor: 1_000_000, ledger: { openingMinor: 1_000_000, entries: [] }, story: { learned: [...learned], opened: [], hints: false } });
  await seedSave(page, night);
  await page.reload();
  await resume(page);

  await page.getByRole('button', { name: 'Будівництво' }).tap();
  const card = page.locator('details[aria-label="Тераса"]');
  await card.locator('summary').tap();
  for (const text of ['Два столики надворі', 'Ціна: 1 500 ₴', 'Роботи: 3 дні', 'до 25% більше у суху погоду; у дощ і мороз тут зачинено']) await expect(card).toContainText(text);
  await card.getByRole('button', { name: 'Почати: Тераса' }).tap();
  await expect(card).toContainText('зроблено 0 з 3');
  await expect.poll(async () => (await saved(page)).works?.projectId).toBe('terrace');

  // The days of work pass in the core.
  let state = await saved(page);
  for (let day = 0; day < 3; day++) {
    run(state, { type: 'START_NEXT_DAY' });
    until(state, () => state.phase === 'evening');
    run(state, { type: 'GO_TO_NIGHT' });
  }
  run(state, { type: 'START_NEXT_DAY' });
  expect(state).toMatchObject({ day: 12, built: ['terrace'] });
  await continueFrom(page, state);
  await expect.poll(() => terrace(page)).toEqual(['terrace', null]);
  await expect(page.locator('[data-scene="terrace-open"]')).toBeVisible();
  await page.getByRole('button', { name: /^Міра/ }).tap();
  await expectClear(page, ['table-1', 'table-2', 'table-7', 'table-8']);

  crowd(state);
  const outside = () => state.guests.find(guest => guest.tableId === 'table-7');
  until(state, () => outside()?.phase === 'ordering');
  wantDish(state, outside()!, 'tea');
  await continueFrom(page, state);
  await page.getByRole('button', { name: /^Міра/ }).tap();
  await expectClear(page, ['table-1', 'table-2', 'table-7', 'table-8']);
  const point = await targetPoint(page, 'table-7');
  await page.touchscreen.tap(point.x, point.y);
  await expect.poll(async () => (await saved(page)).guests.find(guest => guest.tableId === 'table-7')?.phase).toBe('waiting-food');
  await expect(page.locator('.tickets')).toContainText('Стіл 7');
  await page.screenshot({ path: testInfo.outputPath('open.png') });

  // The night before a day of rain the paper says so.
  const before = createGameState(seed);
  Object.assign(before, { day: rainy - 1, phase: 'night', built: ['terrace'], tableWares: state.tableWares, story: night.story });
  before.tableWares = { 'table-1': null, 'table-2': null, 'table-7': null, 'table-8': null };
  await continueFrom(page, before);
  const bulletin = page.getByRole('region', { name: 'Районний вісник' });
  await bulletin.locator('summary').tap();
  await expect(bulletin.getByText('Тераса завтра зачинена: дощ.')).toBeVisible();
  await page.getByRole('button', { name: 'Будівництво' }).tap();
  await expect(card).toContainText('Тераса завтра зачинена: дощ.');
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  await expect(page.getByRole('region', { name: 'Районний вісник' })).toContainText('Тераса сьогодні зачинена: дощ.');
  await expect.poll(() => terrace(page)).toEqual(['terrace-closed', 'Тераса зачинена']);
  await expect.poll(async () => (await saved(page)).day).toBe(rainy);
  await cameraSettled(page);
  await page.screenshot({ path: testInfo.outputPath('rain-morning.png') });

  state = await saved(page);
  crowd(state);
  until(state, () => state.guests.length === 3 && state.guests.every(guest => !guest.path.length));
  expect(state.guests.map(guest => guest.tableId)).toEqual(['table-1', 'table-2', null]);
  await continueFrom(page, state);
  await expect.poll(() => terrace(page)).toEqual(['terrace-closed', 'Тераса зачинена']);
  await page.getByRole('button', { name: /^Міра/ }).tap();
  await expectClear(page, ['table-1', 'table-2', 'table-7', 'table-8']);
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await expectClear(page, ['table-1', 'table-2', 'table-7', 'table-8']);
  // Leave the screenshot until after the camera has settled: a slow capture can pause the game.
  await page.screenshot({ path: testInfo.outputPath('rain.png') });
});
