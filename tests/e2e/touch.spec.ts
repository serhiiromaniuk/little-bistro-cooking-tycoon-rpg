import { isShared } from '../../src/content/heroes';
import type { Locator, Page } from '@playwright/test';
import { lookOf } from '../../src/content/looks';
import { roomOf } from '../../src/core/room';
import { createGameState, type GameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';
import { advanceUntil, apart, cameraSettled, expect, fingers, resumeWithLooks, screens, seedSave, setScreen, targetPoint, test, touchSquares, type At } from './fixtures';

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
      await expect(page.locator('.ticket')).toHaveCount(Math.min(state.guests.length, 3));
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
        const results = await touchSquares(page, ids, frame === 'kitchen' ? stands : []);
        if (frame === 'kitchen') {
          const drainer = await touchSquares(page, ['drainer'], [{ name: 'Lev 1,4', cell: { x: 1, y: 4 } }], true);
          console.log('drainer with Lev at 1,4', drainer['Lev 1,4'].drainer);
          expect(drainer['Lev 1,4'].drainer).toBeGreaterThanOrEqual(minimum);
        }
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

// T63: a finger that moves, or that the system takes away, gives no order; a finger that taps still does.

/**
 * The view as the player sees it, with the zoom in CSS px: a slow run lowers the canvas's resolution on the way,
 * which changes the camera's own number while the picture stays.
 */
const view63 = (page: Page) => page.evaluate(() => {
  const { x, y, zoom, framing } = window.__bistro!.camera!(), canvas = document.querySelector<HTMLCanvasElement>('.game-area canvas')!;
  const round = (value: number) => Math.round(value * 1e6) / 1e6;
  return { x: round(x), y: round(y), zoom: round(zoom * canvas.getBoundingClientRect().height / canvas.height), framing };
});

/** All that a tap can change. */
async function orders(page: Page) {
  return {
    ...await page.evaluate(() => ({
      tapped: window.__bistro!.selected ?? null,
      heroes: window.__bistro!.heroes!().map(({ walk, task, carrying }) => ({ walk, task, carrying })),
    })),
    active: await page.locator('.hero > button[aria-pressed="true"]').getAttribute('aria-label').then(label => label!.split(',')[0]),
    asked: await page.locator('.switch-prompt, .task-panel, .prep-panel, .repair-panel, [role="dialog"]').count(),
  };
}
const nothing = { tapped: null, heroes: [{ walk: null, task: null, carrying: null }, { walk: null, task: null, carrying: null }], active: 'Лев', asked: 0 };

/** A shift with a guest of table 1 waiting for eggs, both heroes idle and no one else to come. */
function quietShift(built: string[]) {
  const state = createGameState(3);
  Object.assign(state, { day: 8, tick: 1000, phase: 'service', phaseStartTick: 1000, arrivals: [], built,
    story: { learned: ['larger-hall'], opened: [], hints: false } });
  state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
  return awaitEggs(state);
}

async function open(page: Page, state: GameState) {
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  await cameraSettled(page);
}

const onRoom = (page: Page, at: At) => page.evaluate(({ x, y }) => document.elementFromPoint(x, y) === document.querySelector('.game-area canvas'), at);
const names = ['station', 'guest', 'hero'] as const;

/** Where a pointer lands on each of the three, after `drag` has brought it near the middle of the screen. */
function reach(page: Page, { width, height }: { width: number; height: number }, state: GameState, drag: (from: At, dx: number, dy: number) => Promise<void>) {
  /** Until the room's edge stops it. */
  async function bring(id: string) {
    for (let i = 0; i < 6; i++) {
      const box = (await page.evaluate(id => window.__bistro!.targetRect!(id), id))!;
      const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));
      const dx = clamp(width * 0.55 - (box.left + box.right) / 2, width * 0.3), dy = clamp(height * 0.5 - (box.top + box.bottom) / 2, height * 0.3);
      if (Math.hypot(dx, dy) < 12) return;
      const before = await view63(page);
      await drag({ x: width * 0.55 - dx / 2, y: height * 0.5 - dy / 2 }, dx, dy);
      if (JSON.stringify(await view63(page)) === JSON.stringify(before)) return;
    }
  }
  /** On the place itself, or for the guest on the body over their table. */
  return async function on(name: (typeof names)[number]) {
    const id = { station: 'fridge', guest: state.guests[0]!.id, hero: 'hero-2' }[name];
    await bring(id);
    if (name !== 'guest') return targetPoint(page, id);
    const box = (await page.evaluate(id => window.__bistro!.targetRect!(id), id))!;
    const at = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
    expect(await page.evaluate(({ x, y }) => window.__bistro!.touch!().pick(x, y), at), `the guest at ${JSON.stringify(at)}`).toBe('table-1');
    expect(await onRoom(page, at), 'the guest is under the HUD').toBe(true);
    return at;
  };
}

