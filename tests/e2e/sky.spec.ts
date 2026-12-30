// The light and weather outside (T61): the hour and the day's weather of a saved shift, drawn under the room.
import { createGameState } from '../../src/core/state';
import { weatherOf } from '../../src/core/district';
import { roomOf } from '../../src/core/room';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, canvasHeight, expect, resumeAfterGap, resumeWithLooks, screens, seedSave, setScreen, shownRoom, test, waitForLane } from './fixtures';
import type { Page } from '@playwright/test';

const sky = (page: Page) => page.evaluate(() => window.__bistro!.sky!()!);

/**
 * A shift of day 8 with two guests, at this hour, on a run whose day brings this weather. With `held` it stays as
 * restored, behind the pause, in whatever view it opens.
 */
async function at(page: Page, weather: string, hour: number, held = false) {
  let seed = 1;
  while (weatherOf(seed, 8).id !== weather) seed++;
  const fresh = createGameState(seed);
  fresh.day = 8;
  // 20 ticks a game minute; service opens at 9:00.
  fresh.tick = 30_000;
  const state = awaitEggs(fresh, 2);
  state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
  state.items.push('chalkboard');
  // Shoes, a break and pace let Lev work ten hours, to 19:00.
  state.skills.push('F11', 'F12', 'F13');
  state.breaks = 3;
  state.shiftHours = 10;
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick - (hour - 9) * 1200, story: { learned: ['larger-hall'], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  if (held) {
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await waitForLane(page);
    return;
  }
  await resumeWithLooks(page, state.guests.length);
  await waitForLane(page);
  await page.getByRole('button', { name: /^Огляд/ }).tap();
  await cameraSettled(page);
}

/** The mean brightness of the picture in a box of CSS px, from a paused and so unmoving picture. */
const brightness = async (page: Page, box: { left: number; top: number; right: number; bottom: number }) => (await shownRoom(page)).evaluate((canvas, box) => {
  const rect = document.querySelector('.game-area canvas')!.getBoundingClientRect(), scale = canvas.width / rect.width;
  const { data } = canvas.getContext('2d')!.getImageData((box.left - rect.left) * scale, (box.top - rect.top) * scale, (box.right - box.left) * scale, (box.bottom - box.top) * scale);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i]! + data[i + 1]! + data[i + 2]!;
  return sum / (data.length / 4) / 3;
}, box);

/** A corner of the lawn beside the room, and the bistro's name over the lane, which nothing outside may colour. */
const spots = async (page: Page) => ({
  lawn: { left: 2, top: 215, right: 42, bottom: 255 },
  sign: await page.evaluate(() => window.__bistro!.signs!().name),
});

test('the hour tints the lane and lights it from 17:00, and signs keep their colours', async ({ page }, info) => {
  await at(page, 'clear', 13);
  expect(await sky(page)).toEqual({ tint: 0xffffff, frost: false, lit: 0, drops: 0 });
  const noon = await spots(page), lawn = await brightness(page, noon.lawn), sign = await brightness(page, noon.sign);
  // The menu is on the hall wall, not out over the neighbouring roof.
  const board = (await page.evaluate(() => window.__bistro!.signs!().board))!;
  expect(board.right).toBeLessThan(844 * 0.9);
  expect(board.left).toBeGreaterThan(844 * 0.6);
  await page.screenshot({ path: info.outputPath('noon.png') });

  await at(page, 'clear', 9);
  expect((await sky(page)).tint).toBeLessThan(0xffffff);
  expect((await sky(page)).lit).toBe(0);
  await page.screenshot({ path: info.outputPath('morning.png') });

  await at(page, 'clear', 18);
  await expect(page.getByText(/День 8 · 18:/)).toBeVisible();
  expect((await sky(page)).lit).toBe(9);
  const evening = await spots(page);
  expect(evening.sign).toEqual(noon.sign);
  expect(await brightness(page, evening.lawn)).toBeLessThan(lawn * 0.85);
  expect(Math.abs(await brightness(page, evening.sign) - sign)).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath('evening.png') });
});

