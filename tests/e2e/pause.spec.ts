import type { Page } from '@playwright/test';
import { alone, expect, setHidden, startNewGame, test, playMorning } from './fixtures';

const pauseButton = (page: Page) => page.getByRole('button', { name: 'Пауза' });
const resumeButton = (page: Page) => page.getByRole('button', { name: 'Продовжити' });

/** Everything a pause must hold still. */
const world = (page: Page) => page.evaluate(() => ({
  tick: window.__bistro!.session!().tick,
  sprite: window.__bistro!.spritePosition!('hero-1')!,
  ...window.__bistro!.loopCounts!(),
}));

async function play(page: Page, query = '?renderer=canvas', prepare?: () => Promise<unknown>) {
  await page.goto(`/${query}`);
  await prepare?.();
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(3);
}

async function fridgePoint(page: Page) {
  await expect.poll(() => page.evaluate(() => window.__bistro!.targetPoint!('fridge'))).not.toBeNull();
  return (await page.evaluate(() => window.__bistro!.targetPoint!('fridge')))!;
}

/** Waits past the gap limit, then checks that nothing moved and no frame was drawn or even requested. */
async function expectFrozen(page: Page, ms = 1500) {
  const before = await world(page);
  await page.waitForTimeout(ms);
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
  // The callers leave the heroes at rest; `demo.spec.ts` covers a walking one.
  expect(after.sprite).toEqual(frozen.sprite);
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(frozen.tick + 3);
  expect(await page.evaluate(() => window.__bistro!.session!().reasons)).toEqual([]);
}