/** A tap or a click on each takes its usual effect where the model is now seen. */
async function eachTakes(page: Page, on: ReturnType<typeof reach>, press: (at: At) => Promise<void>, why: string) {
  await press(await on('guest'));
  // The guest's table is Mira's work: Lev is offered the switch and nobody walks.
  await expect(page.locator('.switch-prompt'), why).toBeVisible();
  expect(await page.evaluate(() => [window.__bistro!.selected, ...window.__bistro!.heroes!().map(hero => hero.walk)]), why).toEqual(['table-1', null, null]);
  await press(await on('station'));
  await expect.poll(() => page.evaluate(() => window.__bistro!.heroes!()[0]!.walk?.targetId), { message: why }).toBe('fridge');
  await press(await on('hero'));
  await expect(page.getByRole('button', { name: /^Міра,/ }), why).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await view63(page)).framing, { message: why }).toBe('dining');
}

/** The finger gestures on a room of one screen. */
async function room(page: Page, browserName: string, width: number, height: number) {
  const gesture = await fingers(page, browserName);
  const middle = { x: width * 0.5, y: height * 0.5 };
  /** Two fingers about a point, the middle of the screen if none is given, move from this far apart to that far. */
  const pinch = (from: number, to: number, at = middle) => gesture([from, to].map(apart => [{ x: at.x - apart / 2, y: at.y }, { x: at.x + apart / 2, y: at.y }]));
  const drag = (from: At, dx: number, dy: number, end?: 'touchCancel') => gesture([[from], [{ x: from.x + dx, y: from.y + dy }]], end);

  const known: Partial<Record<'min' | 'middle' | 'max', number>> = {};
  /** Pinches to the smallest, the largest or the middle zoom. */
  async function zoomTo(level: 'min' | 'middle' | 'max'): Promise<number> {
    const now = (await view63(page)).zoom;
    if (known[level] && Math.abs(now / known[level] - 1) < 0.02) return now;
    if (level === 'middle') {
      const min = known.min ?? await zoomTo('min'), max = await zoomTo('max');
      await pinch(240, 240 * Math.sqrt(min / max));
    } else await (level === 'min' ? pinch(240, 30) : pinch(30, 240));
    return known[level] = (await view63(page)).zoom;
  }

  return { gesture, pinch, drag, zoomTo };
}

