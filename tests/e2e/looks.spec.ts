// RL (b): a guest's look follows from the type and ID, so a reload changes nobody.
import type { Page } from '@playwright/test';
import { leaveShift, cameraSettled, expect, resumeWithLooks, playMorning, savedSlots, seedSave, test, waitForLane } from './fixtures';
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
import { hireWorker } from '../../src/core/staff';
import { awaitEggs } from '../unit/waiting';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const TYPES: readonly GuestTypeId[] = ['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer',
  'student', 'student', 'grandma', 'office', 'regular'];

const seenStory = () => ({ learned: [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id), opened: [], hints: false });

const arrival = (state: GameState, number: number, type: GuestTypeId, tick: number): Arrival =>
  ({ id: `g${state.day}-${number}`, tick, type, budgetMinor: guestTypes.find(guest => guest.id === type)!.budgetMax, returnsDishes: true, patience: fullPatience(type, state.day) });

/** The larger hall with every table taken and the line full, and one more guest about to reach the door. */
function fullHall(types: readonly GuestTypeId[] = TYPES): GameState {
  const pause = createPauseController();
  const state = createGameState(1);
  Object.assign(state, { day: 8, story: seenStory() });
  state.works = { projectId: 'larger-hall', daysLeft: 0 };
  openRooms(state);
  state.batches = state.batches.map(batch => ({ ...batch, expiresDay: batch.expiresDay === null ? null : state.day + 2 }));
  expect(dispatch(state, pause, { type: 'OPEN_BISTRO' })).toMatchObject({ accepted: true });
  state.arrivals = types.map((type, i) => arrival(state, i + 1, type, state.tick + 1 + i * 5));
  for (let i = 0; i < 500 && (state.arrivals.length || state.guests.some(guest => guest.path.length)); i++) step(state, pause);
  expect(state.guests.filter(guest => guest.tableId)).toHaveLength(6);
  expect(state.guests.filter(guest => guest.phase === 'queue')).toHaveLength(5);
  state.arrivals = [arrival(state, TYPES.length + 1, 'gourmet', state.tick + 30)];
  return state;
}

/** The pictures the room draws these guests with, without the pose they are in. */
async function looks(page: Page, ids: readonly string[]) {
  const read = () => page.evaluate(ids => ids.map(id => window.__bistro?.spriteClip?.(id)?.replace(/^(standing-[^-]+)-sit-front$/, '$1-front').replace(/-(walk|idle|sit|eat|pleased)-.*$/, '') ?? null), ids);
  await expect.poll(read).not.toContain(null);
  return Object.fromEntries((await read()).map((look, i) => [ids[i], look]));
}

/** A picture at each size. What is drawn comes from the save, not from the size, so one loaded room serves them all. */
async function pictures(page: Page, sizes: readonly (readonly [number, number])[], shoot: (width: number) => Promise<unknown>) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    // The room is framed anew on a frame after the change.
    await page.waitForTimeout(300);
    await cameraSettled(page);
    await shoot(width);
  }
}
const PHONES = [[844, 390], [667, 320]] as const;

test('new seated guests in the larger hall at both phone sizes', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  for (const kind of ['office', 'freelancer'] as const) {
    await page.goto('/?renderer=canvas');
    const state = fullHall([kind, kind, kind, kind, 'regular', 'oksana', ...TYPES.slice(6)]);
    state.activeCharacterId = 'hero-2';
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
    await seedSave(page, state);
    await page.reload();
    await resumeWithLooks(page, 6);
    for (const guest of state.guests.filter(guest => guest.tableId)) {
      const look = lookOf(guest.type, guest.id);
      await expect.poll(() => page.evaluate(id => window.__bistro?.spriteClip?.(id), guest.id)).toMatch(new RegExp(`^${look}-sit-front-0[12]$`));
    }
    await pictures(page, PHONES, async width => {
      await page.screenshot({ path: info.outputPath(`${kind}-${width}.png`) });
      const grey = await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
      await page.screenshot({ path: info.outputPath(`${kind}-${width}-grey.png`) });
      await grey.evaluate(element => element.parentNode?.removeChild(element));
    });
  }
});

