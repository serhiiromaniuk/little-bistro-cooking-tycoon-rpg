// The lane behind the room (T61) is scenery that comes after the first draw: nothing waits for it.
import { createGameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';
import { expect, seedSave, test, waitForLane } from './fixtures';
import type { Page } from '@playwright/test';

const lanes = '**/lane-*.webp';
const lane = (page: Page) => page.evaluate(() => window.__bistro?.lane?.());
const tick = (page: Page) => page.evaluate(() => window.__bistro!.session!().tick);
const draws = (page: Page) => page.evaluate(() => window.__bistro?.loopCounts?.().draws ?? 0);
const resume = (page: Page) => page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();

/** The share of the canvas still in the plain ground colour, `GROUND` of src/scene/art.ts. */
const bare = (page: Page) => page.evaluate(() => {
  const canvas = document.querySelector<HTMLCanvasElement>('.game-area canvas')!;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  let ground = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] === 0xa0 && data[i + 1] === 0xa4 && data[i + 2] === 0x88) ground++;
  return ground / (data.length / 4);
});

/** A shift with a guest waiting, restored and still paused. */
async function restore(page: Page) {
  await page.goto('/?renderer=canvas');
  await seedSave(page, awaitEggs(createGameState(0)));
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await expect.poll(() => draws(page)).toBeGreaterThan(0);
}

/** Holds the lane's file back until the returned function is called. */
async function holdLane(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(lanes, async route => {
    await gate;
    await route.continue();
  });
  return release;
}

test('the shift plays over plain ground until a slow lane arrives', async ({ page }, info) => {
  const release = await holdLane(page);
  await restore(page);
  await resume(page);
  const from = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(from + 5);
  expect(await lane(page)).toBe(false);
  expect(await bare(page)).toBeGreaterThan(0.1);
  await page.screenshot({ path: info.outputPath('without-lane.png') });
  release();
  await waitForLane(page);
  await expect.poll(() => bare(page)).toBeLessThan(0.02);
  await page.screenshot({ path: info.outputPath('with-lane.png') });
});

test('a paused restore draws a late lane without moving the world', async ({ page }) => {
  const release = await holdLane(page);
  await restore(page);
  const from = await tick(page), drawn = await draws(page);
  expect(await bare(page)).toBeGreaterThan(0.1);
  release();
  await waitForLane(page);
  expect(await bare(page)).toBeLessThan(0.02);
  expect([await tick(page), await draws(page)]).toEqual([from, drawn]);
});

test('a failed lane leaves the shift playable and is tried again', async ({ page }) => {
  let attempts = 0;
  await page.route(lanes, route => ++attempts === 1 ? route.fulfill({ status: 200, contentType: 'image/webp', body: 'broken' }) : route.continue());
  await restore(page);
  await resume(page);
  await expect.poll(() => attempts).toBe(1);
  const from = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(from + 5);
  expect(await lane(page)).toBe(false);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await waitForLane(page, 10_000);
  expect(attempts).toBe(2);
});