for (const screen of screens) {
  const { width, height, sharpness } = screen;
  test(`${width}×${height} ${sharpness}: drags, pinches and lost fingers order nothing, and a tap works at every zoom`, async ({ page, browserName }, info) => {
    test.setTimeout(150_000);
    await setScreen(page, screen);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    const state = quietShift(['larger-hall', 'terrace']);
    const { gesture, pinch, drag, zoomTo } = await room(page, browserName, width, height);
    const on = reach(page, screen, state, drag);

    const zooms: number[] = [];
    for (const level of ['min', 'middle', 'max'] as const) {
      await open(page, state);
      for (const name of names) {
        const why = `${level}: ${name}`;
        await zoomTo(level);
        let at = await on(name);
        const before = await view63(page);
        await drag(at, 60, 30);
        const dragged = await view63(page);
        await drag(await on(name), -60, -30);
        // At the smallest zoom the whole floor is in view, and the view stays in its middle.
        if (level !== 'min') expect([dragged, await view63(page)].some(view => view.x !== before.x || view.y !== before.y), `${why} drag`).toBe(true);
        expect(await orders(page), `${why} drag`).toEqual(nothing);
        // Out and back to where it began is still a drag.
        at = await on(name);
        await gesture([[at], [{ x: at.x + 40, y: at.y }], [at]]);
        expect(await orders(page), `${why} drag and return`).toEqual(nothing);

        at = await on(name);
        const other = { x: at.x + (at.x > width / 2 ? -70 : 70), y: at.y };
        expect(await onRoom(page, other), `${why}: the second finger`).toBe(true);
        const wider = level === 'max' ? 30 : 110;
        const zoom = (await view63(page)).zoom;
        await gesture([[at, other], [at, { x: at.x + Math.sign(other.x - at.x) * wider, y: at.y }]]);
        const pinched = (await view63(page)).zoom;
        if (level === 'max') expect(pinched, `${why} pinch`).toBeLessThan(zoom);
        else expect(pinched, `${why} pinch`).toBeGreaterThan(zoom);
        expect(await orders(page), `${why} pinch`).toEqual(nothing);
        // Two fingers that only rest and lift are no tap either.
        await zoomTo(level);
        at = await on(name);
        await gesture([[at, { x: at.x + (at.x > width / 2 ? -70 : 70), y: at.y }]]);
        expect(await orders(page), `${why} two fingers`).toEqual(nothing);

        await gesture([[await on(name)]], 'touchCancel');
        expect(await orders(page), `${why} cancelled press`).toEqual(nothing);
        await drag(await on(name), 50, 20, 'touchCancel');
        expect(await orders(page), `${why} cancelled drag`).toEqual(nothing);
      }

      // Each model still takes a tap where it is now seen.
      zooms.push(await zoomTo(level));
      await on('guest');
      await cameraSettled(page);
      // The heroes' talk lies over the top of the room; the order of the guest moves out from under it.
      const { talk, order } = await page.evaluate(id => ({ talk: document.querySelector('.toast-story > .story-lines')?.getBoundingClientRect().toJSON() as DOMRect | undefined,
        order: window.__bistro!.roomSignals!().boxes[`guest-${id}`]! }), state.guests[0]!.id);
      if (talk) expect(apart(order, talk), `${level}: the order under the talk`).toBe(true);
      await page.screenshot({ path: info.outputPath(`${level}.png`) });
      await eachTakes(page, on, at => page.touchscreen.tap(at.x, at.y), level);
    }
    const [min, middle, max] = zooms as [number, number, number];
    expect(min).toBeLessThan(middle);
    expect(middle).toBeLessThan(max);
  });
}

