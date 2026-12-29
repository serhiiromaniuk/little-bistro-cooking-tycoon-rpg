import { wholeRoom } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';
import { advanceUntil, cameraSettled, expect, seedSave, targetPoint, test } from './fixtures';
import type { Page } from '@playwright/test';

const names = [...new Set(wholeRoom.entries.map(({ name }) => name))];
/** The names of places in the room now; the number of a table is not one. */
const shown = (page: Page) => page.evaluate(names => window.__bistro!.words!().filter(word => names.includes(word)), names);
const placeName = (page: Page) => page.evaluate(() => window.__bistro!.placeName!());

async function open(page: Page) {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, story: { learned: [], opened: [], hints: false } });
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  await cameraSettled(page);
}

/** The name on every drawn frame from the tap until some time after it has gone, with the game's tick. */
async function watch(page: Page, id: string) {
  const point = await targetPoint(page, id);
  const seen = page.evaluate(() => new Promise<{ tick: number; text: string | null; alpha: number }[]>(resolve => {
    const frames: { tick: number; text: string | null; alpha: number }[] = [];
    let gone = 0;
    const look = () => {
      const name = window.__bistro!.placeName!();
      frames.push({ tick: window.__bistro!.session!().tick, text: name?.text ?? null, alpha: name?.alpha ?? 0 });
      if (!name && frames.some(({ text }) => text)) gone += 1;
      if (gone > 30) resolve(frames);
      else requestAnimationFrame(look);
    };
    look();
  }));
  await page.touchscreen.tap(point.x, point.y);
  return seen;
}

test('the name of a place comes with the hero, fades out and does not come again while they stand there', async ({ page }) => {
  await open(page);
  expect(await shown(page)).toEqual([]);
  const frames = await watch(page, 'cash-desk');
  const named = frames.filter(({ text }) => text);
  expect(new Set(named.map(({ text }) => text))).toEqual(new Set(['Каса']));
  // It comes once: no frame without it lies between two with it.
  const first = frames.findIndex(({ text }) => text), last = frames.length - 1 - [...frames].reverse().findIndex(({ text }) => text);
  expect(last - first + 1).toBe(named.length);
  const ticks = named.at(-1)!.tick - named[0]!.tick;
  expect(ticks).toBeGreaterThanOrEqual(15);
  expect(ticks).toBeLessThanOrEqual(20);
  expect(named[0]!.alpha).toBe(1);
  expect(named.at(-1)!.alpha).toBeLessThan(1);

  // Another tap on the place she stands at brings no name back.
  const again = await targetPoint(page, 'cash-desk');
  await page.touchscreen.tap(again.x, again.y);
  await page.waitForTimeout(500);
  expect(await placeName(page)).toBeNull();

  // Walking away ends it.
  const pass = await targetPoint(page, 'pass');
  await page.touchscreen.tap(pass.x, pass.y);
  await advanceUntil(page, async () => (await placeName(page))?.text).toBe('Видача');
  await page.touchscreen.tap(again.x, again.y);
  await expect.poll(() => placeName(page)).toBeNull();
});

test('with reduced motion the name goes without a fade', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const named = (await watch(page, 'cash-desk')).filter(({ text }) => text);
  expect(named.length).toBeGreaterThan(5);
  expect(new Set(named.map(({ alpha }) => alpha))).toEqual(new Set([1]));
});

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  test(`every place is named whole and clear of the HUD and of faces at ${width}×${height}, in the overview too`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const visit = async (id: string, name: string, picture = false) => {
      const point = await targetPoint(page, id);
      await page.touchscreen.tap(point.x, point.y);
      // All read in one frame: the name is there for two seconds only. The answer to the same tap may come
      // up over it a frame later, and then the name makes room.
      await page.waitForFunction(({ id, name, names }) => {
        const at = window.__bistro!.placeName!();
        if (at?.id !== id || window.__bistro!.words!().filter(word => names.includes(word)).join() !== name) return false;
        const { left, top, right, bottom } = at.box;
        const hud = Array.from(document.querySelectorAll('.hud-top button, .hud-bottom button, .hud-actions button, .side-column > *, .toasts > [role="status"]'), element => element.getBoundingClientRect());
        const faces = Object.entries(window.__bistro!.roomSignals!().clear).filter(([key]) => key.startsWith('face-')).map(([, box]) => box);
        return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight && ![...hud, ...faces].some(box => left < box.right - 1 && box.left < right - 1 && top < box.bottom - 1 && box.top < bottom - 1);
      }, { id, name, names }, { timeout: 10_000 });
      if (picture) await page.screenshot({ path: test.info().outputPath(`${id}.png`) });
    };
    await visit('table-1', 'Стіл 1', true);
    await visit('cash-desk', 'Каса');
    await visit('rack', 'Брудне');
    await visit('pass', 'Видача', true);
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await visit('table-2', 'Стіл 2', true);
    // The products of the eggs come from the fridge.
    await page.getByRole('button', { name: /^Лев,/ }).tap();
    await visit('fridge', 'Продукти', true);
  });
}
