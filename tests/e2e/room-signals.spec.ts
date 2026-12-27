import type { Page } from '@playwright/test';
import { advanceUntil, expect, heroes, savedSlots, seedSave, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';

const marks = (page: Page) => page.evaluate(() => window.__bistro!.marks!());
const carried = async (page: Page, index: number) => (await heroes(page))[index]!.carrying;
async function tap(page: Page, id: string) {
  const p = await targetPoint(page, id);
  await page.touchscreen.tap(p.x, p.y);
}

test('the first cup is visible from order to saved payment with hints off', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1));
  Object.assign(state.orders[0]!, { dishId: 'tea', priceMinor: 3000 });
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, story: { learned: [], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(page.locator('.hint-card')).toHaveCount(0);
  await expect.poll(() => marks(page)).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'guest-g1-1', dish: 'tea' }), expect.objectContaining({ key: 'station-stove', dish: 'tea' })]));
  expect(await page.evaluate(() => window.__bistro!.roomSignals!())).toEqual(expect.objectContaining({ work: expect.arrayContaining(['stove']), patienceFront: true }));
  await page.screenshot({ path: test.info().outputPath('room.png') });
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await marks(page)).some(m => m.key === 'pan-stove')).toBe(true);
  await page.evaluate(() => window.__bistro!.advanceFrames!(120));
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await carried(page, 0))?.stepsDone).toBe(1);
  await tap(page, 'counter');
  await advanceUntil(page, async () => (await carried(page, 0))?.stepsDone).toBe(2);
  await tap(page, 'pass');
  await advanceUntil(page, () => carried(page, 0)).toBeNull();
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  await tap(page, 'pass');
  await advanceUntil(page, async () => (await carried(page, 1))?.dishId).toBe('tea');
  await tap(page, 'table-1');
  await advanceUntil(page, () => carried(page, 1)).toBeNull();
  await advanceUntil(page, async () => (await marks(page)).some(m => m.key === 'guest-g1-1' && m.text.includes('₴'))).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__bistro!.roomSignals!().work)).toContain('cash-desk');
  expect((await page.evaluate(() => window.__bistro!.roomSignals!())).patienceFront).toBe(true);
  await tap(page, 'cash-desk');
  await advanceUntil(page, async () => (await savedSlots(page)).primary?.state.tally.paid).toBe(1);
  await expect.poll(() => marks(page)).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'payment', text: expect.stringMatching(/^\+\d+ ₴$/) })]));
});