const rain = async (page: Page) => (await page.evaluate(() => window.__bistro!.street!())).filter(({ id }) => /^(drop|ripple)-/.test(id));
const under = async (page: Page) => (await rain(page)).filter(part => part.under.length).map(part => `${part.id} under ${part.under}`);

for (const screen of screens) {
  test(`a rainy day rains outside, on a clock that a pause holds, at ${screen.width}×${screen.height} in ${screen.sharpness}`, async ({ page }, info) => {
    await setScreen(page, screen);
    await at(page, 'rain', 13);
    expect(await canvasHeight(page)).toBe(screen.sharpness === 'high' ? 900 : 720);
    const shown = await sky(page);
    expect(shown.tint).toBeLessThan(0xffffff);
    expect([shown.frost, shown.lit, shown.drops > 100]).toEqual([false, 0, true]);
    /** Waits until most of the rain has left these poses. */
    const moves = (from: Awaited<ReturnType<typeof rain>>) => expect.poll(async () => {
      await resumeAfterGap(page);
      return (await rain(page)).filter(({ pose }, i) => pose !== from[i]!.pose).length;
    }).toBeGreaterThan(20);
    await moves(await rain(page));
    expect(await under(page)).toEqual([]);
    await page.screenshot({ path: info.outputPath('rain.png') });
    await page.locator('.pause-button').tap();
    const dialog = page.getByRole('dialog', { name: 'Пауза' });
    await expect(dialog).toBeVisible();
    const held = await rain(page);
    await page.waitForTimeout(500);
    expect((await rain(page)).map(({ pose }) => pose)).toEqual(held.map(({ pose }) => pose));
    await dialog.getByRole('button', { name: 'Продовжити' }).tap();
    await moves(held);
    // Another view shows other ground, and the rain is there too.
    await page.getByRole('button', { name: /^Міра,/ }).tap();
    await cameraSettled(page);
    await moves(await rain(page));
    // The number in view changes as drops cross the edge and pass behind the room.
    await expect.poll(async () => (await rain(page)).filter(({ inView }) => inView).length).toBeGreaterThan(10);
    expect(await under(page)).toEqual([]);
  });
}

test('a rainy day restored behind the pause hangs no drop over a place or a mark', async ({ page }) => {
  await at(page, 'rain', 13, true);
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  expect((await rain(page)).filter(({ inView }) => inView).length).toBeGreaterThan(10);
  expect(await under(page)).toEqual([]);
});

test('with reduced motion a rainy day keeps its grey light and still rings, and hangs no drop in the air', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await at(page, 'rain', 13);
  expect((await sky(page)).tint).toBeLessThan(0xffffff);
  const seen = async (kind: string) => (await rain(page)).filter(({ id, inView }) => inView && id.startsWith(kind)).length;
  await expect.poll(() => seen('ripple')).toBeGreaterThan(3);
  expect(await seen('drop')).toBe(0);
  expect(await under(page)).toEqual([]);
  await page.screenshot({ path: info.outputPath('rain-still.png') });
});

test('a frosty day has pale edges and no rain', async ({ page }, info) => {
  await at(page, 'frost', 13);
  expect(await sky(page)).toEqual({ tint: 0xffffff, frost: true, lit: 0, drops: 0 });
  await page.screenshot({ path: info.outputPath('frost.png') });
});

for (const weather of ['sunny', 'heat'] as const) {
  test(`${weather} keeps the lane dry from morning to lit windows`, async ({ page }, info) => {
    await at(page, weather, 9);
    expect(await sky(page)).toEqual({ tint: expect.any(Number), frost: false, lit: 0, drops: 0 });
    await page.screenshot({ path: info.outputPath(`${weather}-morning.png`) });
    await at(page, weather, 18);
    expect(await sky(page)).toEqual({ tint: expect.any(Number), frost: false, lit: 9, drops: 0 });
    await page.screenshot({ path: info.outputPath(`${weather}-evening.png`) });
  });
}