test('a first visit asks only for the starting room, heroes, objects and standing figures', async ({ page }) => {
  const sheets: string[] = [];
  page.on('request', request => {
    const name = new URL(request.url()).pathname.match(/\/([^/]+)-[\w-]{8}\.webp$/)?.[1];
    if (name) sheets.push(name);
  });
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await cameraSettled(page);
  await waitForLane(page);
  const sceneSheets = sheets.filter(name => !['title', 'hud', 'portraits', 'icons', 'intro-1'].includes(name));
  // The first draw starts the lane, which then asks for its moving parts.
  expect(sceneSheets.slice(-2)).toEqual(['lane', 'street']);
  expect(sceneSheets.sort()).toEqual(['lev', 'mira', 'stations', 'food', 'ware', 'decor', 'signals', 'standing', 'room', 'room-mask', 'lane', 'street'].sort());
});

async function restoreGuest(page: Page, patience = 2700) {
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { phase: 'service', activeCharacterId: 'hero-2', story: seenStory() });
  state.guests[0]!.patience = patience;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
  return () => page.evaluate(() => window.__bistro!.spriteClip!('g1-1'));
}

test('a shift prepares its worker and planned looks while the restored room stands still', async ({ page }) => {
  const state = createGameState(1);
  Object.assign(state, { phase: 'night', skills: ['D03', 'D11'], view: 'overview', story: seenStory() });
  hireWorker(state, 'helper-1');
  state.phase = 'morning';
  expect(dispatch(state, createPauseController(), { type: 'OPEN_BISTRO' })).toMatchObject({ accepted: true });
  const planned = [...new Set(state.arrivals.map(({ type, id }) => lookOf(type, id)))].slice(0, 6);
  const requests: string[] = [];
  page.on('request', request => {
    const person = new URL(request.url()).pathname.match(/\/(helper|student-[1-4]|grandma-[1-4])-[\w-]{8}\.webp$/)?.[1];
    if (person) requests.push(person);
  });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
  const worker = () => page.evaluate(() => window.__bistro!.spriteClip!('helper-1'));
  expect(await worker()).toBe('standing-helper-front');
  await expect.poll(() => requests).toEqual(['helper', ...planned]);
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(worker).toMatch(/^helper(-idle-front-02)?$/);
});

test('a failed look leaves a playable room and is retried', async ({ page }) => {
  let attempts = 0;
  await page.route('**/student-1-*.webp', route => {
    attempts++;
    return attempts === 1 ? route.fulfill({ status: 200, contentType: 'image/webp', body: 'broken' }) : route.continue();
  });
  const clip = await restoreGuest(page);
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(2);
  expect(await clip()).toBe('standing-student-sit-front');
  expect(attempts).toBe(1);
  await expect.poll(clip, { timeout: 10_000 }).toMatch(/^student-1-sit-front-0[12]$/);
  expect(attempts).toBe(2);
});

for (const leaves of [false, true]) {
  test(leaves ? 'a late picture cannot bring a departed guest back' : 'a paused restore draws before the look arrives and uses it on resume', async ({ page }, info) => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/student-1-*.webp', async route => {
      await gate;
      await route.continue();
    });
    const requested = page.waitForRequest('**/student-1-*.webp');
    const clip = await restoreGuest(page, leaves ? 1 : 2700);
    await requested;
    expect(await clip()).toBe('standing-student-sit-front');
    await waitForLane(page);
    const textures = () => page.evaluate(() => window.__bistro!.perf!().textures);
    const before = await textures();
    if (!leaves) {
      await page.screenshot({ path: info.outputPath('paused-standing.png') });
      release();
      await expect.poll(textures).toBe(before + 1);
      expect(await page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBe(1);
    }
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    if (leaves) {
      // The hall clip disappears first. The guest still needs their sheet on the way down the lane.
      const position = () => page.evaluate(() => window.__bistro!.spritePosition!('g1-1'));
      await expect.poll(position, { timeout: 10_000 }).toBeNull();
      const loaded = page.waitForResponse('**/student-1-*.webp');
      release();
      await loaded;
      const tick = await page.evaluate(() => window.__bistro!.session!().tick);
      await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(tick + 2);
      expect(await textures()).toBe(before);
      expect(await position()).toBeNull();
      expect(await clip()).toBeNull();
    } else {
      await expect.poll(clip).toMatch(/^student-1-sit-front-0[12]$/);
    }
  });
}

