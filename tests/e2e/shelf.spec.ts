// The shelf takes one load that is not plated (Playtest2 §3 rule 6), by taps, on the small phone.
import { advanceUntil, cameraSettled, expect, seedSave, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitEggs, pan, raw, takeWares } from '../unit/waiting';

test.use({ viewport: { width: 667, height: 320 } });

test('a toast waits on the shelf while the ready eggs come off, and is taken back', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1), 2);
  state.orders[0]!.dishId = 'toast';
  Object.assign(state, { phase: 'service', tick: 1000, phaseStartTick: 1000, story: { learned: [], opened: [], hints: false } });
  state.characters[0]!.carrying = { ...raw('toast'), picked: true };
  // Ready as the game goes on, with 16 s before the eggs burn.
  state.stations.stove = pan(state.tick - 121);
  takeWares(state);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();

  const tap = async (id: string) => {
    const point = await targetPoint(page, id);
    await page.touchscreen.tap(point.x, point.y);
  };
  const prop = (id: string) => page.evaluate(id => window.__bistro!.decorProp?.(id)?.frame ?? null, id);
  const hands = () => page.evaluate(() => window.__bistro!.heroes!()[0]!.carrying?.dishId ?? null);

  await tap('stove');
  await page.getByRole('button', { name: 'Відкласти й зняти' }).tap();
  await advanceUntil(page, () => prop('aside')).toMatch(/^food-toast/);
  await advanceUntil(page, hands).toBe('fried-eggs');
  await expect(page.getByRole('button', { name: 'Відкласти й зняти' })).toHaveCount(0);
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('shelf.png') });

  // Plate the eggs and pass them; then his hands are free for the toast again.
  await tap('counter');
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await advanceUntil(page, () => page.evaluate(() => window.__bistro!.heroes!()[0]!.task)).toBeNull();
  expect(await hands()).toBe('fried-eggs');
  await tap('pass');
  await advanceUntil(page, hands).toBeNull();
  await tap('shelf');
  await advanceUntil(page, hands).toBe('toast');
  await expect.poll(() => prop('aside')).toBeNull();
});
