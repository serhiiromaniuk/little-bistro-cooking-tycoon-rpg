import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const pauseButton = (page: Page) => page.getByRole('button', { name: 'Пауза' });
const resumeButton = (page: Page) => page.getByRole('button', { name: 'Продовжити' });

/** Everything a pause must hold still. */
const world = (page: Page) => page.evaluate(() => ({
  tick: window.__bistro!.session!().tick,
  sprite: window.__bistro!.spritePosition!('hero-1')!,
  ...window.__bistro!.loopCounts!(),
}));

async function play(page: Page, query = '?renderer=canvas') {
  await page.goto(`/${query}`);
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(3);
}

async function fridgePoint(page: Page) {
  await expect.poll(() => page.evaluate(() => window.__bistro!.targetPoint!('fridge'))).not.toBeNull();
  return (await page.evaluate(() => window.__bistro!.targetPoint!('fridge')))!;
}

/** Waits past the gap limit, then checks that nothing moved and no frame was drawn or even requested. */
async function expectFrozen(page: Page) {
  const before = await world(page);
  await page.waitForTimeout(1500);
  expect(await world(page)).toEqual(before);
  return before;
}

/** Taps «Продовжити» and checks that play goes on from the frozen state, not from the wall clock. */
async function resumeWithoutCatchUp(page: Page, frozen: Awaited<ReturnType<typeof world>>) {
  await page.evaluate(() => document.querySelector('.pause-overlay button')!.addEventListener('click', () => {
    Object.assign(window, { resumedAt: performance.now() });
  }, { capture: true, once: true }));
  await resumeButton(page).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBeGreaterThan(frozen.draws);
  const after = await page.evaluate(() => ({
    elapsed: performance.now() - (window as unknown as { resumedAt: number }).resumedAt,
    tick: window.__bistro!.session!().tick,
    sprite: window.__bistro!.spritePosition!('hero-1')!,
  }));
  expect(after.tick - frozen.tick).toBeLessThanOrEqual(Math.floor(after.elapsed / 100) + 1);
  // The hero walks 6 world px per second.
  expect(Math.hypot(after.sprite.x - frozen.sprite.x, after.sprite.y - frozen.sprite.y)).toBeLessThanOrEqual(after.elapsed * 0.006 + 0.5);
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(frozen.tick + 3);
  expect(await page.evaluate(() => window.__bistro!.session!().reasons)).toEqual([]);
}

for (const renderer of ['webgl', 'canvas'] as const) {
  test(`${renderer}: «Пауза» freezes the world and station taps until «Продовжити»`, async ({ page }) => {
    await play(page, `?renderer=${renderer}`);
    const fridge = await fridgePoint(page);
    await pauseButton(page).tap();
    await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
    expect(await page.evaluate(() => window.__bistro!.session!())).toMatchObject({ paused: true, reasons: ['manual'] });
    await page.touchscreen.tap(fridge.x, fridge.y);
    const frozen = await expectFrozen(page);
    expect(await page.evaluate(() => window.__bistro!.selected)).toBeNull();
    await test.info().attach(`paused-${renderer}`, { body: await page.screenshot(), contentType: 'image/png' });
    await resumeWithoutCatchUp(page, frozen);
    await page.touchscreen.tap(fridge.x, fridge.y);
    await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe('fridge');
  });
}

test('a long frame gap pauses before the world advances', async ({ page }) => {
  await play(page);
  // Block the main thread, so that no frame arrives for longer than the gap limit.
  const before = await page.evaluate(() => {
    const snapshot = { tick: window.__bistro!.session!().tick, sprite: window.__bistro!.spritePosition!('hero-1')!, ...window.__bistro!.loopCounts!() };
    const end = performance.now() + 900;
    while (performance.now() < end);
    return snapshot;
  });
  await expect(resumeButton(page)).toBeVisible();
  expect(await page.evaluate(() => window.__bistro!.session!().reasons)).toEqual(['unexpected-gap']);
  const frozen = await expectFrozen(page);
  expect(frozen.tick).toBe(before.tick);
  expect(frozen.sprite).toEqual(before.sprite);
  // The frame that found the gap still draws the unmoved world.
  expect(frozen.draws).toBe(before.draws + 1);
  await resumeWithoutCatchUp(page, frozen);
});

test('leaving a paused game destroys it, and the next visit plays', async ({ page }) => {
  await play(page);
  for (let visit = 0; visit < 3; visit++) {
    await pauseButton(page).tap();
    await expectFrozen(page);
    await page.getByRole('button', { name: 'Назад' }).tap();
    await expect.poll(() => page.evaluate(() => window.__bistro!.games)).toBe(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    await page.getByRole('button', { name: 'Грати' }).tap();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__bistro!.games)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(3);
    await expect(page.locator('canvas')).toHaveCount(1);
  }
});

test('«Пауза» before the game has loaded leaves one static frame', async ({ page }) => {
  let load!: () => void;
  const held = new Promise<void>((resolve) => { load = resolve; });
  await page.route('**/assets/game-*.js', async (route) => { await held; await route.continue(); });
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати' }).tap();
  await pauseButton(page).tap();
  load();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
  expect(await page.evaluate(() => window.__bistro!.actorCount)).toBe(12);
  const frozen = await expectFrozen(page);
  expect(frozen.tick).toBe(0);
  await resumeWithoutCatchUp(page, frozen);
});

test('rotating a paused game keeps it paused', async ({ page }) => {
  await play(page);
  await page.evaluate(async () => { if (document.fullscreenElement) await document.exitFullscreen(); });
  await pauseButton(page).tap();
  const frozen = await expectFrozen(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('status')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(resumeButton(page)).toBeVisible();
  expect(await world(page)).toEqual(frozen);
  await test.info().attach('paused-after-rotation', { body: await page.screenshot(), contentType: 'image/png' });
  await resumeWithoutCatchUp(page, frozen);
});