for (const renderer of ['webgl', 'canvas'] as const) {
  test(`${renderer}: «Пауза» freezes the world and station taps until «Продовжити»`, alone(renderer), async ({ page }) => {
    await play(page, `?renderer=${renderer}`);
    const fridge = await fridgePoint(page);
    await pauseButton(page).tap();
    await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
    expect(await page.evaluate(() => window.__bistro!.session!())).toMatchObject({ paused: true, reasons: ['manual'] });
    // The fridge's centre can be under the replay button. Tap its lower edge behind the overlay.
    const bounds = await page.evaluate(() => window.__bistro!.targetRect!('fridge')!);
    const y = bounds.bottom - 5;
    await page.touchscreen.tap(fridge.x, y);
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
    await startNewGame(page);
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
  await playMorning(page);
  await pauseButton(page).tap();
  load();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
  expect(await page.evaluate(() => window.__bistro!.actorCount)).toBe(2);
  const frozen = await expectFrozen(page);
  expect(frozen.tick).toBe(0);
  await resumeWithoutCatchUp(page, frozen);
});

const reasons = (page: Page) => page.evaluate(() => window.__bistro!.session!().reasons);
const signal = (page: Page, type: 'blur' | 'focus') => page.evaluate((type) => { window.dispatchEvent(new Event(type)); }, type);
/** `persisted` is what a trip through the back/forward cache reports. */
const transition = (page: Page, type: 'pagehide' | 'pageshow') => page.evaluate((type) => {
  window.dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
}, type);
const turn = (page: Page, type: OrientationType) => page.evaluate((type) => {
  if (!screen.orientation) Object.defineProperty(screen, 'orientation', { configurable: true, value: new EventTarget() });
  Object.defineProperty(screen.orientation, 'type', { configurable: true, get: () => type });
  screen.orientation.dispatchEvent(new Event('change'));
}, type);
const portrait = (page: Page) => page.setViewportSize({ width: 390, height: 844 });
const landscape = (page: Page) => page.setViewportSize({ width: 844, height: 390 });

/** Without real fullscreen, which Playwright cannot resize, and with a known landscape side. */
const playWindowed = (page: Page, query?: string) => play(page, query, async () => {
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await turn(page, 'landscape-primary');
});

const interruptions: { name: string; reason: string; begin: (page: Page) => Promise<unknown>; end?: (page: Page) => Promise<unknown> }[] = [
  { name: 'visibilitychange', reason: 'hidden', begin: (page) => setHidden(page, true), end: (page) => setHidden(page, false) },
  { name: 'pagehide and pageshow', reason: 'hidden', begin: (page) => transition(page, 'pagehide'), end: (page) => transition(page, 'pageshow') },
  { name: 'pageshow from the cache without pagehide', reason: 'hidden', begin: (page) => transition(page, 'pageshow') },
  { name: 'window blur and focus', reason: 'blur', begin: (page) => signal(page, 'blur'), end: (page) => signal(page, 'focus') },
  { name: 'portrait', reason: 'portrait', begin: portrait, end: landscape },
  { name: 'a flip between landscape sides', reason: 'display-change', begin: (page) => turn(page, 'landscape-secondary') },
];

test('every lifecycle signal pauses, and returning still needs «Продовжити»', async ({ page }) => {
  await playWindowed(page);
  for (const { name, reason, begin, end } of interruptions) {
    await test.step(name, async () => {
      await begin(page);
      await expect(resumeButton(page), name).toBeAttached();
      if (end) {
        expect(await reasons(page)).toContain(reason);
        await expectFrozen(page, 600);
        await end(page);
        await expect.poll(() => reasons(page)).not.toContain(reason);
      } else {
        // A one-off reason stays until the resume; a `pageshow` also reports the page visible again.
        expect(await reasons(page)).toEqual(reason === 'hidden' ? [] : [reason]);
      }
      const frozen = await expectFrozen(page, 600);
      await resumeWithoutCatchUp(page, frozen);
    });
  }
});

for (const renderer of ['webgl', 'canvas'] as const) {
  test(`${renderer}: overlapping interruptions freeze the game until all end and «Продовжити» is tapped`, alone(renderer), async ({ page }) => {
    await playWindowed(page, `?renderer=${renderer}`);
    await signal(page, 'blur');
    await setHidden(page, true);
    await transition(page, 'pagehide');
    await portrait(page);
    await expect(page.getByRole('status')).toBeVisible();
    expect([...await reasons(page)].sort()).toEqual(['blur', 'hidden', 'portrait']);
    const frozen = await expectFrozen(page);

    await landscape(page);
    await expect(page.getByRole('status')).toHaveCount(0);
    // Too early: the page still reports hidden and unfocused.
    await resumeButton(page).tap();
    expect([...await reasons(page)].sort()).toEqual(['blur', 'hidden']);
    await setHidden(page, false);
    await signal(page, 'focus');
    // Visibility and focus can return before the page itself is shown.
    await resumeButton(page).tap();
    expect(await reasons(page)).toEqual(['hidden']);
    expect(await world(page)).toEqual(frozen);
    await signal(page, 'blur');
    await transition(page, 'pageshow');
    await resumeButton(page).tap();
    expect(await reasons(page)).toEqual(['blur']);
    await signal(page, 'focus');
    expect(await reasons(page)).toEqual([]);
    expect(await expectFrozen(page)).toEqual(frozen);

    await resumeWithoutCatchUp(page, frozen);
    const fridge = await fridgePoint(page);
    await page.touchscreen.tap(fridge.x, fridge.y);
    await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe('fridge');
  });
}

test('rotating a paused game keeps it paused', async ({ page }) => {
  await playWindowed(page);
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

test('pause keeps keyboard focus inside and returns it to its opener', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await play(page);
  await page.locator('.fullscreen-note button').click();
  const opener = pauseButton(page);
  await opener.focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: 'Пауза' });
  await expect(resumeButton(page)).toBeFocused();
  await expect(panel).toHaveAttribute('aria-modal', 'true');
  for (const [width, height] of [[844, 390], [667, 320]] as const) {
    await page.setViewportSize({ width, height });
    for (const large of [false, true]) {
      const toggle = panel.getByRole('button', { name: 'Великий текст' });
      if ((await toggle.getAttribute('aria-pressed')) !== String(large)) await toggle.click();
      const graphics = panel.getByRole('button', { name: 'Графіка' });
      if (await graphics.getAttribute('aria-expanded') !== 'true') await graphics.click();
      const controls = panel.locator('button, select, input');
      for (const control of await controls.all()) {
        const box = await control.boundingBox();
        expect(box).not.toBeNull();
        // Checkboxes have a 44 px labelled hit area instead of a large visible box.
        if (await control.evaluate(el => el instanceof HTMLInputElement && el.type === 'checkbox')) continue;
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
      await resumeButton(page).focus();
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Tab');
        expect(await panel.evaluate(el => el.contains(document.activeElement))).toBe(true);
      }
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Shift+Tab');
        expect(await panel.evaluate(el => el.contains(document.activeElement))).toBe(true);
      }
    }
  }
  await page.screenshot({ path: test.info().outputPath('pause-keyboard.png') });
  await resumeButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel).toHaveCount(0);
  await expect(opener).toBeFocused();
});
