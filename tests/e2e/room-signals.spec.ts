import type { Page } from '@playwright/test';
import { collect, advanceUntil, apart, cameraSettled, expect, heroes, savedSlots, seedSave, signals, placesClearOfTickets, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { startLayout } from '../../src/content/layout';
import { expiryOf } from '../../src/core/stock';
import { awaitEggs, pan, plated, takeWares } from '../unit/waiting';
import { fullPatience } from '../../src/core/guests';

/** Empty until the scene is made, so that a poll can wait for it. */
const marks = (page: Page) => page.evaluate(() => window.__bistro!.marks?.() ?? []);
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
  await expect.poll(() => marks(page)).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'guest-g1-1', dish: 'tea' }), expect.objectContaining({ key: 'station-tea-corner', dish: 'tea' })]));
  expect(await page.evaluate(() => window.__bistro!.roomSignals!())).toEqual(expect.objectContaining({ work: expect.arrayContaining(['tea-corner']), patienceFront: true }));
  await page.screenshot({ path: test.info().outputPath('room.png') });
  await collect(page, 'tea-corner');
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await marks(page)).some(m => m.key === 'pan-stove')).toBe(true);
  await page.evaluate(() => window.__bistro!.advanceFrames!(120));
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await carried(page, 0))?.stepsDone).toBe(2);
  await tap(page, 'counter');
  await advanceUntil(page, async () => (await carried(page, 0))?.stepsDone).toBe(3);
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
  Object.assign(asking!, { phase: 'ordering', patience: fullPatience(asking!.type, state.day) });
  state.orders.length = 1;
  // In the line only a guest who has lost half their patience has a bar.
  state.guests.push({ ...asking!, id: 'g7-3', phase: 'queue', tableId: null, patience: 900, cell: { ...startLayout.guestCells.queue[0]! } });
  state.built = ['larger-hall'];
  Object.assign(state.tableWares, { 'table-3': 'plate', 'table-4': 'cup', 'table-5': null, 'table-6': null });
  state.items.push('second-burner');
  state.skills = ['F01', 'F02', 'F03', 'F04'];
  Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: ['larger-hall'], opened: [], hints: false } });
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
    'bubble-order', 'heat-heating', 'heat-ready',
    'patience-track', 'patience-good', 'patience-fair', 'patience-track-low', 'patience-low',
  ]));
  await placesClearOfTickets(page);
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

/**
 * A salad to chop with the bought knife beside the fitted blade, both pans on, three dishes on the
 * pass, the eggs of three tables among them and a dirty plate at the sink.
 */
function crowdedKitchen() {
  const fresh = createGameState(1);
  // The blade needs a skill that shows from Day 8.
  fresh.day = 8;
  const state = awaitEggs(fresh, 2);
  state.built = ['larger-hall'];
  for (const table of ['table-3', 'table-4', 'table-5', 'table-6']) state.tableWares[table] = null;
  for (const [id, tableId, cell] of [['g8-3', 'table-3', { x: 7, y: 7 }], ['g8-4', 'table-4', { x: 9, y: 8 }]] as const) {
    state.guests.push({ ...state.guests[1]!, id, tableId, cell });
    state.orders.push({ ...state.orders[1]!, id, guestId: id });
  }
  for (const guest of state.guests) guest.patience = 3600;
  state.orders[0]!.dishId = 'salad';
  state.batches.push(...(['tomato', 'cucumber', 'oil'] as const).map(id => ({ id, ingredientId: id, count: 5, unitCostMinor: 900, expiresDay: expiryOf(id, fresh.day - 1) })));
  state.items.push('second-burner', 'pro-knife');
  state.skills = ['F01', 'D09'];
  state.fitted = { 'cutting-board': 'pendulum-knife' };
  Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: ['larger-hall'], opened: [], hints: false } });
  state.stations.stove = pan(1000 - 125);
  state.stations.stove2 = pan(1000);
  state.pass = [plated(100, 'fried-eggs'), plated(100, 'tea'), plated(100, 'toast')];
  // One only: the pass and the pans hold four plates, and the salad needs the sixth.
  state.wares.plate.dirty = 1;
  state.wares.plate.clean -= 1;
  takeWares(state);
  return state;
}

