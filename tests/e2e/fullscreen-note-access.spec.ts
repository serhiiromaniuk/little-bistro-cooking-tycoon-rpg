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

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const largeText of [false, true]) {
    for (const destination of ['evening', 'night'] as const) {
      test(`fullscreen note in ${destination} ${width}×${height}, large text ${largeText}`, async ({ page }) => {
        const { seedSave } = await import('./fixtures');
        const { createGameState } = await import('../../src/core/state');
        const { beginEvening } = await import('../../src/core/day');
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
        const state = createGameState(0);
        Object.assign(state, { day: 2, arrivals: [], story: { learned: ['intro', 'first-evening'], opened: [], hints: false } });
        state.phase = 'closing';
        beginEvening(state, []);
        await page.goto('/?renderer=canvas');
        await seedSave(page, state);
        await page.reload();
        await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
        await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).click();
        const note = page.getByRole('note');
        await expect(note).toBeVisible();
        if (destination === 'night') await page.getByRole('button', { name: 'До ночі' }).click();
        const screen = page.locator('.strategy-screen');
        const paper = screen.locator(destination === 'night' ? '.night-paper' : '.report-paper');
        await expect(paper).toBeVisible();
        const [paperBox, noteBox] = await Promise.all([paper.boundingBox(), note.boundingBox()]);
        expect(paperBox!.x + paperBox!.width).toBeLessThanOrEqual(noteBox!.x + 1);
        expect(noteBox!.x).toBeGreaterThanOrEqual(20);
        expect(noteBox!.x + noteBox!.width).toBeLessThanOrEqual(width - 20);
        expect(noteBox!.y).toBeGreaterThanOrEqual(20);
        expect(noteBox!.y + noteBox!.height).toBeLessThanOrEqual(height - 20);
        expect(await note.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
        expect(await faults(note)).toEqual([]);
        // The note narrows the paper beside it: no word there may be split across lines.
        expect(await paper.evaluate(root => {
          const split: string[] = [];
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (const word of node.textContent!.matchAll(/[\p{L}’']+/gu)) {
              const range = document.createRange();
              range.setStart(node, word.index);
              range.setEnd(node, word.index + word[0].length);
              if (range.getClientRects().length > 1) split.push(word[0]);
            }
          }
          return split;
        })).toEqual([]);
        if (width === 844 && !largeText) await page.screenshot({ path: test.info().outputPath(`${destination}-note.png`) });
        await note.getByRole('button', { name: 'Зрозуміло' }).focus();
        await page.keyboard.press('Enter');
        await expect(note).toHaveCount(0);
        await expect(page.locator(destination === 'night' ? '#night-title' : '#day-title')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(destination === 'night' ? '.night-screen' : '.strategy-screen').locator(':focus')).toBeVisible();
      });
    }
  }
}
