import { isShared } from '../../src/content/heroes';
import { lookOf } from '../../src/content/looks';
import { roomOf } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, resumeWithLooks, seedSave, targetPoint, test } from './fixtures';

// Each sweep checks millions of points. Running all eight together starves the browser's frame loop.
test.describe.configure({ timeout: 90_000 });

for (const [width, height, minimum] of [[844, 390, 36], [667, 320, 30]]) {
  for (const built of [[], ['larger-hall'], ['terrace'], ['larger-hall', 'terrace']]) {
    test(`${width}×${height} ${built.join(' + ') || 'start'}: touch squares`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
      const state = createGameState(3);
      state.day = 8;
      state.built = built;
      state.items.push('second-burner');
      const { entries, guestCells } = roomOf(state).layout;
      state.tableWares = Object.fromEntries(Object.keys(guestCells.seats).map(id => [id, null]));
      awaitEggs(state, 2);
      for (const [tableId, cell] of Object.entries(guestCells.seats).slice(2)) {
        const id = `g8-${state.guests.length + 1}`;
        state.guests.push({ ...state.guests[0]!, id, tableId, cell });
        state.orders.push({ ...state.orders[0]!, id, guestId: id });
      }
      Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: ['larger-hall'], opened: [], hints: false } });
      await page.goto('/?renderer=canvas');
      await seedSave(page, state);
      await page.reload();
      await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
      const note = page.getByRole('note').getByRole('button');
      if (await note.isVisible()) await note.tap();
      await expect(page.locator('.ticket')).toHaveCount(state.guests.length);
      await page.waitForFunction(() => !!window.__bistro?.touch);
      // No place is named, and every table in the room has its number.
      expect(await page.evaluate(names => window.__bistro!.words!().filter(word => names.includes(word)), entries.map(({ name }) => name))).toEqual([]);
      expect(await page.evaluate(() => Object.keys(window.__bistro!.roomSignals!().boxes).filter(key => key.startsWith('number-')).sort()))
        .toEqual(Object.keys(guestCells.seats).map(id => `number-${id}`).sort());

      const stands = entries.filter(e => e.zone === 'kitchen').flatMap(e =>
        e.anchors.filter(c => c.x < 6).map(cell => ({ name: `${e.id} ${cell.x},${cell.y}`, cell })));
      const failures: string[] = [];
      for (const frame of ['kitchen', 'overview', 'dining']) {
        if (frame === 'overview') await page.getByRole('button', { name: 'Огляд' }).tap();
        if (frame === 'dining') await page.getByRole('button', { name: /^Міра,/ }).tap();
        await cameraSettled(page);
        await expect.poll(() => page.evaluate(() => window.__bistro!.camera!().framing)).toBe(frame);
        if (frame === 'dining') {
          await page.waitForFunction(ids => ids.every(id => window.__bistro?.spriteClip?.(id)?.includes('-sit-')), state.guests.map(g => g.id), { timeout: 5000 });
        }
        await page.screenshot({ path: info.outputPath(`${frame}.png`) });
        // The dry shelf shares the fridge's tap, and the drainer shares the sink's.
        const ids = entries.filter(e => frame === 'overview' || e.zone === frame || isShared(e.id))
          .map(e => e.id).filter(id => id !== 'dry-shelf' && id !== 'drainer');
        const results = await page.evaluate(async ({ ids, stands }) => {
          const game = window.__bistro!;
          // Each cell stores the largest square ending here. It grows by one only
          // when the left, upper and diagonal neighbours all win for the same place.
          function measure(cell?: { x: number; y: number }) {
            const { hud, pick } = game.touch!(cell);
            const sizes = Object.fromEntries(ids.map(id => [id, 0]));
            const winners: (string | undefined)[] = [];
            const sides = new Uint16Array(innerWidth);
            for (let y = 0; y < innerHeight; y++) {
              let diagonal = 0, previous: string | undefined;
              for (let x = 0; x < innerWidth; x++) {
                const id = hud.some(b => x + 0.5 >= b.left && x + 0.5 < b.right && y + 0.5 >= b.top && y + 0.5 < b.bottom)
                  ? undefined : pick(x + 0.5, y + 0.5);
                const above = sides[x];
                const same = id && winners[x] === id && winners[x - 1] === id && previous === id;
                sides[x] = id ? 1 + (same ? Math.min(above, sides[x - 1], diagonal) : 0) : 0;
                if (id && sides[x] > sizes[id]) sizes[id] = sides[x];
                diagonal = above;
                previous = winners[x];
                winners[x] = id;
              }
            }
            return sizes;
          }
          const results: Record<string, Record<string, number>> = { start: measure() };
          for (const { name, cell } of stands) {
            // Let the game draw between sweeps so a slow browser doesn't pause the shift.
            await new Promise(requestAnimationFrame);
            results[name] = measure(cell);
          }
          return results;
        }, { ids, stands: frame === 'kitchen' ? stands : [] });
        const smallest = ids.map(id => [id, Math.min(...Object.values(results).map(r => r[id]))] as const);
        console.log(frame, smallest.map(([id, px]) => `${id}=${px}`).join(' '));
        if (frame === 'overview') {
          const small = smallest.filter(([, px]) => px < 28).map(([id]) => id);
          console.log('Overview below 28 px', small.join(', ') || 'none');
          // Such a place opens its zone and starts nothing. A larger one takes the tap, as below.
          for (const id of small.slice(0, 2)) {
            const point = await targetPoint(page, id);
            await page.touchscreen.tap(point.x, point.y);
            await expect.poll(() => page.evaluate(() => window.__bistro!.camera!().framing)).toBe('kitchen');
            expect(await page.evaluate(() => [window.__bistro!.selected, ...window.__bistro!.heroes!().flatMap(({ walk, task }) => [walk, task])])).toEqual([null, null, null, null, null]);
            await page.getByRole('button', { name: 'Огляд' }).tap();
            await cameraSettled(page);
          }
        } else {
          for (const [id, px] of smallest) if (px < minimum) failures.push(`${frame} ${id} ${px}px`);
        }
      }
      expect(failures).toEqual([]);
      const point = await targetPoint(page, 'table-1');
      expect(await page.evaluate(({ x, y }) => window.__bistro!.touch!().pick(x, y), point)).toBe('table-1');
      await page.touchscreen.tap(point.x, point.y);
      await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe('table-1');
    });
  }
}
