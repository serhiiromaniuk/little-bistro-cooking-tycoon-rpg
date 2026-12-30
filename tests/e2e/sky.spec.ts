// The light and weather outside (T61): the hour and the day's weather of a saved shift, drawn under the room.
import { createGameState } from '../../src/core/state';
import { weatherOf } from '../../src/core/district';
import { roomOf } from '../../src/core/room';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, resumeAfterGap, resumeWithLooks, seedSave, test, waitForLane } from './fixtures';
import type { Page } from '@playwright/test';

const sky = (page: Page) => page.evaluate(() => window.__bistro!.sky!()!);

/** A shift of day 8 with two guests, at this hour, on a run whose day brings this weather. */
async function at(page: Page, weather: string, hour: number) {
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
  await resumeWithLooks(page, state.guests.length);
  await waitForLane(page);
  await page.getByRole('button', { name: /^Огляд/ }).tap();
  await cameraSettled(page);
}

/** The mean brightness of the canvas in a box of CSS px, from a paused and so unmoving picture. */
const brightness = (page: Page, box: { left: number; top: number; right: number; bottom: number }) => page.evaluate(box => {
  const canvas = document.querySelector<HTMLCanvasElement>('.game-area canvas')!, rect = canvas.getBoundingClientRect(), scale = canvas.width / rect.width;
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

test('a rainy day rains outside, on a clock that a pause holds', async ({ page }, info) => {
  await at(page, 'rain', 13);
  const shown = await sky(page);
  expect(shown.tint).toBeLessThan(0xffffff);
  expect([shown.frost, shown.lit, shown.drops > 100]).toEqual([false, 0, true]);
  const rain = () => page.evaluate(() => window.__bistro!.street!().filter(({ id }) => /^(drop|ripple)-/.test(id)));
  const first = await rain();
  await expect.poll(async () => {
    await resumeAfterGap(page);
    return (await rain()).filter(({ pose }, i) => pose !== first[i]!.pose).length;
  }).toBeGreaterThan(20);
  expect((await rain()).filter(({ under }) => under.length).map(({ id, under }) => `${id} under ${under}`)).toEqual([]);
  await page.screenshot({ path: info.outputPath('rain.png') });
  await page.locator('.pause-button').tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  const held = await rain();
  await page.waitForTimeout(500);
  expect((await rain()).map(({ pose }) => pose)).toEqual(held.map(({ pose }) => pose));
});

test('a frosty day has pale edges and no rain', async ({ page }, info) => {
  await at(page, 'frost', 13);
  expect(await sky(page)).toEqual({ tint: 0xffffff, frost: true, lit: 0, drops: 0 });
  await page.screenshot({ path: info.outputPath('frost.png') });
});
