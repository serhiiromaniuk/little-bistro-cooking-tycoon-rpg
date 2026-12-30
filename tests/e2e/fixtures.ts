import { project, view } from '../../src/scene/iso';
import { DOOR } from '../../src/scene/street';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import type { CharacterState, GameState } from '../../src/core/state';
import { createGameState } from '../../src/core/state';
import { awaitEggs, awaitToast } from '../unit/waiting';
import { createSnapshot } from '../../src/platform/snapshot';

/** `test` that also fails on console errors, page errors and requests to another origin. */
export const test = base.extend<{ cleanBrowser: void }>({
  cleanBrowser: [
    async ({ context, baseURL }, use) => {
      const origin = new URL(baseURL!).origin;
      const problems: string[] = [];
      const checkOrigin = (url: string) => {
        const target = new URL(url);
        // data: and blob: URLs never leave the browser.
        if (target.protocol === 'data:' || target.protocol === 'blob:') return;
        if (target.protocol === 'ws:') target.protocol = 'http:';
        if (target.protocol === 'wss:') target.protocol = 'https:';
        if (target.origin !== origin) {
          problems.push(`request to another origin: ${url}`);
        }
      };

      context.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
      });
      context.on('weberror', (webError) => {
        problems.push(`page error: ${webError.error().message}`);
      });
      context.on('request', (request) => checkOrigin(request.url()));
      context.on('page', (page) => page.on('websocket', (socket) => checkOrigin(socket.url())));

      await use();

      expect(problems, 'browser problems').toEqual([]);
    },
    { auto: true },
  ],
});

/** WebGL runs in software here and takes over four cores: beside other tests its frames come so late that the game pauses. */
export const alone = (renderer: 'webgl' | 'canvas') => ({ tag: renderer === 'webgl' ? '@timing' : [] });

/** A test of game rules alone, which WebKit would only repeat (playwright.config.ts). */
export const oneEngine = { tag: '@chromium' };

/** Change what the page reports, as switching apps or locking the phone does. */
export function setHidden(page: Page, hidden: boolean) {
  return page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

/** Play through the real skip control before exercising the morning HUD. */
export async function skipComic(page: Page) {
  const comic = page.locator('.comic');
  await comic.getByRole('button', { name: 'Пропустити' }).tap();
  await expect(comic).toHaveCount(0);
}

export async function playMorning(page: Page) {
  await page.getByRole('button', { name: 'Грати', exact: true }).tap();
  await skipComic(page);
}

/** The lane comes after the first draw, so a count of textures or a picture of the room waits for it. */
export async function waitForLane(page: Page, timeout?: number) {
  await expect.poll(() => page.evaluate(() => window.__bistro?.lane?.()), { timeout }).toBe(true);
}

/** The room and the lane as they are seen, in canvas pixels: WebKit's lane lies in the page under the canvas (art.ts `underlay`). */
export function shownRoom(page: Page) {
  return page.evaluateHandle(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.game-area canvas')!, rect = canvas.getBoundingClientRect(), scale = canvas.width / rect.width;
    const shown = document.createElement('canvas');
    shown.width = canvas.width;
    shown.height = canvas.height;
    const ctx = shown.getContext('2d')!, under = document.querySelector<HTMLElement>('.lane-under');
    const fill = (element: HTMLElement) => { ctx.fillStyle = getComputedStyle(element).backgroundColor; ctx.fillRect(0, 0, shown.width, shown.height); };
    if (under) {
      fill(under);
      for (const image of [...under.querySelectorAll('img')].sort((a, b) => Number(a.style.zIndex) - Number(b.style.zIndex))) {
        const { left, top, width, height } = image.getBoundingClientRect();
        ctx.drawImage(image, (left - rect.left) * scale, (top - rect.top) * scale, width * scale, height * scale);
      }
      under.querySelectorAll('div').forEach(fill);
    }
    ctx.drawImage(canvas, 0, 0);
    return shown;
  });
}

/** For fixed crowd pictures, let the sheets decode during the paused restore before the first live draw. */
export async function resumeWithLooks(page: Page, expected: number) {
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.perf?.().guestTextures)).toBe(expected);
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

/** The two sizes of phone and the two sharpnesses a player can set. */
export const screens = [[667, 320], [844, 390]].flatMap(([width, height]) => (['high', 'economy'] as const).map(sharpness => ({ width: width!, height: height!, sharpness })));

