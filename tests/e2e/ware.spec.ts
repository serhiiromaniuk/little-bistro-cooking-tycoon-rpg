// The stacks on the counter and at the sink follow the counts through a shift (T46), on the small phone and in grey.
import type { Page } from '@playwright/test';
import { advanceUntil, cameraSettled, expect, heroes, seedSave, signals, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitEggs, pan, raw, takeWares } from '../unit/waiting';

const ware = (page: Page) => page.evaluate(() => window.__bistro!.ware!());
const count = async (page: Page, key: string) => (await ware(page)).counts[key];
async function tap(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}
/** Every number stands by a stack of that many, and a zero by none. */
async function stacksFollow(page: Page, counts: Record<string, number>) {
  await expect.poll(async () => (await ware(page)).counts).toMatchObject(counts);
  const seen = await ware(page);
  const stacks = Object.fromEntries(Object.entries(seen.counts).filter(([, n]) => n).map(([key, n]) => [key, `${key}s-${n}`]));
  expect(Object.fromEntries(Object.entries(seen.shown).filter(([key]) => key in seen.counts))).toEqual(stacks);
}
async function shot(page: Page, name: string) {
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

test('plates and cups are taken, come back dirty and are washed', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1), 2);
  const [returns, leaves] = state.guests;
  Object.assign(returns!, { phase: 'eating', ware: 'plate', quality: 100 });
  Object.assign(leaves!, { phase: 'eating', ware: 'cup', quality: 100, returnsDishes: false });
  Object.assign(state.orders[1]!, { dishId: 'tea', priceMinor: 3000 });
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, story: { learned: [], opened: [], hints: false } });
  // A tea in Lev's hands and eggs on the stove, both still to be plated.
  state.characters[0]!.carrying = { ...raw('tea'), stepsDone: 1, doneness: 100 };
  state.stations.stove = pan(state.tick);
  state.wares.plate.dirty = 2;
  state.wares.plate.clean -= 2;
  takeWares(state);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });

  await stacksFollow(page, { 'clean-plate': 3, 'clean-cup': 1, 'dirty-plate': 2, 'dirty-cup': 0 });
  await shot(page, 'start');
  // Taking the last clean cup leaves its place empty.
  await tap(page, 'counter');
  await advanceUntil(page, () => count(page, 'clean-cup')).toBe(0);
  await stacksFollow(page, { 'clean-cup': 0, 'clean-plate': 3 });
  await tap(page, 'pass');
  await advanceUntil(page, async () => (await heroes(page))[0]!.carrying).toBeNull();
  await advanceUntil(page, async () => (await page.evaluate(() => window.__bistro!.marks!())).some(({ key, dish }) => key === 'station-stove' || (key === 'pan-stove' && dish === 'fried-eggs'))).toBe(true);
  // The pan went on at the start, so it may be ready by now: any longer and it burns.
  await advanceUntil(page, async () => (await signals(page)).includes('heat-ready')).toBe(true);
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(1);
  await tap(page, 'counter');
  await advanceUntil(page, async () => (await ware(page)).counts['clean-plate']).toBe(2);
  await shot(page, 'taken');

  // One guest brings the plate back, which lands at the sink. The other leaves the cup on the table.
  await advanceUntil(page, async () => (await ware(page)).shown['dirty-table-2']).toBe('dirty-cup');
  await advanceUntil(page, () => count(page, 'dirty-plate')).toBe(3);
  await stacksFollow(page, { 'dirty-plate': 3, 'dirty-cup': 0 });
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  await tap(page, 'table-2');
  await advanceUntil(page, () => page.evaluate(() => window.__bistro!.spriteClip!('hero-2'))).toMatch(/^mira-clear-/);
  await shot(page, 'clearing');
  await advanceUntil(page, () => count(page, 'dirty-cup')).toBe(1);
  expect((await ware(page)).shown).not.toHaveProperty('dirty-table-2');
  await stacksFollow(page, { 'dirty-plate': 3, 'dirty-cup': 1 });

  // No cup is clean, so the cup goes first and the plates after it, each out of its own foam.
  await page.getByRole('button', { name: /^Лев,/ }).tap();
  for (const [kind, dirty, clean] of [['cup', 0, 1], ['plate', 2, 3]] as const) {
    await tap(page, 'sink');
    await advanceUntil(page, async () => (await ware(page)).shown['work-hero-1']).toBe(`work-wash-${kind}`);
    await shot(page, `washing-${kind}`);
    await advanceUntil(page, () => count(page, `dirty-${kind}`)).toBe(dirty);
    await stacksFollow(page, { [`dirty-${kind}`]: dirty, [`clean-${kind}`]: clean });
  }
  await shot(page, 'washed');
});
