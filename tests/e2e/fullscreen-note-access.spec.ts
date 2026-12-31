import { cameraSettled, expect, playMorning, test } from './fixtures';
import { faults } from './access-audit';

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const largeText of [false, true]) {
    test(`fullscreen fallback journey ${width}×${height}, large text ${largeText}`, async ({ page }) => {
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
      const note = page.getByRole('note');
      await expect(note).toBeVisible();
      await expect(note).toHaveText('Повний екран: додайте гру на головний екран.Зрозуміло');
      expect(await faults(note)).toEqual([]);
      expect(await note.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
      await cameraSettled(page);
      if (width === 844) await page.screenshot({ path: test.info().outputPath(`fullscreen-note-${largeText}.png`) });
      await page.getByRole('button', { name: 'Бістро', exact: true }).tap();
      const screen = page.locator('.night-screen');
      await expect(screen).toBeVisible();
      const [paper, noteBox] = await Promise.all([screen.locator('.night-paper').boundingBox(), note.boundingBox()]);
      expect(paper!.x + paper!.width).toBeLessThanOrEqual(noteBox!.x + 1);
      expect(await faults(note)).toEqual([]);
      const close = note.getByRole('button', { name: 'Зрозуміло' });
      await close.focus();
      await expect(close).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(note).toHaveCount(0);
      await expect(screen).toBeVisible();
    });
  }
}