test('a full larger hall keeps its six looks and standing figures through a reload, also after a guest left without a review', async ({ page }, info) => {
  const state = fullHall();
  expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  const ids = state.guests.map(guest => guest.id);
  const chosen = state.guests.map(guest => lookOf(guest.type, guest.id));
  const first = new Set(chosen.slice(0, 6));
  expect(first.size).toBe(6);
  const expected = Object.fromEntries(ids.map((id, i) => [id, first.has(chosen[i]!) ? chosen[i] : `standing-${state.guests[i]!.type}-front`]));
  const saved = async () => (await savedSlots(page)).primary!.state;

  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, 6);
  await expect.poll(() => looks(page, ids)).toEqual(expected);

  // The door is full, so the next guest turns back with nothing to judge.
  await page.evaluate(tick => window.__bistro!.advanceFrames!(tick - window.__bistro!.session!().tick), state.arrivals[0]!.tick);
  await expect.poll(() => page.evaluate(() => window.__bistro!.marks!().map(({ text }) => text))).toContain('✕ Черга повна');
  await leaveShift(page);
  await expect(page.getByRole('button', { name: 'Продовжити', exact: true })).toBeVisible();
  await expect.poll(async () => (await saved()).arrivals).toEqual([]);
  const left = await saved();
  expect(left.reviews).toEqual([]);
  expect(left.guests.map(guest => guest.id)).toEqual(ids);

  await page.reload();
  await resumeWithLooks(page, 6);
  await expect.poll(() => looks(page, ids)).toEqual(expected);
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await cameraSettled(page);
  await page.screenshot({ path: info.outputPath('full-hall.png') });
});

const SIZES = [[667, 320], [844, 390], [926, 428], [915, 412]] as const;

test('mixed guests in the seeded rooms, pictured at the four sizes', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 844, height: 390 });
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
  await resumeWithLooks(page, 6);
  const chosen = state.guests.map(guest => lookOf(guest.type, guest.id));
  const first = new Set(chosen.slice(0, 6));
  const expected = Object.fromEntries(state.guests.map((guest, i) => [guest.id, first.has(chosen[i]!) ? chosen[i] : `standing-${guest.type}-front`]));
  await expect.poll(() => looks(page, state.guests.map(guest => guest.id))).toEqual(expected);
  for (const guest of state.guests.filter(guest => guest.tableId)) {
    await expect.poll(() => page.evaluate(id => window.__bistro!.spriteClip!(id), guest.id))
      .toMatch(/-(sit|eat|pleased)-front/);
  }
  const note = page.getByRole('button', { name: 'Зрозуміло' });
  if (await note.isVisible()) await note.tap();
  await pictures(page, SIZES, width => page.screenshot({ path: info.outputPath(`large-hall-${width}.png`) }));
  await page.getByRole('button', { name: /^Лев,/ }).tap();
  await pictures(page, SIZES, width => page.screenshot({ path: info.outputPath(`kitchen-${width}.png`) }));
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await pictures(page, SIZES, width => page.screenshot({ path: info.outputPath(`overview-${width}.png`) }));

  const start = awaitEggs(createGameState(1), 2);
  Object.assign(start, { phase: 'service', activeCharacterId: 'hero-2', story: state.story });
  start.guests[1]!.type = 'grandma';
  start.characters[1]!.cell = { x: 7, y: 4 };
  await leaveShift(page);
  await seedSave(page, start);
  await page.reload();
  await resumeWithLooks(page, 2);
  await expect.poll(() => looks(page, start.guests.map(guest => guest.id))).toEqual(
    Object.fromEntries(start.guests.map(guest => [guest.id, lookOf(guest.type, guest.id)])));
  if (await note.isVisible()) await note.tap();
  await pictures(page, SIZES, width => page.screenshot({ path: info.outputPath(`starting-hall-${width}.png`) }));
});
