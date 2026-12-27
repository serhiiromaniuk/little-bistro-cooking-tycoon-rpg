import { createGameState } from '../../src/core/state';
import { wholeRoom } from '../../src/core/room';
import { awaitEggs, pan, plated, takeWares } from '../unit/waiting';
import { cameraSettled, expect, seedSave, test } from './fixtures';

for (const [width, height] of [[667, 320], [844, 390], [926, 428], [915, 412]] as const) {
  for (const room of ['kitchen', 'hall', 'terrace'] as const) {
    test(`${room} seeded at ${width}×${height}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
      const fresh = createGameState(1);
      fresh.day = 8;
      const state = awaitEggs(fresh, 2);
      if (room === 'terrace') {
        state.built = ['larger-hall', 'terrace'];
        for (const id of Object.keys(wholeRoom.guestCells.seats)) state.tableWares[id] = null;
        const guest = { ...state.guests[1]!, id: 'g8-3', tableId: 'table-3', cell: { ...wholeRoom.guestCells.seats['table-3']! } };
        state.guests.push(guest);
        state.orders.push({ ...state.orders[1]!, id: guest.id, guestId: guest.id });
      }
      state.activeCharacterId = room === 'kitchen' ? 'hero-1' : 'hero-2';
      state.items.push('second-burner');
      state.stations.stove = pan(875);
      state.stations.stove2 = pan(1000);
      state.pass = [plated(100, 'fried-eggs'), plated(100, 'tea'), plated(100, 'toast')];
      state.wares.plate.dirty = 2;
      state.wares.plate.clean -= 2;
      takeWares(state);
      Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: ['larger-hall'], opened: [], hints: false } });
      await page.goto('/?renderer=canvas');
      await seedSave(page, state);
      await page.reload();
      await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
      await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
      const note = page.getByRole('note').getByRole('button');
      if (await note.isVisible()) await note.tap();
      await cameraSettled(page);
      await expect(page.locator('.ticket')).toHaveCount(room === 'terrace' ? 3 : 2);
      expect(await page.evaluate(() => window.__bistro!.camera!().framing)).toBe(room === 'kitchen' ? 'kitchen' : 'dining');
      await page.screenshot({ path: info.outputPath(`${room}.png`) });
      if (width === 667) {
        await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
        await page.screenshot({ path: info.outputPath(`${room}-grey.png`) });
      }
    });
  }
}
