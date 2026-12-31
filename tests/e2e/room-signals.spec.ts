import type { Page } from '@playwright/test';
import { collect, advanceUntil, apart, cameraSettled, expect, heroes, savedSlots, seedSave, signals, placesClearOfTickets, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { startLayout } from '../../src/content/layout';
import { expiryOf } from '../../src/core/stock';
import { awaitEggs, pan, plated, takeWares } from '../unit/waiting';
import { fullPatience, mealTicks } from '../../src/core/guests';
import { lookOf } from '../../src/content/looks';
import { roomOf } from '../../src/core/room';
import { strips } from '../../src/content/comics';
import { explanations, lessons, scenes } from '../../src/content/story';
import { guestTypes } from '../../src/content/guests';
import { staff } from '../../src/content/staff';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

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
  expect((await page.evaluate(() => window.__bistro!.roomSignals!())).patienceFront).toBe(true);
  await page.screenshot({ path: test.info().outputPath('room.png') });
  expect(await page.evaluate(() => window.__bistro!.decorProp!('burner-stove'))).toBeNull();
  await collect(page, 'tea-corner');
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await marks(page)).some(m => m.key === 'pan-stove')).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__bistro!.decorProp!('burner-stove')?.frame)).toMatch(/^burner-heat-[01]$/);
  await page.evaluate(() => window.__bistro!.advanceFrames!(120));
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await carried(page, 0))?.stepsDone).toBe(2);
  await expect.poll(() => page.evaluate(() => window.__bistro!.decorProp!('burner-stove'))).toBeNull();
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
  expect((await page.evaluate(() => window.__bistro!.roomSignals!())).patienceFront).toBe(true);
  // The coin shows on the way too; Mira can take it only once the guest stands at the till.
  await advanceUntil(page, () => page.evaluate(() => window.__bistro!.state!().guests[0]?.path.length)).toBe(0);
  await tap(page, 'cash-desk');
  await advanceUntil(page, async () => (await savedSlots(page)).primary?.state.tally.paid).toBe(1);
  await expect.poll(() => marks(page)).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'payment', text: expect.stringMatching(/^\+\d+ ₴$/) })]));
});

test('both burners animate only while heating, and hold under pause and reduced motion', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1), 2);
  state.items.push('second-burner');
  Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: [], opened: [], hints: false } });
  state.stations.stove = pan(0);
  state.stations.stove2 = pan(0);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  const frame = (slot: string) => page.evaluate(id => window.__bistro?.decorProp?.(`burner-${id}`)?.frame ?? null, slot);
  await expect.poll(() => frame('stove')).toMatch(/^burner-heat-[01]$/);
  await expect.poll(() => frame('stove2')).toMatch(/^burner-heat-[01]$/);
  const first = await frame('stove');
  await advanceUntil(page, () => frame('stove')).not.toBe(first);
  await page.screenshot({ path: test.info().outputPath('burners.png') });
  await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
  const frozen = await frame('stove');
  await page.evaluate(() => window.__bistro!.advanceFrames!(20));
  expect(await frame('stove')).toBe(frozen);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => frame('stove')).toBe('burner-heat-0');
  await expect.poll(() => frame('stove2')).toBe('burner-heat-0');
  await tap(page, 'stove');
  await advanceUntil(page, () => frame('stove')).toBeNull();
  expect(await frame('stove2')).toBe('burner-heat-0');
  await tap(page, 'stove2');
  await advanceUntil(page, () => frame('stove2')).toBeNull();
});

test('the fridge door swings only during a pickup, and holds under pause and reduced motion', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1), 2);
  Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: [], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  const door = () => page.evaluate(() => window.__bistro?.decorProp?.('fridge-door')?.frame ?? null);
  /** One frame at a time, as a pickup lasts only a second. */
  const until = (wanted: string | null) => expect.poll(async () => {
    const frame = await door();
    if (frame !== wanted) await page.evaluate(() => window.__bistro!.advanceFrames!(1));
    return frame;
  }, { intervals: [10] }).toBe(wanted);
  expect(await door()).toBeNull();
  await tap(page, 'fridge');
  // Closed on the way there.
  expect(await door()).toBeNull();
  await until('fridge-door-1');
  await until('fridge-door-3');
  await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
  const frozen = await door();
  await page.evaluate(() => window.__bistro!.advanceFrames!(20));
  expect(await door()).toBe(frozen);
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await until(null);
  expect((await heroes(page))[0]!.carrying).not.toBeNull();

  // The second order, from the start with reduced motion: one open picture all the way through.
  await page.reload();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  if (await note.isVisible()) await note.tap();
  await tap(page, 'fridge');
  await until('fridge-door-3');
  await page.evaluate(() => window.__bistro!.advanceFrames!(3));
  expect(await door()).toBe('fridge-door-3');
  await page.screenshot({ path: test.info().outputPath('fridge-open.png') });
  await until(null);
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
  const grey = await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });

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
  const water = () => page.evaluate(() => window.__bistro!.decorProp!('sink-water')?.frame ?? null);
  await expect.poll(water).toMatch(/^sink-water-[01]$/);
  const firstWater = await water();
  await advanceUntil(page, water).not.toBe(firstWater);
  await page.setViewportSize({ width: 844, height: 390 });
  await cameraSettled(page);
  await grey.evaluate(style => style.parentNode?.removeChild(style));
  await page.screenshot({ path: test.info().outputPath('sink-water.png') });
  await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
  await page.setViewportSize({ width: 667, height: 320 });
  await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
  const frozen = await water();
  await page.evaluate(() => window.__bistro!.advanceFrames!(20));
  expect(await water()).toBe(frozen);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(water).toBe('sink-water-0');
  await advanceUntil(page, water).toBeNull();
  // A tap leaves no frame behind.
  expect((await signals(page)).filter(name => name.startsWith('frame-'))).toEqual([]);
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