/** The tags of the order of work and the stage signs stay clear of one another. */
async function marksApart(page: Page, expected: string[]) {
  await cameraSettled(page);
  const boxes = await page.evaluate(() => window.__bistro!.roomSignals!().boxes);
  expect(Object.keys(boxes)).toEqual(expect.arrayContaining(expected));
  // The tables named by the pass are whole on the screen.
  if (boxes.pass) expect(boxes.pass.right, 'the pickup off the screen').toBeLessThanOrEqual(page.viewportSize()!.width);
  const marks = Object.entries(boxes).filter(([key]) => /^(pan|station|heat|table)-|^pass$/.test(key));
  for (const [i, [a, first]] of marks.entries()) {
    for (const [b, second] of marks.slice(i + 1)) expect(apart(first, second), `${a} over ${b}`).toBe(true);
  }
  // Nor does the pickup crowd what hangs over the guests.
  for (const [key, box] of Object.entries(boxes).filter(([key]) => key.startsWith('guest-'))) {
    if (boxes.pass) expect(apart(boxes.pass, box), `pass over ${key}`).toBe(true);
  }
}

for (const [width, height] of [[667, 320], [844, 390]] as const) {
  test(`a crowded kitchen keeps its tags apart and shows the bought knife at ${width}×${height}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    await seedSave(page, crowdedKitchen());
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await page.getByRole('button', { name: 'Зрозуміло' }).tap();
    await expect.poll(async () => (await marks(page)).find(({ key }) => key === 'pass')?.text).toBe('→ стіл\n2, 3, 4');
    // Looked at first: the eggs stay ready for 8 s of real time.
    expect(await signals(page)).toContain('heat-ready');
    expect(await page.evaluate(() => window.__bistro!.decorProp!('pro-knife'))).toMatchObject({ frame: 'pro-knife' });
    await collect(page);
    await marksApart(page, ['pan-stove', 'pan-stove2', 'heat-stove', 'heat-stove2', 'pass']);
    // The salad in his hands goes to the board, which has an outline and no tag.
    expect(await page.evaluate(() => window.__bistro!.roomSignals!().outlined)).toContain('cutting-board');
    await placesClearOfTickets(page);
    for (const [place, dish] of ['fried-eggs', 'tea', 'toast'].entries()) {
      expect(await page.evaluate(id => window.__bistro!.decorProp!(id)?.frame, `pass-${place}`)).toBe(`food-${dish}`);
    }
    expect(await signals(page)).toContain('frame-pick');
    const ware = await page.evaluate(() => window.__bistro!.ware!());
    expect(ware.shown['dirty-plate']).toBe('dirty-plates-1');
    expect(ware.shown['clean-plate']).toMatch(/^clean-plates-/);
    await page.screenshot({ path: test.info().outputPath('crowded.png') });
    await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
    await page.screenshot({ path: test.info().outputPath('pass-grey.png') });

    await tap(page, 'cutting-board');
    await advanceUntil(page, () => page.evaluate(() => window.__bistro!.decorProp!('work-hero-1')?.frame ?? null)).toBe('food-salad-1');
    await cameraSettled(page);
    await page.screenshot({ path: test.info().outputPath('chopping.png') });

    // Mira takes the eggs, and their three tables are named in the hall.
    await page.getByRole('button', { name: /^Міра,/ }).tap();
    await tap(page, 'pass');
    await advanceUntil(page, async () => (await carried(page, 1))?.dishId).toBe('fried-eggs');
    await marksApart(page, ['table-table-2', 'table-table-3', 'table-table-4']);
    await page.screenshot({ path: test.info().outputPath('tables.png') });
  });
}