/** Sets the phone's size and the sharpness before the game opens. */
export async function setScreen(page: Page, { width, height, sharpness }: (typeof screens)[number]) {
  await page.setViewportSize({ width, height });
  await page.addInitScript(sharpness => localStorage.setItem('little-bistro-graphics', JSON.stringify({ sharpness })), sharpness);
}

/** The height of the backing canvas, which the sharpness sets. */
export const canvasHeight = (page: Page) => page.locator('.game-area canvas').evaluate(canvas => (canvas as HTMLCanvasElement).height);

/** From the title: loads the save, proves it stays at `expected` until resumed, then resumes. */
export async function continueFrom(page: Page, expected: number) {
  const resume = page.getByRole('button', { name: 'Продовжити', exact: true });
  const tick = () => page.evaluate(() => window.__bistro?.session?.().tick);
  await resume.tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  // The dialog is up before the game has loaded and can report its tick.
  await expect.poll(tick).toBe(expected);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__bistro!.session!())).toEqual({ tick: expected, phase: 'morning', paused: true, reasons: ['restored'] });
  await resume.tap();
  await expect.poll(tick).toBeGreaterThan(expected);
  // Far fewer ticks than the time spent away would hold.
  expect(await tick()).toBeLessThan(expected + 20);
}

/** From the title of a saved game: starts over, confirming as a player does. */
export async function startNewGame(page: Page) {
  await page.getByRole('button', { name: 'Нова гра' }).tap();
  await page.getByRole('button', { name: 'Почати заново' }).tap();
  await skipComic(page);
}

type Saved = { saveRevision: number; state: GameState } | undefined;

/** Both stored slots. Call only once the app has opened its database. */
export function savedSlots(page: Page) {
  return page.evaluate(() => new Promise<{ primary: Saved; backup: Saved }>((resolve, reject) => {
    const open = indexedDB.open('little-bistro-save');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const store = open.result.transaction('slots').objectStore('slots');
      const primary = store.get('primary');
      const backup = store.get('backup');
      store.transaction.onerror = () => reject(store.transaction.error);
      store.transaction.oncomplete = () => {
        open.result.close();
        resolve({ primary: primary.result?.value, backup: backup.result?.value });
      };
    };
  }));
}

/** Stores a game to continue from. Call on the title screen, then reload. */
export async function seedSave(page: Page, state: GameState) {
  // A morning fixture starts at the HUD, after the introduction.
  if (state.day === 1 && state.phase === 'morning' && !state.story.learned.includes('intro')) {
    state = { ...state, story: { ...state.story, learned: [...state.story.learned, 'intro'] } };
  }
  // Once the title has read the slot the database has its store; opened earlier, it would be made without one.
  await page.locator('.start-buttons button:enabled').first().waitFor();
  await page.evaluate((value) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('little-bistro-save');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction('slots', 'readwrite');
      transaction.objectStore('slots').put({ slot: 'primary', value });
      // Else a seed the game refuses would quietly fall back to an earlier game.
      transaction.objectStore('slots').delete('backup');
      transaction.onerror = () => reject(transaction.error);
      transaction.oncomplete = () => { open.result.close(); resolve(); };
    };
  }), createSnapshot(state, 1));
}

/** The heroes as the game holds them, without the interpolated feet. */
export function heroes(page: Page): Promise<CharacterState[]> {
  return page.evaluate(() => window.__bistro!.heroes!().map(({ id, cell, walk, task, carrying }) => ({ id, cell, walk, task, carrying })));
}

/** Waits until the camera stands still, so that a screen point read now is still right when tapped. */
export async function cameraSettled(page: Page) {
  await page.waitForFunction(() => window.__bistro?.camera?.().settled);
}

/** Where to tap a target, once the scene has loaded and the camera stands still. */
export async function targetPoint(page: Page, id: string) {
  let point: { x: number; y: number } | null = null;
  await expect.poll(async () => {
    // A slow renderer can pause the game on the way, where no place can be tapped and the camera never settles.
    await resumeAfterGap(page);
    return point = await page.evaluate((id) => window.__bistro?.camera?.().settled && window.__bistro.targetPoint?.(id) || null, id);
  }, { timeout: 15_000 }).not.toBeNull();
  return point!;
}

