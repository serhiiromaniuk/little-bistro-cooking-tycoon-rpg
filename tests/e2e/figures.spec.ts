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
        return { ...game.figureSize!(id)!, framing: game.camera!().framing };
      }, state.activeCharacterId);
      await page.screenshot({ path: info.outputPath('morning.png') });
      expect(result.framing).toBe(room === 'kitchen' ? 'kitchen' : 'dining');
      expect(result.height).toBeGreaterThanOrEqual(room === 'larger hall' ? largeHero : hero);
      expect(result.head).toBeGreaterThanOrEqual(room === 'larger hall' ? largeHead : head);
      // The hero in front has no tap area (TR §3.3): a finger on them reaches what is behind, if anything.
      const point = (await page.evaluate(id => window.__bistro!.picturePoint!(id), state.activeCharacterId))!;
      await page.touchscreen.tap(point.x, point.y);
      await expect.poll(() => page.evaluate(() => window.__bistro!.tapped)).not.toBeUndefined();
      expect(await page.evaluate(() => window.__bistro!.tapped)).not.toBe(state.activeCharacterId);
    });
  }
}