/**
 * No picture of a state lies on another, on a face, on what is held, cooked or lies on the pass, or on a
 * table's number, and the `expected` ones are up.
 */
async function nothingCovered(page: Page, expected: string[] = []) {
  await cameraSettled(page);
  const { boxes, clear } = await page.evaluate(() => window.__bistro!.roomSignals!());
  expect(Object.keys(boxes)).toEqual(expect.arrayContaining(expected));
  // The tables named by the pass are whole on the screen.
  if (boxes.pass) expect(boxes.pass.right, 'the pickup off the screen').toBeLessThanOrEqual(page.viewportSize()!.width);
  // Half a pixel of rounding.
  const on = (a: typeof boxes[string], b: typeof boxes[string]) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const numbers = Object.keys(boxes).filter(key => key.startsWith('number-'));
  // The frame of the next dish lies round that dish, behind whoever stands before the pass.
  const marks = Object.entries(boxes).filter(([key]) => key !== 'pick' && !numbers.includes(key));
  const covered = marks.flatMap(([a, first], i) => [
    ...marks.slice(i + 1).filter(([, second]) => on(first, second)).map(([b]) => `${a} on ${b}`),
    ...numbers.filter(b => on(first, boxes[b]!)).map(b => `${a} on ${b}`),
    ...Object.entries(clear).filter(([, second]) => on(first, second)).map(([b]) => `${a} on ${b}`),
  ]);
  expect(covered).toEqual([]);
}

for (const built of [[], ['larger-hall']] as const) {
  test(`the real payer approaches and leaves clear of table 2 in ${built.length ? 'the larger hall' : 'the first hall'}`, async ({ page }, info) => {
    const state = createGameState(1);
    state.day = 8;
    awaitEggs(state, 2);
    state.built = [...built];
    if (built.length) for (const id of Object.keys(roomOf(state).layout.guestCells.seats)) state.tableWares[id] = null;
    const payer = state.guests[1]!;
    Object.assign(payer, { phase: 'eating', quality: 80, ware: 'plate', sinceTick: 1000 - mealTicks(payer.type) + 20 });
    Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, arrivals: [], activeCharacterId: 'hero-2', story: { learned: [], opened: [], hints: false } });
    takeWares(state);
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    const note = page.getByRole('note').getByRole('button');
    if (await note.isVisible()) await note.tap();
    await cameraSettled(page);
    const seen = new Set<string>();
    const inspect = async () => {
      await page.evaluate(() => window.__bistro!.advanceFrames!(1));
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
      const { phase, signals } = await page.evaluate(id => ({ phase: window.__bistro!.state!().guests.find(g => g.id === id)?.phase, signals: window.__bistro!.roomSignals!() }), payer.id);
      if (phase) seen.add(phase);
      const { boxes, clear, figures } = signals;
      const on = (a: typeof boxes[string], b: typeof boxes[string]) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      if (figures[payer.id]) expect(on(boxes['number-table-2']!, figures[payer.id]!), `${phase}: payer on number`).toBe(false);
      for (const [key, box] of Object.entries(boxes).filter(([key]) => key.startsWith('guest-') || key.startsWith('patience-'))) {
        for (const [other, obstacle] of Object.entries(clear)) expect(on(box, obstacle), `${phase}: ${key} on ${other}`).toBe(false);
        expect(on(box, boxes['number-table-2']!), `${phase}: ${key} on number`).toBe(false);
      }
      return phase;
    };
    for (let i = 0; i < 80 && !seen.has('paying'); i++) await inspect();
    expect(seen.has('to-desk')).toBe(true);
    expect(seen.has('paying')).toBe(true);
    expect((await marks(page)).filter(mark => mark.text.includes('₴')).map(mark => mark.key)).toEqual([`guest-${payer.id}`]);
    await page.screenshot({ path: info.outputPath('payer.png') });
    await tap(page, 'cash-desk');
    for (let i = 0; i < 100 && !seen.has('leaving'); i++) await inspect();
    expect(seen.has('leaving')).toBe(true);
    for (let i = 0; i < 15; i++) await inspect();
  });
}

