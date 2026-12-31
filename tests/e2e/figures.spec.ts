import { createGameState } from '../../src/core/state';
import { roomOf, wholeRoom } from '../../src/core/room';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, resumeAfterGap, resumeWithLooks, seedSave, test } from './fixtures';

for (const [width, height, hero, head, largeHero, largeHead] of [
  [844, 390, 56, 18, 48, 16],
  [667, 320, 40, 13, 34, 11],
] as const) {
  for (const room of ['kitchen', 'dining', 'larger hall'] as const) {
    test(`${room} at ${width}×${height}: sole to crown and chin to crown before and with three orders`, async ({ page }, info) => {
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
      const measure = async (name: string) => {
        await cameraSettled(page);
        const result = await page.evaluate(id => {
          const game = window.__bistro!;
          return { ...game.figureSize!(id)!, framing: game.camera!().framing };
        }, state.activeCharacterId);
        await page.screenshot({ path: info.outputPath(`${name}.png`) });
        expect(result.framing).toBe(room === 'kitchen' ? 'kitchen' : 'dining');
        expect(result.height, name).toBeGreaterThanOrEqual(room === 'larger hall' ? largeHero : hero);
        expect(result.head, name).toBeGreaterThanOrEqual(room === 'larger hall' ? largeHead : head);
      };
      await measure('morning');
      // The hero in front has no tap area (TR §3.3): a finger on them reaches what is behind, if anything.
      await resumeAfterGap(page);
      await cameraSettled(page);
      const point = (await page.evaluate(id => window.__bistro!.picturePoint!(id), state.activeCharacterId))!;
      await page.touchscreen.tap(point.x, point.y);
      await expect.poll(() => page.evaluate(() => window.__bistro!.tapped)).not.toBeUndefined();
      expect(await page.evaluate(() => window.__bistro!.tapped)).not.toBe(state.activeCharacterId);

      // With two tables the third open order belongs to the guest at the till.
      Object.assign(state, { day: 8, tick: 1000, phase: 'service', phaseStartTick: 1000, arrivals: [],
        story: { learned: ['larger-hall'], opened: [], hints: false } });
      awaitEggs(state, 2);
      state.guests.push({ ...state.guests[0]!, id: 'g8-3', phase: 'paying', tableId: null, quality: 80,
        sinceTick: 1000, cell: roomOf(state).layout.guestCells.desk });
      state.orders.push({ ...state.orders[0]!, id: 'g8-3', guestId: 'g8-3' });
      await page.reload();
      await seedSave(page, state);
      await page.reload();
      await page.addStyleTag({ content: '.game-screen { --safe-top: 12px; --safe-bottom: 12px; --safe-left: 44px; --safe-right: 0px } .dev-panel { display: none }' });
      await resumeWithLooks(page, 3);
      if (await note.isVisible()) await note.tap();
      await expect(page.locator('.ticket')).toHaveCount(3);
      await measure('orders');
      if (room !== 'kitchen') {
        const { boxes, clear, figures } = await page.evaluate(() => window.__bistro!.roomSignals!());
        const overlaps = (a: typeof boxes[string], b: typeof boxes[string]) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        expect(overlaps(boxes['number-table-2']!, figures['g8-3']!)).toBe(false);
        for (const [key, box] of Object.entries(boxes).filter(([key]) => key.startsWith('guest-') || key.startsWith('patience-'))) {
          expect(overlaps(box, clear['figure-hero-2']!), `${key} hides Mira`).toBe(false);
        }
        expect((await page.evaluate(() => window.__bistro!.marks!())).filter(mark => mark.text.includes('₴')).map(mark => mark.key)).toEqual(['guest-g8-3']);
      }
      await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
      await page.getByRole('button', { name: 'Великий текст' }).tap();
      await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
      await expect(page.locator('.hud')).toHaveAttribute('data-compact', 'true');
      await measure('large-text');
    });
  }
}
