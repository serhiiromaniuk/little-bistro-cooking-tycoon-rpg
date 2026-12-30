import type { Page } from '@playwright/test';
import { cameraSettled, leaveShift, alone, expect, prepareDiningWalk, startNewGame, targetPoint, test, playMorning, oneEngine } from './fixtures';

/** Replace rAF with a source of the given rate: 120 Hz like a Pixel screen, 60 Hz like an iPhone 14 Plus. */
function simulateScreen(hz: number) {
  const period = 1000 / hz;
  let queue = new Map<number, FrameRequestCallback>();
  let lastId = 0;
  let due = performance.now() + period;
  const frame = () => {
    const now = performance.now();
    // Like vsync, callbacks get evenly spaced timestamps, not the moment the timer happened to fire.
    // The schedule is absolute, so timer lateness does not lower the rate.
    const timestamp = due;
    due += period;
    if (now - due > 100) due = now + period;
    setTimeout(frame, Math.max(0, due - now));
    const batch = queue;
    queue = new Map();
    for (const callback of batch.values()) callback(timestamp);
  };
  window.requestAnimationFrame = (callback) => { queue.set(++lastId, callback); return lastId; };
  window.cancelAnimationFrame = (id) => { queue.delete(id); };
  setTimeout(frame, period);
}

/** A second call leaves the first game, so that it is surely saved, and starts a new one. */
async function play(page: Page, query: string) {
  const again = await page.locator('.game-screen').count() > 0;
  if (again) {
    await leaveShift(page);
    await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
  }
  await page.goto(`/${query}`);
  if (again) await startNewGame(page);
  else await playMorning(page);
  // Skip the loop's start-up frames before measuring.
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws ?? 0), { timeout: 20_000 }).toBeGreaterThan(30);
}

/** One walk of hero-2 to a tapped point, with rates and speed read from the drawn sprite. */
async function measureLeg(page: Page, point: { x: number; y: number }) {
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForFunction(() => window.__bistro!.heroes!()[1]!.walk);
  const leg = await page.evaluate(() => new Promise<{ draws: number; callbacks: number; cells: number; seconds: number }>((resolve) => {
    const sample = () => {
      const { walk } = window.__bistro!.heroes!()[1]!;
      const sprite = window.__bistro!.spritePosition!('hero-2')!;
      // Undo the projection of the scene to get the drawn feet in cells.
      const across = (sprite.x - 400) / 32, down = (sprite.y - 105) / 16;
      const next = walk?.path[0];
      const left = next ? walk.path.length - 1 + Math.abs(next.x - (down + across) / 2) + Math.abs(next.y - (down - across) / 2) : 0;
      return { time: performance.now(), left, ...window.__bistro!.loopCounts!() };
    };
    const first = sample();
    let last = first;
    const timer = setInterval(() => {
      const now = sample();
      // Stop within the last cell, while the hero is still surely moving.
      if (now.left >= 1) { last = now; return; }
      clearInterval(timer);
      resolve({ draws: last.draws - first.draws, callbacks: last.callbacks - first.callbacks, cells: first.left - last.left, seconds: (last.time - first.time) / 1000 });
    }, 50);
  }));
  await page.waitForFunction(() => !window.__bistro!.heroes!()[1]!.walk);
  return leg;
}

/** Rates and walking speed in cells per second over two walks: to the pass and back. */
async function measureWalk(page: Page) {
  const { cashDesk, pass } = await prepareDiningWalk(page);
  const legs = [await measureLeg(page, pass), await measureLeg(page, cashDesk)];
  const sum = (key: keyof typeof legs[number]) => legs[0]![key] + legs[1]![key];
  const seconds = sum('seconds');
  return { draws: sum('draws') / seconds, callbacks: sum('callbacks') / seconds, speed: sum('cells') / seconds, seconds };
}

for (const hz of [120, 60]) {
  test(`a ${hz} Hz screen gets 60 or 30 real draws and a hero walks as fast at either cap`, { tag: '@timing' }, async ({ page }) => {
    await page.addInitScript(simulateScreen, hz);
    const speeds = [];
    for (const fps of [60, 30]) {
      await play(page, `?fps=${fps}&renderer=canvas`);
      const result = await measureWalk(page);
      test.info().annotations.push({ type: `walk, cap ${fps}`, description: JSON.stringify(result) });
      expect(result.callbacks).toBeGreaterThan(hz * 0.9);
      expect(result.callbacks).toBeLessThan(hz * 1.1);
      expect(result.draws).toBeGreaterThan(fps * 0.9);
      expect(result.draws).toBeLessThan(fps * 1.1);
      expect(result.seconds).toBeGreaterThan(2);
      speeds.push(result.speed);
    }
    // 3 ticks of 100 ms per cell.
    for (const speed of speeds) expect(Math.abs(speed - 10 / 3)).toBeLessThan(0.2);
    expect(Math.abs(speeds[0]! - speeds[1]!)).toBeLessThan(0.15);
  });
}