/** Lets `holdMidSwitch` stop the frame source: held, the game neither updates nor draws. Call before `goto`. */
export function gateFrames(page: Page) {
  return page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      const step: FrameRequestCallback = (time) => {
        if ((window as { held?: boolean }).held) request(step);
        else callback(time);
      };
      return request(step);
    };
  });
}

/**
 * Makes the tap, then holds the frames on the first one drawn on the way to `framing`, where the
 * camera's x is no longer `x`. Release within 500 ms, or the game pauses for the gap.
 */
export async function holdMidSwitch(page: Page, framing: string, x: number, tap: () => Promise<unknown>) {
  await page.evaluate(({ framing, x }) => {
    const watch = () => {
      const camera = window.__bistro!.camera!();
      if (camera.framing === framing && camera.x !== x) Object.assign(window, { held: true });
      else setTimeout(watch);
    };
    watch();
  }, { framing, x });
  await tap();
  // Not `waitForFunction`: it polls on animation frames, which the shut gate holds back.
  await expect.poll(() => page.evaluate(() => (window as { held?: boolean }).held), { intervals: [10] }).toBe(true);
}

export function releaseFrames(page: Page) {
  return page.evaluate(() => { Object.assign(window, { held: false }); });
}

export type At = { x: number; y: number };
/** Pointer ids of the made-up fingers, above any that a browser gives in a test. */
const MADE_UP = 900;

/**
 * Fingers on the glass. Chromium takes real touches through its protocol. Playwright cannot send WebKit a
 * finger that moves, so there the page gets the pointer events that one would make. Call before `goto`.
 */
