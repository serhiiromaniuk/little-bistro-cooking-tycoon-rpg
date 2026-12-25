import type { Page } from '@playwright/test';
import { startLayout } from '../../src/content/layout';
import { expect, test } from './fixtures';

type Behaviour = 'real' | 'ok' | 'missing' | 'throws' | 'rejects' | 'pending';

/**
 * Replaces the browser APIs before the tap and records how they were called.
 * Done after load: mobile WebKit drops prototype changes made by an init script.
 */
async function stub(page: Page, fullscreen: Behaviour, lock: Behaviour) {
  await page.evaluate(({ fullscreen, lock }) => {
    const calls: string[] = [];
    Object.assign(window, { fullscreenCalls: calls });
    const fake = (behaviour: string, record: (args: unknown[]) => string) => behaviour === 'missing' ? undefined : (...args: unknown[]) => {
      calls.push(record(args));
      if (behaviour === 'throws') throw new TypeError('broken');
      if (behaviour === 'rejects') return Promise.reject(new TypeError('denied'));
      return behaviour === 'pending' ? new Promise<void>(() => {}) : Promise.resolve();
    };
    if (fullscreen !== 'real') {
      // `window.event` is the click only while its handler is still running.
      Object.defineProperty(Element.prototype, 'requestFullscreen', { configurable: true, value: fake(fullscreen, () => `fullscreen in ${window.event?.type}`) });
    }
    if (!screen.orientation) Object.defineProperty(screen, 'orientation', { configurable: true, value: {} });
    Object.defineProperty(screen.orientation, 'lock', { configurable: true, value: fake(lock, args => `lock ${args[0]}`) });
  }, { fullscreen, lock });
}

const calls = (page: Page) => page.evaluate(() => (window as unknown as { fullscreenCalls: string[] }).fullscreenCalls);

async function start(page: Page, fullscreen: Behaviour, lock: Behaviour, prepare?: () => Promise<unknown>) {
  await page.goto('/?renderer=canvas');
  await stub(page, fullscreen, lock);
  await prepare?.();
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.actorCount)).toBe(12);
}

async function tapStation(page: Page, id = 'fridge') {
  await expect.poll(() => page.evaluate(id => window.__bistro!.targetPoint!(id), id)).not.toBeNull();
  const point = await page.evaluate(id => window.__bistro!.targetPoint!(id), id);
  await page.touchscreen.tap(point!.x, point!.y);
  await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe(id);
}

const cases: { name: string; fullscreen: Behaviour; lock: Behaviour; expected: string[] }[] = [
  { name: 'fullscreen API missing', fullscreen: 'missing', lock: 'ok', expected: [] },
  { name: 'fullscreen throws', fullscreen: 'throws', lock: 'ok', expected: ['fullscreen in click'] },
  { name: 'fullscreen rejected', fullscreen: 'rejects', lock: 'ok', expected: ['fullscreen in click'] },
  { name: 'orientation lock missing', fullscreen: 'ok', lock: 'missing', expected: ['fullscreen in click'] },
  { name: 'orientation lock throws', fullscreen: 'ok', lock: 'throws', expected: ['fullscreen in click', 'lock landscape'] },
  { name: 'orientation lock rejected', fullscreen: 'ok', lock: 'rejects', expected: ['fullscreen in click', 'lock landscape'] },
];

for (const { name, fullscreen, lock, expected } of cases) {
  test(`${name}: one dismissible note and a playable game`, async ({ page }) => {
    await start(page, fullscreen, lock);
    const note = page.getByRole('note');
    await expect(note).toHaveCount(1);
    await expect(note).toContainText('на головний екран');
    expect(await calls(page)).toEqual(expected);
    await tapStation(page);
    await note.getByRole('button', { name: 'Зрозуміло' }).tap();
    await expect(note).toHaveCount(0);
    await tapStation(page, 'sink');
  });
}

test('success: locks landscape and shows no note', async ({ page }) => {
  await start(page, 'ok', 'ok');
  expect(await calls(page)).toEqual(['fullscreen in click', 'lock landscape']);
  await tapStation(page);
  await expect(page.getByRole('note')).toHaveCount(0);
});

test('a fullscreen request that never settles does not delay the game', async ({ page }) => {
  await start(page, 'pending', 'ok');
  await tapStation(page);
  await expect(page.getByRole('note')).toHaveCount(0);
});

test('opened from the Home Screen: no advice to add it there', async ({ page }) => {
  await start(page, 'missing', 'missing', () => page.evaluate(() => Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })));
  await tapStation(page);
  await expect(page.getByRole('note')).toHaveCount(0);
});

type Rect = { left: number; top: number; right: number; bottom: number };
const apart = (a: Rect, b: Rect) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
const rects = (page: Page, selector: string) => page.locator(selector).evaluateAll(elements => elements.map(element => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
}));

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  for (const inset of [0, 44]) {
    test(`${size.width}x${size.height}, side insets ${inset}: the note covers no control, station or table`, async ({ page }) => {
      await page.setViewportSize(size);
      await start(page, 'missing', 'missing');
      await page.locator('.game-screen').evaluate((element, inset) => {
        for (const side of ['left', 'right']) (element as HTMLElement).style.setProperty(`--safe-${side}`, `${inset}px`);
      }, inset);
      const [note] = await rects(page, '.fullscreen-note');
      expect(note.left).toBeGreaterThanOrEqual(inset);
      expect(note.right).toBeLessThanOrEqual(size.width - inset);
      const [close] = await rects(page, '.fullscreen-note button');
      expect(Math.min(close.right - close.left, close.bottom - close.top)).toBeGreaterThanOrEqual(44);
      for (const control of await rects(page, '.hud button, .hud-info, .back-button, .dev-panel > button')) {
        expect(apart(note, control)).toBe(true);
      }
      for (const { id } of startLayout.entries) {
        const target = await page.evaluate(id => window.__bistro!.targetRect!(id), id);
        expect(apart(note, target!), id).toBe(true);
      }
    });
  }
}

test('leaving real fullscreen leaves no overlay over the game', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright mobile WebKit has no Fullscreen API, like iPhone');
  await start(page, 'real', 'ok');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === document.documentElement)).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect(page.locator('.rotate-hint, .fullscreen-note')).toHaveCount(0);
  await tapStation(page);
});