test.describe('on a DPR 3 screen', () => {
  test.use({ deviceScaleFactor: 3 });

  for (const renderer of ['webgl', 'canvas'] as const) {
    test(`${renderer} keeps the profile canvas size and the same framing`, alone(renderer), async ({ page }) => {
      const points = [];
      for (const [query, width, height] of [['', 1948, 900], ['&size=1280x720', 1280, 720], ['&size=960x540', 960, 540]] as const) {
        await play(page, `?renderer=${renderer}${query}`);
        expect(await page.evaluate(() => devicePixelRatio)).toBe(3);
        const canvas = page.locator('canvas');
        expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([width, height]);
        await page.getByRole('button', { name: 'Міра, готова' }).tap();
        await page.getByRole('button', { name: 'Огляд' }).tap();
        const point = await targetPoint(page, 'table-2');
        await page.touchscreen.tap(point.x, point.y);
        await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe('table-2');
        if (query) points.push(point);
        else {
          // Economy changes the backing pixels while keeping this phone's aspect ratio.
          await page.getByRole('button', { name: 'Пауза' }).tap();
          await page.getByRole('button', { name: 'Графіка' }).tap();
          await page.getByLabel('Чіткість').selectOption('economy');
          await page.getByRole('button', { name: 'Продовжити' }).tap();
          await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([1558, 720]);
          const economy = await targetPoint(page, 'table-2');
          expect(Math.abs(economy.x - point.x)).toBeLessThan(1);
          expect(Math.abs(economy.y - point.y)).toBeLessThan(1);
        }
        await test.info().attach(`${renderer}-${width}`, { body: await page.screenshot(), contentType: 'image/png' });
      }
      // The two 16:9 trials letterbox on this phone and share their own framing.
      expect(Math.abs(points[0]!.x - points[1]!.x)).toBeLessThan(1);
      expect(Math.abs(points[0]!.y - points[1]!.y)).toBeLessThan(1);
    });
  }
});

// Only Chromium keeps a lane for a resting camera (art.ts).
test('a resting camera shows the lane as a moving one does', oneEngine, async ({ page }) => {
  await play(page, '?renderer=canvas');
  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await cameraSettled(page);
  const rests = () => page.evaluate(() => window.__bistro!.laneRests!());
  await expect.poll(rests).toBe(true);
  // Lawn and roofs left of the room, where nothing but the lane is drawn (sky.spec.ts).
  const lawn = () => page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.game-area canvas')!, scale = canvas.width / canvas.getBoundingClientRect().width;
    return Array.from(canvas.getContext('2d')!.getImageData(2 * scale, 215 * scale, 40 * scale, 40 * scale).data);
  });
  const rested = await lawn();
  // A move too small to see, and the two frames after it.
  const moving = await page.evaluate(() => new Promise<boolean>(resolve => {
    const { zoom, x, y } = window.__bistro!.camera!(), height = document.querySelector('canvas')!.height;
    window.__bistro!.setCamera!(zoom * 540 / height, x - 480 + 1e-6, y - 270);
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.__bistro!.laneRests!())));
  }));
  expect(moving).toBe(false);
  const drawn = await lawn();
  expect(Math.max(...drawn.map((value, i) => Math.abs(value - rested[i]!)))).toBeLessThanOrEqual(3);
  expect(new Set(drawn).size).toBeGreaterThan(20);
  await expect.poll(rests).toBe(true);
});

test('sharpness changes the automatic canvas and survives a reload', async ({ page }) => {
  await play(page, '?renderer=canvas');
  const canvas = page.locator('canvas');
  const size = () => canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height]);
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await page.getByRole('button', { name: 'Графіка' }).tap();
  const sharpness = page.getByLabel('Чіткість');
  await expect(sharpness).toHaveValue('high');
  await sharpness.selectOption('economy');
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(size).toEqual([1558, 720]);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Графіка' }).tap();
  await expect(sharpness).toHaveValue('economy');
  await expect.poll(size).toEqual([1558, 720]);
  await sharpness.selectOption('high');
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(size).toEqual([1948, 900]);
});

test.describe('normal build', () => {
  test.use({ baseURL: `http://127.0.0.1:${process.env.E2E_PORT ?? 4317}`, deviceScaleFactor: 3 });

  test('ignores the profile query', async ({ page }) => {
    await page.goto('/?size=1280x720&fps=30');
    await playMorning(page);
    await expect.poll(() => page.locator('canvas').evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([1948, 900]);
  });
});
