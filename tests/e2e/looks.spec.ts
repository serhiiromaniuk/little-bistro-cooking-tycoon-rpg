// RL (b): a guest's look follows from the type and ID, so a reload changes nobody.
import type { Page } from '@playwright/test';
import { cameraSettled, expect, savedSlots, seedSave, test } from './fixtures';
import { guestTypes, type GuestTypeId } from '../../src/content/guests';
import { lookOf } from '../../src/content/looks';
import { strips } from '../../src/content/comics';
import { explanations, lessons, scenes } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { fullPatience, type Arrival } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import { openRooms } from '../../src/core/works';
import { awaitEggs } from '../unit/waiting';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const TYPES: readonly GuestTypeId[] = ['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer',
  'student', 'student', 'grandma', 'office', 'regular'];

const arrival = (state: GameState, number: number, type: GuestTypeId, tick: number): Arrival =>
  ({ id: `g${state.day}-${number}`, tick, type, budgetMinor: guestTypes.find(guest => guest.id === type)!.budgetMax, returnsDishes: true, patience: fullPatience(type, state.day) });

/** The larger hall with every table taken and the line full, and one more guest about to reach the door. */
function fullHall(): GameState {
  const pause = createPauseController();
  const state = createGameState(1);
  Object.assign(state, { day: 8, story: { learned: [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id), opened: [], hints: false } });
  state.works = { projectId: 'larger-hall', daysLeft: 0 };
  openRooms(state);
  state.batches = state.batches.map(batch => ({ ...batch, expiresDay: batch.expiresDay === null ? null : state.day + 2 }));
  expect(dispatch(state, pause, { type: 'OPEN_BISTRO' })).toMatchObject({ accepted: true });
  state.arrivals = TYPES.map((type, i) => arrival(state, i + 1, type, state.tick + 1 + i * 5));
  for (let i = 0; i < 500 && (state.arrivals.length || state.guests.some(guest => guest.path.length)); i++) step(state, pause);
  expect(state.guests.filter(guest => guest.tableId)).toHaveLength(6);
  expect(state.guests.filter(guest => guest.phase === 'queue')).toHaveLength(5);
  state.arrivals = [arrival(state, TYPES.length + 1, 'gourmet', state.tick + 30)];
  return state;
}

/** The pictures the room draws these guests with, without the pose a student is in. */
async function looks(page: Page, ids: readonly string[]) {
  const read = () => page.evaluate(ids => ids.map(id => window.__bistro?.spriteClip?.(id)?.replace(/-(walk|idle|sit)-.*$/, '') ?? null), ids);
  await expect.poll(read).not.toContain(null);
  return Object.fromEntries((await read()).map((look, i) => [ids[i], look]));
}

async function resume(page: Page) {
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

test('a full larger hall keeps every look through a reload, also after a guest left without a review', async ({ page }, info) => {
  const state = fullHall();
  expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  const ids = state.guests.map(guest => guest.id);
  const expected = Object.fromEntries(state.guests.map(guest => [guest.id, lookOf(guest.type, guest.id)]));
  const saved = async () => (await savedSlots(page)).primary!.state;

  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resume(page);
  const before = await looks(page, ids);
  expect(before).toEqual(expected);

  // The door is full, so the next guest turns back with nothing to judge.
  await page.evaluate(tick => window.__bistro!.advanceFrames!(tick - window.__bistro!.session!().tick), state.arrivals[0]!.tick);
  await expect.poll(() => page.evaluate(() => window.__bistro!.marks!().map(({ text }) => text))).toContain('✕ Черга повна');
  await page.getByRole('button', { name: 'Назад' }).tap();
  await expect(page.getByRole('button', { name: 'Продовжити', exact: true })).toBeVisible();
  await expect.poll(async () => (await saved()).arrivals).toEqual([]);
  const left = await saved();
  expect(left.reviews).toEqual([]);
  expect(left.guests.map(guest => guest.id)).toEqual(ids);

  await page.reload();
  await resume(page);
  expect(await looks(page, ids)).toEqual(before);
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await cameraSettled(page);
  await page.screenshot({ path: info.outputPath('full-hall.png') });
});

for (const [width, height] of [[667, 320], [844, 390], [926, 428], [915, 412]] as const) {
  test(`mixed guests in the seeded rooms at ${width}×${height}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    const state = fullHall();
    state.works = { projectId: 'terrace', daysLeft: 0 };
    openRooms(state);
    state.activeCharacterId = 'hero-2';
    for (const guest of state.guests.filter(guest => guest.tableId).slice(0, 3)) {
      guest.phase = 'waiting-food';
      state.orders.push({ id: guest.id, guestId: guest.id, dishId: 'fried-eggs', priceMinor: 7000 });
    }
    await seedSave(page, state);
    await page.reload();
    await resume(page);
    await looks(page, state.guests.map(guest => guest.id));
    const note = page.getByRole('button', { name: 'Зрозуміло' });
    if (await note.isVisible()) await note.tap();
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`large-hall-${width}.png`) });
    await page.getByRole('button', { name: /^Лев,/ }).tap();
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`kitchen-${width}.png`) });
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`overview-${width}.png`) });

    const start = awaitEggs(createGameState(1), 2);
    Object.assign(start, { phase: 'service', activeCharacterId: 'hero-2', story: state.story });
    start.guests[1]!.type = 'grandma';
    start.characters[1]!.cell = { x: 7, y: 4 };
    await page.getByRole('button', { name: 'Назад' }).tap();
    await seedSave(page, start);
    await page.reload();
    await resume(page);
    await looks(page, start.guests.map(guest => guest.id));
    if (await note.isVisible()) await note.tap();
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`starting-hall-${width}.png`) });
  });
}
