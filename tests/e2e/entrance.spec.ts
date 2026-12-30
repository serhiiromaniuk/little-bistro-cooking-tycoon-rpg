// The door to the lane and the bistro's name (T61): a full line hides neither, and neither hides a guest.
import { lookOf } from '../../src/content/looks';
import { roomOf } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, resumeAfterGap, resumeWithLooks, seedSave, test } from './fixtures';

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  for (const built of [[], ['larger-hall'], ['terrace'], ['larger-hall', 'terrace']]) {
    test(`${width}×${height} ${built.join(' + ') || 'start'}: five wait by the door`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
      const state = createGameState(3);
      state.day = 8;
      state.built = built;
      const { guestCells } = roomOf(state).layout;
      state.tableWares = Object.fromEntries(Object.keys(guestCells.seats).map(id => [id, null]));
      // Every table is taken, so the five stay in the line.
      awaitEggs(state, 1);
      const seated = state.guests[0]!;
      for (const [tableId, cell] of Object.entries(guestCells.seats).slice(1)) {
        const id = `g8-${state.guests.length + 1}`;
        state.guests.push({ ...seated, id, tableId, cell: { ...cell } });
        state.orders.push({ ...state.orders[0]!, id, guestId: id });
      }
      for (const cell of guestCells.queue) {
        state.guests.push({ ...seated, id: `g8-${state.guests.length + 1}`, phase: 'queue', tableId: null, patience: 2000, cell: { ...cell } });
      }
      state.activeCharacterId = 'hero-2';
      Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: ['larger-hall'], opened: [], hints: false } });
      await page.goto('/?renderer=canvas');
      await seedSave(page, state);
      await page.reload();
      await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
      const note = page.getByRole('note').getByRole('button');
      if (await note.isVisible()) await note.tap();
      for (const framing of ['dining', 'overview']) {
        if (framing === 'overview') await page.getByRole('button', { name: 'Огляд' }).tap();
        await cameraSettled(page);
        await page.screenshot({ path: info.outputPath(`${framing}.png`) });
        // The name is whole: on the screen, under no control, and over nobody who waits, sits or greets.
        const ids = ['entrance', 'table-1', 'hero-2', ...state.guests.map(({ id }) => id)];
        const { name, hud, others } = await page.evaluate(ids => ({
          name: window.__bistro!.signs!().name,
          hud: window.__bistro!.touch!().hud,
          others: ids.map(id => [id, window.__bistro!.targetRect!(id)!] as const),
        }), ids);
        const canvas = (await page.locator('.game-area canvas').boundingBox())!;
        expect(name.left, framing).toBeGreaterThanOrEqual(canvas.x);
        expect(name.top, framing).toBeGreaterThanOrEqual(canvas.y);
        expect(name.right, framing).toBeLessThanOrEqual(canvas.x + canvas.width);
        expect(name.bottom, framing).toBeLessThanOrEqual(canvas.y + canvas.height);
        type Box = typeof name;
        const meets = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        expect(hud.filter(box => meets(name, box)), `${framing}: controls over the name`).toEqual([]);
        expect(others.filter(([, box]) => meets(name, box)).map(([id]) => id), `${framing}: under the name`).toEqual([]);
        // Who sits by the door on the terrace, their patience and their order are read apart from the doorway.
        const outside = state.guests.find(guest => guest.tableId === 'table-7');
        if (outside) {
          const { door, marks } = await page.evaluate(id => ({
            door: window.__bistro!.targetRect!('entrance')!,
            marks: [window.__bistro!.targetRect!(id)!, ...[`patience-${id}`, `guest-${id}`].map(key => window.__bistro!.roomSignals!().boxes[key]!)],
          }), outside.id);
          expect(marks.map(box => !!box && !meets(door, box)), `${framing}: guest, patience and order clear of the doorway`).toEqual([true, true, true]);
        }
        expect(await page.evaluate(() => window.__bistro!.state!().guests.filter(g => g.phase === 'queue').length)).toBe(5);
        // Nobody is coming or going, so the door is shut.
        expect(await page.evaluate(() => window.__bistro!.door!())).toBe('entrance-leaf-1');
      }
    });
  }
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) test(`the door opens for one who comes and shuts behind them, and a pause holds it (${reducedMotion})`, async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion });
  const state = awaitEggs(createGameState(3), 1);
  state.arrivals = [{ id: 'g1-2', tick: 1030, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2000 }];
  state.activeCharacterId = 'hero-2';
  Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000 });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  // Every frame the leaf shows from before the shift goes on. The walk past it takes a third of a second,
  // so the page itself pauses on the first open one.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { doorSeen: string[] }).doorSeen = seen;
    let paused = false;
    const watch = () => {
      const frame = window.__bistro?.door?.();
      if (frame && frame !== seen.at(-1)) seen.push(frame);
      if (!paused && frame && frame !== 'entrance-leaf-1') {
        const pause = document.querySelector<HTMLButtonElement>('button[aria-label="Пауза"]');
        if (pause) { pause.click(); paused = true; }
      }
      requestAnimationFrame(watch);
    };
    watch();
  });
  // The one on the way has a look too.
  await resumeWithLooks(page, new Set([...state.guests, ...state.arrivals].map(({ type, id }) => lookOf(type, id))).size);
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  await expect(dialog).toBeVisible();
  const read = () => page.evaluate(() => [window.__bistro!.door!(), window.__bistro!.session!().tick] as const);
  const held = await read();
  expect(held[0]).not.toBe('entrance-leaf-1');
  await page.waitForTimeout(500);
  expect(await read()).toEqual(held);
  await page.screenshot({ path: info.outputPath('open-paused.png') });
  await dialog.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(async () => {
    await resumeAfterGap(page);
    const seen = await page.evaluate(() => (window as unknown as { doorSeen: string[] }).doorSeen);
    return [seen.includes('entrance-leaf-4'), seen.at(-1)];
  }, { timeout: 15_000 }).toEqual([true, 'entrance-leaf-1']);
  // With reduced motion it only stands shut or open.
  const seen = await page.evaluate(() => (window as unknown as { doorSeen: string[] }).doorSeen);
  if (reducedMotion === 'reduce') expect([...new Set(seen)].sort()).toEqual(['entrance-leaf-1', 'entrance-leaf-4']);
  else expect(seen.some(frame => /-[23]$/.test(frame))).toBe(true);
  await page.screenshot({ path: info.outputPath('shut.png') });
});
