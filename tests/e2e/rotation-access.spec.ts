import { faults } from './access-audit';
import { expect, playMorning, test } from './fixtures';

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const largeText of [false, true]) {
    test(`rotation round trip ${width}×${height}, large text ${largeText}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(large => {
        Object.defineProperty(Element.prototype, 'requestFullscreen', { configurable: true, value: undefined });
        localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: large, motion: 'reduce' }));
        addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important }';
          document.head.append(style);
        });
      }, largeText);
      await page.goto('/?renderer=canvas');
      await playMorning(page);
      await page.getByRole('note').getByRole('button').tap();
      await page.setViewportSize({ width: height, height: width });
      const hint = page.locator('.rotate-hint');
      await expect(hint).toBeVisible();
      await expect(hint).toHaveText('Поверніть телефон горизонтально, щоб грати');
      expect(await faults(hint)).toEqual([]);
      if (width === 844) await page.screenshot({ path: test.info().outputPath(`portrait-${largeText}.png`) });
      await page.setViewportSize({ width, height });
      await expect(hint).toHaveCount(0);
      const pause = page.getByRole('dialog', { name: 'Пауза' });
      await expect(pause).toBeVisible();
      await pause.getByRole('button', { name: 'Продовжити' }).tap();
      await expect(pause).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Пауза' })).toBeVisible();
      if (width === 844) await page.screenshot({ path: test.info().outputPath(`landscape-${largeText}.png`) });
    });
  }
}