export async function fingers(page: Page, browserName: string) {
  const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
  if (!cdp) await page.addInitScript(madeUp => {
    const capture = Element.prototype.setPointerCapture;
    // The engine has no pointer to capture for a made-up event.
    Element.prototype.setPointerCapture = function (id) {
      try { capture.call(this, id); } catch (error) { if (id < madeUp) throw error; }
    };
  }, MADE_UP);
  async function send(type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: At[]) {
    if (cdp) return void await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(({ x, y }, id) => ({ x, y, id })) });
    await page.evaluate(({ type, points, madeUp }) => {
      const held = window as unknown as { fingers?: { target: Element; x: number; y: number }[] };
      const down = held.fingers ??= [];
      const fire = (name: string, id: number) => {
        const { target, x, y } = down[id]!;
        target.dispatchEvent(new PointerEvent(name, { pointerId: madeUp + id, pointerType: 'touch', isPrimary: id === 0,
          button: name === 'pointermove' ? -1 : 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      };
      if (type === 'touchStart') {
        for (let id = down.length; id < points.length; id++) {
          const { x, y } = points[id]!;
          down.push({ target: document.elementFromPoint(x, y)!, x, y });
          fire('pointerdown', id);
        }
      } else if (type === 'touchMove') {
        points.forEach((point, id) => { Object.assign(down[id]!, point); fire('pointermove', id); });
      } else {
        down.forEach((_, id) => fire(type === 'touchEnd' ? 'pointerup' : 'pointercancel', id));
        down.length = 0;
      }
    }, { type, points, madeUp: MADE_UP });
  }
  /**
   * Puts a finger down on each point of the first frame, moves them all through the other frames and lifts
   * them, or lets the system take them away.
   */
  return async function gesture(frames: At[][], end: 'touchEnd' | 'touchCancel' = 'touchEnd') {
    const [first, ...rest] = frames as [At[], ...At[][]];
    for (let count = 1; count <= first.length; count++) await send('touchStart', first.slice(0, count));
    let from = first;
    for (const to of rest) {
      for (let step = 1; step <= 3; step++) {
        await send('touchMove', from.map(({ x, y }, id) => ({ x: x + (to[id]!.x - x) * step / 3, y: y + (to[id]!.y - y) * step / 3 })));
      }
      from = to;
    }
    await send(end, []);
  };
}

/** Ticks until an unfinished walk arrives: 3 per cell, less those spent on the current step. */
export const ticksLeft = (walk: NonNullable<CharacterState['walk']>) => walk.path.length * 3 - walk.stepTicks;

/**
 * Overview with hero-2 active and waiting at the cash desk, from where the pass is 7 cells away
 * inside hero-2's own zone: the longest walk an overview tap can order.
 */
export async function prepareDiningWalk(page: Page) {
  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await page.getByRole('button', { name: 'Огляд' }).tap();
  const cashDesk = await targetPoint(page, 'cash-desk');
  await page.touchscreen.tap(cashDesk.x, cashDesk.y);
  await page.waitForFunction(() => {
    const { cell, walk } = window.__bistro!.heroes!()[1]!;
    return !walk && cell.x === 10 && cell.y === 5;
  });
  return { cashDesk: await targetPoint(page, 'cash-desk'), pass: await targetPoint(page, 'pass') };
}

/** Watches a hero from inside the page, from now until there is no walk. */
export function watchArrival(page: Page, index = 0) {
  return page.evaluate((index) => new Promise<{ lastWalking: number; arrived: number; cell: { x: number; y: number } }>((resolve) => {
    let lastWalking = -1;
    const look = () => {
      const { tick } = window.__bistro!.session!();
      const { walk, cell } = window.__bistro!.heroes!()[index]!;
      if (!walk) return resolve({ lastWalking, arrived: tick, cell });
      lastWalking = tick;
      requestAnimationFrame(look);
    };
    look();
  }), index);
}

export { expect };

/** Back to the title. The night and a game that is paused already, also by a gap on a loaded machine, show «Назад». */
export async function leaveShift(page: Page) {
  // The next frame can pause the game while Playwright waits for the button to settle.
  await page.locator('.game-screen:not(:has(.back-button)) .pause-button, .back-button').tap();
  if (await page.locator('.game-screen').isVisible()) await page.getByRole('button', { name: 'Назад', exact: true }).tap();
}

/** Continue a seeded save through the same title and pause controls used by a player. */
export async function startSeeded(page: Page, acceptedOrder: boolean | 'toast' = false, playFirst = false) {
  await page.goto('/?renderer=canvas');
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  if (playFirst) {
    await playMorning(page);
    await leaveShift(page);
    await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  }
  const state = createGameState(0);
  // Both orders still need collection.
  if (acceptedOrder === 'toast') awaitToast(state);
  else if (acceptedOrder) awaitEggs(state);
  else state.tick = 599; // One tick before service draws its actual guest plan.
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

/** A slow renderer can pause a shift between two actions. Go on as a player would. */
export async function resumeAfterGap(page: Page) {
  if (await page.evaluate(() => window.__bistro?.session?.().reasons.join() === 'unexpected-gap'))
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

/** Advance the real game clock in small steps while waiting for an observed value. */
export function advanceUntil<T>(page: Page, read: () => Promise<T>) {
  return expect.poll(async () => {
    // Right after a reload the scene may still be loading.
    await page.waitForFunction(() => window.__bistro?.session);
    await resumeAfterGap(page);
    const value = await read();
    await page.evaluate(() => window.__bistro!.advanceFrames!(10));
    return value;
  }, { timeout: 30_000, intervals: [10] });
}

/** Collect by tapping the source and wait through both stops when needed. */
export async function collect(page: Page, source = 'fridge') {
  const point = await targetPoint(page, source);
  await page.touchscreen.tap(point.x, point.y);
  await advanceUntil(page, async () => {
    const lev = (await heroes(page))[0]!;
    return !lev.task && lev.carrying?.stepsDone === 1;
  }).toBe(true);
}

/** The marks the room shows now, by the names of their pictures. */
export const signals = (page: Page) => page.evaluate(() => window.__bistro!.roomSignals?.().shown ?? []);

type Rect = { left: number; top: number; right: number; bottom: number };
export const apart = (a: Rect, b: Rect) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

/** The ticket of an order of this dish. The card shows its picture, so the name is in its label. */
export const ticketOf = (page: Page, dish: string) => page.locator(`.ticket[aria-label^="${dish}"]`);

/** The counter and the sink stay clear of the orders on the screen. */
export async function placesClearOfTickets(page: Page) {
  await cameraSettled(page);
  const { places, tickets } = await page.evaluate(() => ({
    places: ['counter', 'sink'].map(id => window.__bistro!.targetRect!(id)!),
    // The cards, not the list: the room shows beside the narrow ones.
    tickets: [...document.querySelectorAll('.ticket, .ticket-more')].map(card => { const { left, top, right, bottom } = card.getBoundingClientRect(); return { left, top, right, bottom }; }),
  }));
  for (const place of places) for (const ticket of tickets) expect(apart(place, ticket), JSON.stringify([place, ticket])).toBe(true);
}

/** Pictures of a night screen at both phone sizes, with `shown` in view and nothing off the side. */
export async function bothSizes(page: Page, shown: Locator, name: string): Promise<void> {
  for (const [width, height] of [[667, 320], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await shown.evaluate(element => element.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: test.info().outputPath(`${name}-${width}.png`) });
    expect(await page.locator('.night-body').evaluate(body => body.scrollWidth - body.clientWidth)).toBe(0);
  }
}

/** The largest square won by each place, using the actual tap rule and HUD for this frame. */
export async function touchSquares(page: Page, ids: string[], stands: { name: string; cell: { x: number; y: number } }[] = [], raw = false) {
  return page.evaluate(async ({ ids, stands, raw }) => {
    const game = window.__bistro!;
    // Each cell stores the largest square ending here. It grows by one only
    // when the left, upper and diagonal neighbours all win for the same place.
    async function measure(cell?: { x: number; y: number }) {
      const view = game.touch!(cell);
      const { hud } = view;
      const pick = raw ? view.rawPick : view.pick;
      const sizes = Object.fromEntries(ids.map(id => [id, 0]));
      const winners: (string | undefined)[] = [];
      const sides = new Uint16Array(innerWidth);
      for (let y = 0; y < innerHeight; y++) {
        // Keep the frozen picker, but allow a frame between strips on slower browsers.
        if (y && y % 64 === 0) await new Promise(requestAnimationFrame);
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
    const results: Record<string, Record<string, number>> = { start: await measure() };
    for (const { name, cell } of stands) {
      // Let the game draw between sweeps so a slow browser doesn't pause the shift.
      await new Promise(requestAnimationFrame);
      results[name] = await measure(cell);
    }
    return results;
  }, { ids, stands, raw });
}

/** The middle of the door's threshold in the world. */
export const threshold = project(DOOR, view);
export type Footstep = { x: number; y: number; door: string };
/** Records, frame by frame from now on, where this guest's feet are and how the door's leaf stands. */
export function traceGuest(page: Page, id: string) {
  return page.evaluate(id => {
    const steps: Footstep[] = [];
    const tracing = window as unknown as { footsteps?: Footstep[] };
    tracing.footsteps = steps;
    const watch = () => {
      // A later trace takes over.
      if (tracing.footsteps !== steps) return;
      const at = window.__bistro?.spritePosition?.(id);
      if (at) steps.push({ ...at, door: window.__bistro!.door!() });
      requestAnimationFrame(watch);
    };
    watch();
  }, id);
}
/** Counts, frame by frame from now on, how often this person is drawn over the bistro's name. */
export function watchName(page: Page, id: string) {
  return page.evaluate(id => {
    const seen = { frames: 0, over: 0 };
    (window as unknown as { nameSeen: typeof seen }).nameSeen = seen;
    const watch = () => {
      const person = window.__bistro?.targetRect?.(id), name = window.__bistro?.signs?.().name;
      if (person && name) {
        seen.frames++;
        if (person.left < name.right && name.left < person.right && person.top < name.bottom && name.top < person.bottom) seen.over++;
      }
      requestAnimationFrame(watch);
    };
    watch();
  }, id);
}
export const nameSeen = (page: Page) => page.evaluate(() => (window as unknown as { nameSeen: { frames: number; over: number } }).nameSeen);
export const footsteps = (page: Page) => page.evaluate(() => (window as unknown as { footsteps: Footstep[] }).footsteps);
export const atThreshold = ({ x, y }: { x: number; y: number }) => Math.hypot(x - threshold.x, y - threshold.y) < 8;
/** Below the step is the lane, and well above it the hall. */
const outside = ({ y }: Footstep) => y > threshold.y + 8, inside = ({ y }: Footstep) => y < threshold.y - 40;
/** The feet went over the threshold this way, and the door stood wide open while they were on it. */
export function expectThrough(steps: readonly Footstep[], way: 'in' | 'out') {
  const on = steps.findIndex(atThreshold);
  expect(on, `feet on the threshold going ${way}`).toBeGreaterThan(-1);
  expect(steps.slice(0, on).some(way === 'in' ? outside : inside), `before the threshold going ${way}`).toBe(true);
  expect(steps.slice(on).some(way === 'in' ? inside : outside), `after the threshold going ${way}`).toBe(true);
  for (const step of steps.filter(atThreshold)) expect(step.door).toBe('entrance-leaf-4');
}