for (const [width, height] of [[667, 320], [844, 390]] as const) {
  test(`${width}×${height}: the HUD keeps its touches, a portrait resets the view and strokes are not drags`, async ({ page, browserName }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    const state = quietShift(['larger-hall', 'terrace']);
    state.wares.plate.dirty = 2;
    state.wares.plate.clean -= 2;
    const { pinch, drag } = await room(page, browserName, width, height);
    await open(page, state);
    const centre = async (selector: Locator) => {
      const box = (await selector.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const lev = page.getByRole('button', { name: /^Лев,/ }), mira = page.getByRole('button', { name: /^Міра,/ });
    const overview = page.getByRole('button', { name: 'Огляд' }), ticket = page.locator('.ticket').first();
    // The view a portrait gives: the one held since loading may be an older fit that still clears the HUD.
    await lev.tap();
    await cameraSettled(page);
    const fitted = await view63(page);

    // A finger that starts on the HUD stays with it, even when it moves over the room.
    for (const control of [ticket, mira, overview]) {
      const at = await centre(control);
      await drag(at, width / 2 - at.x, height / 2 - at.y);
      expect(await view63(page)).toEqual(fitted);
      expect(await orders(page)).toEqual(nothing);
    }
    // One that starts on the room keeps it, and presses nothing that it is lifted over.
    for (const control of [page.locator('.pause-button'), mira, overview]) {
      const to = await centre(control), from = { x: width / 2, y: height / 2 };
      await drag(from, to.x - from.x, to.y - from.y);
      expect(await orders(page)).toEqual(nothing);
    }
    expect(await view63(page)).not.toEqual(fitted);

    // Either portrait returns to its zone, the active one too, and «Огляд» goes there and back.
    const free = async () => { await pinch(60, 180); expect(await view63(page)).not.toEqual(fitted); };
    await free();
    await lev.tap();
    await expect.poll(() => view63(page)).toEqual(fitted);
    await free();
    await mira.tap();
    await expect.poll(async () => (await view63(page)).framing).toBe('dining');
    await free();
    await lev.tap();
    await expect.poll(() => view63(page)).toEqual(fitted);
    await free();
    await overview.tap();
    await expect.poll(async () => (await view63(page)).framing).toBe('overview');
    await free();
    await overview.tap();
    await expect.poll(() => view63(page)).toEqual(fitted);
    expect(await orders(page)).toEqual(nothing);

    // Washing by hand: a stroke on the pad works and leaves the view; a drag of the room leaves the work.
    await free();
    const sink = await targetPoint(page, 'sink');
    await page.touchscreen.tap(sink.x, sink.y);
    await advanceUntil(page, () => page.locator('.task-panel').isVisible()).toBe(true);
    await cameraSettled(page);
    // Washing goes on by itself; `boosted` counts only what strokes have added to it.
    const work = () => page.evaluate(() => window.__bistro!.heroes!()[0]!.task!);
    const added = async () => (await work()).boosted;
    const still = await view63(page);
    const pad = await centre(page.locator('.task-pad'));
    await drag({ x: pad.x - 50, y: pad.y }, 100, 0);
    await expect.poll(added).toBeGreaterThan(0);
    expect(await view63(page)).toEqual(still);
    // A stroke's effect runs on for a few ticks.
    await expect.poll(async () => (await work()).boostTicks).toBe(0);
    const stroked = await added();
    await drag({ x: width * 0.4, y: height * 0.5 }, 60, 30);
    await pinch(80, 160, { x: width * 0.4, y: height * 0.5 });
    expect(await view63(page)).not.toEqual(still);
    expect(await added()).toBe(stroked);
    await expect(page.locator('.task-panel')).toBeVisible();
    // And the pad still takes the next stroke.
    await drag({ x: pad.x - 50, y: pad.y }, 100, 0);
    await expect.poll(added).toBeGreaterThan(stroked);
  });
}

test.describe('with a mouse', () => {
  // Playwright's phone WebKit cannot turn a wheel.
  test.use({ isMobile: false });
  for (const [width, height] of [[667, 320], [844, 390]] as const) {
    test(`${width}×${height}: a mouse drag and the wheel order nothing, and a click works at every zoom`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
      const state = quietShift(['larger-hall', 'terrace']);
      const drawn = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const drag = async (from: At, dx: number, dy: number, back = false) => {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(from.x + dx, from.y + dy, { steps: 3 });
        if (back) await page.mouse.move(from.x, from.y, { steps: 3 });
        await page.mouse.up();
      };
      /** Turns the wheel over a point; a positive turn zooms out. */
      const wheel = async (at: At, turn: number) => {
        await page.mouse.move(at.x, at.y);
        for (let left = turn; Math.abs(left) > 0.5; left -= Math.max(-500, Math.min(500, left))) await page.mouse.wheel(0, Math.max(-500, Math.min(500, left)));
        await drawn();
      };
      const on = reach(page, { width, height }, state, drag);
      const middle = { x: width / 2, y: height / 2 };
      /** The wheel's own measure: a turn of 1 zooms by e^-0.002. */
      const zoomTo = async (zoom: number) => wheel(middle, -Math.log(zoom / (await view63(page)).zoom) / 0.002);

      await open(page, state);
      await wheel(middle, 2000);
      const min = (await view63(page)).zoom;
      await wheel(middle, -2000);
      const max = (await view63(page)).zoom;
      expect(max).toBeGreaterThan(min * 1.5);

      for (const [level, zoom] of [['min', min], ['middle', Math.sqrt(min * max)], ['max', max]] as const) {
        await open(page, state);
        for (const name of names) {
          const why = `${level}: ${name}`;
          await zoomTo(zoom);
          expect((await view63(page)).zoom, why).toBeCloseTo(zoom, 2);
          const before = await view63(page);
          await drag(await on(name), 60, 30);
          const dragged = await view63(page);
          await drag(await on(name), -60, -30);
          if (level !== 'min') expect([dragged, await view63(page)].some(view => view.x !== before.x || view.y !== before.y), `${why} drag`).toBe(true);
          await drag(await on(name), 40, 0, true);
          expect(await orders(page), `${why} drag`).toEqual(nothing);
          await wheel(await on(name), level === 'max' ? 200 : -200);
          expect((await view63(page)).zoom, `${why} wheel`).not.toBeCloseTo(zoom, 2);
          expect(await orders(page), `${why} wheel`).toEqual(nothing);
        }
        await zoomTo(zoom);
        await eachTakes(page, on, at => page.mouse.click(at.x, at.y), level);
      }

      // The wheel over the HUD leaves the room alone.
      const held = await view63(page), ticket = (await page.locator('.ticket').first().boundingBox())!;
      await wheel({ x: ticket.x + ticket.width / 2, y: ticket.y + ticket.height / 2 }, 300);
      expect(await view63(page)).toEqual(held);
    });
  }
});
