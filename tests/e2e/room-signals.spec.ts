import type { Page } from '@playwright/test';
import { advanceUntil, cameraSettled, expect, heroes, savedSlots, seedSave, signals, signsClearOfTickets, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { startLayout } from '../../src/content/layout';
import { awaitEggs, pan, takeWares } from '../unit/waiting';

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

test('every state has a mark of its own in grey on the small phone', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const fresh = createGameState(1);
  fresh.day = 7;
  const state = awaitEggs(fresh, 2);
  const [angry, asking] = state.guests;
  angry!.patience = 500;
  Object.assign(asking!, { phase: 'ordering', patience: 900 });
  state.orders.length = 1;
  state.guests.push({ ...asking!, id: 'g7-3', phase: 'queue', tableId: null, patience: 2700, cell: { ...startLayout.guestCells.queue[0]! } });
  state.built = ['larger-hall'];
  Object.assign(state.tableWares, { 'table-3': 'plate', 'table-4': 'cup', 'table-5': null, 'table-6': null });
  state.items.push('second-burner');
  state.skills = ['F01', 'F02', 'F03', 'F04'];
  Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: [], opened: [], hints: false } });
  // The first pan is ready, the second has just gone on.
  state.stations.stove = pan(1000 - 125);
  state.stations.stove2 = pan(1000);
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

  await expect.poll(() => signals(page)).toEqual(expect.arrayContaining([
    'bubble-order', 'heat-heating', 'heat-ready', 'count-clean', 'count-dirty',
    'patience-track', 'patience-good', 'patience-fair', 'patience-track-low', 'patience-low',
  ]));
  await signsClearOfTickets(page);
  await page.screenshot({ path: test.info().outputPath('kitchen.png') });
  // Left alone, the pans go through every other stage.
  const seen = new Set<string>(), shots = new Set(['heat-soon', 'heat-overcooking', 'heat-burnt']);
  await advanceUntil(page, async () => {
    for (const id of await signals(page)) {
      if (id.startsWith('heat-')) seen.add(id);
      if (shots.delete(id)) await page.screenshot({ path: test.info().outputPath(`${id}.png`) });
    }
    return [...seen].sort();
  }).toEqual(['heat-burnt', 'heat-heating', 'heat-overcooking', 'heat-ready', 'heat-soon']);
  // Work with the hands shows how far it is.
  await tap(page, 'sink');
  await advanceUntil(page, async () => (await signals(page)).filter(id => id.startsWith('progress'))).toEqual(['progress-fill', 'progress-track']);
  expect(await signals(page)).toContain('frame-select');
  await page.screenshot({ path: test.info().outputPath('washing.png') });
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('hall.png') });
});