for (const [width, height] of [[667, 320], [844, 390]] as const) {
  test(`a crowded kitchen and its full pass cover nothing and show the bought knife at ${width}×${height}`, async ({ page }) => {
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
    await nothingCovered(page, ['pan-stove', 'pan-stove2', 'heat-stove', 'heat-stove2', 'pass', 'pick']);
    // Nor do the pans' signs hide the board beside them.
    const { board, hung } = await page.evaluate(() => ({ board: window.__bistro!.targetRect!('cutting-board')!,
      hung: Object.entries(window.__bistro!.roomSignals!().boxes).filter(([key]) => /^(heat|pan)-/.test(key)) }));
    for (const [key, box] of hung) expect(apart(box, board), `${key} over the board`).toBe(true);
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
    const checkPassAtWork = async () => {
      await nothingCovered(page, ['progress-0', 'pass', 'pick']);
      const tag = (await page.evaluate(() => window.__bistro!.roomSignals!().boxes)).pass!;
      const panel = await page.locator('.task-panel').boundingBox();
      expect(panel).not.toBeNull();
      expect(apart(tag, { left: panel!.x, top: panel!.y, right: panel!.x + panel!.width, bottom: panel!.y + panel!.height }), 'pass tag over work panel').toBe(true);
      const shelf = await page.evaluate(() => window.__bistro!.targetRect!('pass')!);
      const gapX = Math.max(0, shelf.left - tag.right, tag.left - shelf.right);
      const gapY = Math.max(0, shelf.top - tag.bottom, tag.top - shelf.bottom);
      expect(Math.hypot(gapX, gapY), 'pass tag stays near the shelf').toBeLessThan(100);
      expect((await marks(page)).find(mark => mark.key === 'pass')?.text).toBe('→ стіл\n2, 3, 4');
      for (const [place, dish] of ['fried-eggs', 'tea', 'toast'].entries()) {
        expect(await page.evaluate(id => window.__bistro!.decorProp!(id)?.frame, `pass-${place}`)).toBe(`food-${dish}`);
      }
    };
    await checkPassAtWork();
    await page.screenshot({ path: test.info().outputPath('chopping.png') });
    const before = await page.evaluate(() => window.__bistro!.camera!());
    await page.mouse.move(width * 0.45, height * 0.45);
    await page.mouse.down();
    await page.mouse.move(width * 0.45 - 30, height * 0.45 + 10, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => window.__bistro!.camera!().x)).not.toBe(before.x);
    await checkPassAtWork();
    await page.getByRole('button', { name: /^Лев,/ }).tap();
    await cameraSettled(page);

    // Mira takes the eggs, and their three tables are named in the hall.
    await page.getByRole('button', { name: /^Міра,/ }).tap();
    await tap(page, 'pass');
    await advanceUntil(page, () => page.evaluate(() => window.__bistro!.heroes!()[1]!.walk)).toBeNull();
    // At the pass, or on the way to it with its dishes still there.
    await advanceUntil(page, async () => (await carried(page, 1))?.dishId).toBe('fried-eggs');
    await nothingCovered(page, ['table-table-2', 'table-table-3', 'table-table-4']);
    // Each arrow with its dish hangs over whoever sits at the table, never on the floor before it or the till.
    const arrows = await page.evaluate(() => ['table-2', 'table-3', 'table-4'].map(id => ({ id,
      tag: window.__bistro!.roomSignals!().boxes[`table-${id}`]!, table: window.__bistro!.targetRect!(id)! })));
    for (const { id, tag, table } of arrows) expect(tag.bottom, `the arrow of ${id}`).toBeLessThan(table.top);
    await page.screenshot({ path: test.info().outputPath('tables.png') });
  });
}

test('the fridge has its order over the door, not on the floor before it', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, story: { learned: [], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect.poll(async () => (await marks(page)).find(({ key }) => key === 'station-fridge')?.dish).toBe('fried-eggs');
  await cameraSettled(page);
  const { tag, fridge } = await page.evaluate(() => ({ tag: window.__bistro!.roomSignals!().boxes['station-fridge']!, fridge: window.__bistro!.targetRect!('fridge')! }));
  expect(tag.bottom).toBeLessThanOrEqual(fridge.top);
  await page.screenshot({ path: test.info().outputPath('fridge.png') });
});

