import type { Page } from '@playwright/test';
import { expect, prepareDiningWalk, startNewGame, targetPoint, test } from './fixtures';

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
    await page.getByRole('button', { name: 'Назад' }).tap();
    await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
  }
  await page.goto(`/${query}`);
  if (again) await startNewGame(page);
  else await page.getByRole('button', { name: 'Грати' }).tap();
  // Skip the loop's start-up frames before measuring.
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws ?? 0)).toBeGreaterThan(30);
}

/** Loop rates and the walking speed of a hero, per second, over three seconds. */
async function measure(page: Page) {
  const { draws, callbacks, samples } = await page.evaluate(() => new Promise<{ draws: number; callbacks: number; samples: { time: number; x: number; y: number }[] }>((resolve) => {
    const counts = () => window.__bistro!.loopCounts!();
    const sample = () => ({ time: performance.now(), ...window.__bistro!.spritePosition!('hero-1')! });
    const first = counts(), samples = [sample()];
    const timer = setInterval(() => {
      samples.push(sample());
      const seconds = (samples.at(-1)!.time - samples[0]!.time) / 1000;
      if (seconds < 3) return;
      clearInterval(timer);
      const last = counts();
      resolve({ draws: (last.draws - first.draws) / seconds, callbacks: (last.callbacks - first.callbacks) / seconds, samples });
    }, 100);
  }));
  // The hero turns back at each waypoint; a sample next to a turn covers less than the path walked.
  const steps = samples.slice(1).map((to, i) => ({ dx: to.x - samples[i]!.x, dy: to.y - samples[i]!.y, ms: to.time - samples[i]!.time }));
  const straight = steps.filter((step, i) => [steps[i - 1], steps[i + 1]].every(other => !other || Math.sign(other.dx) === Math.sign(step.dx)));
  const path = straight.reduce((sum, step) => sum + Math.hypot(step.dx, step.dy), 0);
  return { draws, callbacks, distance: path / straight.reduce((sum, step) => sum + step.ms / 1000, 0) };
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
  test(`a ${hz} Hz screen: a hero walks as fast at either render cap`, { tag: '@timing' }, async ({ page }) => {
    await page.addInitScript(simulateScreen, hz);
    const speeds = [];
    for (const fps of [60, 30]) {
      await play(page, `?fps=${fps}&renderer=canvas`);
      const result = await measureWalk(page);
      test.info().annotations.push({ type: `walk, cap ${fps}`, description: JSON.stringify(result) });
      test.skip(!!process.env.CI && result.callbacks <= hz * 0.9, `runner reached only ${result.callbacks.toFixed(0)} of ${hz} Hz`);
      expect(result.draws).toBeGreaterThan(fps * 0.9);
      expect(result.draws).toBeLessThan(fps * 1.1);
      expect(result.seconds).toBeGreaterThan(2);
      speeds.push(result.speed);
    }
    // 3 ticks of 100 ms per cell.
    for (const speed of speeds) expect(Math.abs(speed - 10 / 3)).toBeLessThan(0.2);
    expect(Math.abs(speeds[0]! - speeds[1]!)).toBeLessThan(0.15);
  });

  test(`a ${hz} Hz screen gets 60 or 30 real draws without changing walking speed`, { tag: '@timing' }, async ({ page }) => {
    await page.addInitScript(simulateScreen, hz);
    const results = [];
    for (const fps of [60, 30]) {
      // The cap lives in the loop, not the renderer. Canvas is used because software WebGL
      // cannot always keep up with the simulated screen.
      await play(page, `?fps=${fps}&renderer=canvas&benchmark=motion`);
      const result = await measure(page);
      test.info().annotations.push({ type: `cap ${fps}`, description: JSON.stringify(result) });
      expect(result.callbacks).toBeGreaterThan(hz * 0.9);
      expect(result.callbacks).toBeLessThan(hz * 1.05);
      expect(result.draws).toBeGreaterThan(fps * 0.95);
      expect(result.draws).toBeLessThan(fps * 1.05);
      results.push(result);
    }
    // 0.24 waypoint legs/s x 0.7 tiles x 35.8 px per tile = 6 world px/s.
    for (const { distance } of results) expect(Math.abs(distance - 6)).toBeLessThan(0.6);
    expect(Math.abs(results[0]!.distance - results[1]!.distance)).toBeLessThan(0.5);
  });
}

test.describe('on a DPR 3 screen', () => {
  test.use({ deviceScaleFactor: 3 });

  for (const renderer of ['webgl', 'canvas'] as const) {
    test(`${renderer} keeps the profile canvas size and the same framing`, async ({ page }) => {
      const points = [];
      for (const [query, width, height] of [['', 960, 540], ['&size=1280x720', 1280, 720]] as const) {
        await play(page, `?renderer=${renderer}${query}`);
        expect(await page.evaluate(() => devicePixelRatio)).toBe(3);
        const canvas = page.locator('canvas');
        expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([width, height]);
        await page.getByRole('button', { name: 'Герой 2, готовий' }).tap();
        await page.getByRole('button', { name: 'Огляд' }).tap();
        const point = await targetPoint(page, 'table-2');
        await page.touchscreen.tap(point.x, point.y);
        await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe('table-2');
        points.push(point);
        await test.info().attach(`${renderer}-${width}`, { body: await page.screenshot(), contentType: 'image/png' });
      }
      expect(Math.abs(points[0]!.x - points[1]!.x)).toBeLessThan(1);
      expect(Math.abs(points[0]!.y - points[1]!.y)).toBeLessThan(1);
    });
  }
});

test.describe('normal build', () => {
  test.use({ baseURL: 'http://127.0.0.1:4317', deviceScaleFactor: 3 });

  test('ignores the profile query', async ({ page }) => {
    await page.goto('/?size=1280x720&fps=30');
    await page.getByRole('button', { name: 'Грати' }).tap();
    await expect.poll(() => page.locator('canvas').evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([960, 540]);
  });
});
