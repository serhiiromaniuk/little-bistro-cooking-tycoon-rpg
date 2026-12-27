import { createGameState } from '../../src/core/state';
import { wholeRoom } from '../../src/core/room';
import { cameraSettled, expect, seedSave, test } from './fixtures';

for (const [width, height, hero, head, largeHero, largeHead] of [
  [844, 390, 56, 18, 48, 16],
  [667, 320, 40, 13, 34, 11],
] as const) {
  for (const room of ['kitchen', 'dining', 'larger hall'] as const) {
    test(`${room} at ${width}×${height}: sole to crown and chin to crown before orders`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.goto('/?renderer=canvas');
      const state = createGameState(1);
      state.activeCharacterId = room === 'kitchen' ? 'hero-1' : 'hero-2';
      if (room === 'larger hall') {
        state.day = 8;
        state.built = ['larger-hall', 'terrace'];
        for (const id of Object.keys(wholeRoom.guestCells.seats)) state.tableWares[id] = null;
      }
      await seedSave(page, state);
      await page.reload();
      const resume = page.getByRole('button', { name: 'Продовжити', exact: true });
      await resume.tap();
      await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
      const note = page.getByRole('note').getByRole('button');
      if (await note.isVisible()) await note.tap();
      await cameraSettled(page);
      await expect(page.locator('.tickets')).toHaveCount(0);
      const result = await page.evaluate(id => {
        const game = window.__bistro!;
        const box = game.targetRect!(id)!;
        const canvas = document.querySelector('canvas')!;
        return {
          ...game.figureSize!(id)!,
          framing: game.camera!().framing,
          tap: { x: (box.left + box.right) / 2, y: box.top + (box.bottom - box.top) / 7 },
          hitHeight: box.bottom - box.top,
          hitWidth: box.right - box.left,
          zoom: game.camera!().zoom * canvas.getBoundingClientRect().height / canvas.height,
        };
      }, state.activeCharacterId);
      await page.screenshot({ path: info.outputPath('morning.png') });
      expect(result.framing).toBe(room === 'kitchen' ? 'kitchen' : 'dining');
      expect(result.height).toBeGreaterThanOrEqual(room === 'larger hall' ? largeHero : hero);
      expect(result.head).toBeGreaterThanOrEqual(room === 'larger hall' ? largeHead : head);
      expect(result.hitHeight / result.zoom).toBeCloseTo(84);
      expect(result.hitWidth / result.zoom).toBeCloseTo(76);
      // This strip above the eyes used to be outside the hero's tap area.
      await page.touchscreen.tap(result.tap.x, result.tap.y);
      await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe(state.activeCharacterId);
    });
  }
}