test('both heroes at a full pass, and the guest of table 2 behind them, keep their faces and trays', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1), 2);
  const asking = state.guests[1]!;
  Object.assign(asking, { phase: 'ordering', patience: 1500 });
  state.orders.length = 1;
  state.pass = [plated(100, 'fried-eggs'), plated(100, 'tea'), plated(100, 'toast')];
  state.characters[0]!.cell = { x: 4, y: 3 };
  state.characters[0]!.carrying = plated(100, 'fried-eggs');
  state.characters[1]!.cell = { x: 6, y: 3 };
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, view: 'overview', story: { learned: [], opened: [], hints: false } });
  takeWares(state);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  await nothingCovered(page, ['pass', 'pick', `bubble-${asking.id}`, `patience-${asking.id}`]);
  await page.screenshot({ path: test.info().outputPath('full-pass.png') });
});

// A reproducible peak crowd, including both independent building projects.
for (const [width, height] of [[667, 320], [844, 390], [926, 428], [915, 412]] as const) {
  for (const built of [[], ['larger-hall'], ['terrace'], ['larger-hall', 'terrace']] as const) {
    test(`crowd ${built.join('+') || 'start'} at ${width}×${height}`, async ({ page }, info) => {
      const state = awaitEggs(createGameState(1), 2);
      state.day = 8;
      state.built = [...built];
      const { queue, desk, deskNext, seats } = roomOf(state).layout.guestCells;
      // Keep all five waiting while the sheets load. The staff can clear these tables in play.
      state.tableWares = Object.fromEntries(Object.keys(seats).map((id, i) => [id, i < 6 ? 'plate' : 'cup']));
      takeWares(state);
      const template = state.guests[0]!;
      const places = [desk, ...deskNext, ...queue];
      state.guests = places.map((cell, i) => ({ ...template, id: `g8-${i + 1}`, type: (['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer', 'student', 'grandma'] as const)[i]!, phase: i === 0 ? 'paying' : i < 3 ? 'to-desk' : 'queue', tableId: null, quality: i < 3 ? 80 : null, patience: 300, sinceTick: i === 0 ? 1000 : 0, cell: { ...cell }, path: [], ware: null }));
      for (const guest of state.guests) guest.budgetMinor = guestTypes.find(type => type.id === guest.type)!.budgetMin;
      state.orders = state.guests.slice(0, 3).map(guest => ({ id: guest.id, guestId: guest.id, dishId: 'fried-eggs', priceMinor: 7000 }));
      state.staff = staff.map(person => ({ id: person.id, works: true, xp: 0, level: 1, jobs: [...person.jobs], cell: { ...person.startCell }, walk: null, task: null, carrying: null }));
      Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, view: 'overview', wroteOff: true, skills: ['D03', 'D11', 'D12', 'F07', 'F09', 'F10'], story: { learned: [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id), opened: [], hints: false } });
      expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
      await page.setViewportSize({ width, height });
      await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
      await page.goto('/?renderer=canvas');
      await seedSave(page, state);
      await page.reload();
      await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
      await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
      const ids = [...state.guests.map(g => g.id), ...state.staff.map(s => s.id), ...state.characters.map(c => c.id)];
      const figures = await page.evaluate(ids => ids.map(id => ({ id, position: window.__bistro!.spritePosition!(id), frame: window.__bistro!.spriteFrame!(id) })), ids);
      expect(figures.every(figure => figure.position && figure.frame)).toBe(true);
      expect(new Set(figures.map(({ position }) => `${position!.x},${position!.y}`)).size).toBe(ids.length);
      await expect.poll(() => page.evaluate(() => window.__bistro!.perf!().guestTextures)).toBe(6);
      await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
      const note = page.getByRole('note').getByRole('button');
      if (await note.isVisible()) await note.tap();
      await cameraSettled(page);
      await expect.poll(() => page.evaluate(ids => ids.map(id => window.__bistro!.spriteClip!(id)), state.guests.map(g => g.id)))
        .toEqual(state.guests.map(({ type, id }, i) => i >= 6 ? `standing-${type}-front` : expect.stringMatching(`^${lookOf(type, id)}(?:-idle-front-02)?$`)));
      // Staff can start clearing. The line and till must still be full after the art loads.
      const guests = figures.slice(0, state.guests.length);
      expect(await page.evaluate(ids => ids.map(id => window.__bistro!.spritePosition!(id)), guests.map(g => g.id)))
        .toEqual(guests.map(({ position }) => position));
      // One coin at the till, and nothing that hangs over the crowd covers a face or another mark.
      expect((await marks(page)).filter(({ text }) => text.includes('₴'))).toHaveLength(1);
      expect(await page.evaluate(() => Object.keys(window.__bistro!.roomSignals!().boxes).filter(key => key.startsWith('patience-')).length)).toBeGreaterThan(2);
      await nothingCovered(page);
      await page.screenshot({ path: info.outputPath('crowd.png') });
    });
  }
}
