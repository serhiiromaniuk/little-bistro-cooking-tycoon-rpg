import { faults } from './access-audit';
import { expect, leaveShift, playMorning, resumeAfterGap, test } from './fixtures';

type Behaviour = 'ok' | 'missing' | 'throws' | 'rejects';
/** How the page says it was opened from the Home Screen: iOS sets a flag, others answer a media query. */
type Standalone = 'ios' | 'display-mode' | null;

const refusals: [fullscreen: Behaviour, lock: Behaviour][] = [
  ['missing', 'ok'], ['throws', 'ok'], ['rejects', 'ok'], ['ok', 'missing'], ['ok', 'throws'], ['ok', 'rejects'],
];
const variants: { fullscreen: Behaviour; lock: Behaviour; standalone: Standalone }[] = [
  ...refusals.map(([fullscreen, lock]) => ({ fullscreen, lock, standalone: null })),
  { fullscreen: 'missing', lock: 'missing', standalone: 'ios' },
  { fullscreen: 'ok', lock: 'rejects', standalone: 'display-mode' },
];

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const largeText of [false, true]) {
    test(`fullscreen refusals and standalone ${width}×${height}, large text ${largeText}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height });
      await page.addInitScript(large => {
        localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: large, motion: 'reduce' }));
        addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important }';
          document.head.append(style);
        });
      }, largeText);
      await page.goto('/?renderer=canvas');
      // One page walks every variant: each press of the start button asks the browser again.
      for (const [index, variant] of variants.entries()) await test.step(JSON.stringify(variant), async () => {
        // Done after load: mobile WebKit drops prototype changes made by an init script.
        await page.evaluate(({ fullscreen, lock, standalone }) => {
          const calls: string[] = [];
          const fake = (behaviour: string, name: string) => behaviour === 'missing' ? undefined : () => {
            calls.push(name);
            if (behaviour === 'throws') throw new TypeError('broken');
            return behaviour === 'rejects' ? Promise.reject(new TypeError('denied')) : Promise.resolve();
          };
          Object.defineProperty(Element.prototype, 'requestFullscreen', { configurable: true, value: fake(fullscreen, 'fullscreen') });
          if (!screen.orientation) Object.defineProperty(screen, 'orientation', { configurable: true, value: {} });
          // WebKit may collect an orientation object nobody holds, and the fake lock with it.
          Object.assign(window, { heldOrientation: screen.orientation, fullscreenCalls: calls });
          Object.defineProperty(screen.orientation, 'lock', { configurable: true, value: fake(lock, 'lock') });
          Object.defineProperty(navigator, 'standalone', { configurable: true, value: standalone === 'ios' });
          const real = (window as { realMatchMedia?: typeof matchMedia }).realMatchMedia ?? window.matchMedia.bind(window);
          Object.assign(window, { realMatchMedia: real });
          window.matchMedia = query => query === '(display-mode: standalone)' ? { ...real('all'), matches: standalone === 'display-mode' } : real(query);
        }, variant);

        if (index === 0) await playMorning(page);
        else await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
        // A continued game opens paused.
        if (index > 0) await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
        const expected = [...(variant.fullscreen === 'missing' ? [] : ['fullscreen']), ...(variant.fullscreen === 'ok' && variant.lock !== 'missing' ? ['lock'] : [])];
        expect(await page.evaluate(() => (window as unknown as { fullscreenCalls: string[] }).fullscreenCalls)).toEqual(expected);

        await page.waitForFunction(() => !!window.__bistro?.session);
        await resumeAfterGap(page);
        const before = await page.evaluate(() => window.__bistro!.session!().tick);
        await expect.poll(async () => {
          await resumeAfterGap(page);
          return page.evaluate(() => window.__bistro!.session!().tick);
        }).toBeGreaterThan(before);

        const note = page.getByRole('note');
        if (variant.standalone) await expect(note).toHaveCount(0);
        else {
          await expect(note).toHaveCount(1);
          await expect(note).toHaveText('Повний екран: додайте гру на головний екран.Зрозуміло');
          expect(await faults(note)).toEqual([]);
          expect(await note.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
        }
        // With or without the note, every control of the shift stays in reach inside the safe edges.
        await resumeAfterGap(page);
        expect(await faults(page.locator('.hud'))).toEqual([]);
        if (!variant.standalone) {
          await note.getByRole('button', { name: 'Зрозуміло' }).tap();
          await expect(note).toHaveCount(0);
        } else if (width === 667 && largeText) await page.screenshot({ path: test.info().outputPath(`${variant.standalone}.png`) });

        await leaveShift(page);
      });
    });
  }
}
