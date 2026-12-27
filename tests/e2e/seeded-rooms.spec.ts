import { createGameState } from '../../src/core/state';
import { lookOf } from '../../src/content/looks';
import { wholeRoom } from '../../src/core/room';
import { awaitEggs, pan, plated, takeWares } from '../unit/waiting';
import { cameraSettled, expect, seedSave, test } from './fixtures';
import type { Page } from '@playwright/test';

/**
 * Kitchen station signs that are off the screen in part or lie under a button or a panel. The two that
 * have to move on the smallest screen must not land under a mark of a stove or of the ware either.
 */
const cutSigns = (page: Page) => page.evaluate(() => {
  const { boxes } = window.__bistro!.roomSignals!();
  const hud = Array.from(document.querySelectorAll('.hud-info, .hud-top button, .back-button, .hud-bottom button, .side-column > *'), element => element.getBoundingClientRect());
  const marks = Object.entries(boxes).filter(([key]) => /^(pan|heat|count)-/.test(key)).map(([, box]) => box);
  return ['fridge', 'cutting-board', 'stove', 'stove2', 'sink', 'counter', 'pass'].filter(id => {
    const sign = boxes[`name-${id}`]!;
    const under = id === 'fridge' || id === 'stove2' ? [...hud, ...marks] : hud;
    return sign.left < 0 || sign.top < 0 || sign.right > innerWidth || sign.bottom > innerHeight
      || under.some(box => sign.left < box.right - 1 && box.left < sign.right - 1 && sign.top < box.bottom - 1 && box.top < sign.bottom - 1);
  });
});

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
      if (room !== 'kitchen') {
        const students = await page.evaluate(ids => ids.map(id => ({
          type: window.__bistro!.spriteFrame!(id), clip: window.__bistro!.spriteClip!(id),
        })), state.guests.map(({ id }) => id));
        expect(students).toEqual(state.guests.map(({ id }) => ({
          type: 'student', clip: expect.stringMatching(`^${lookOf('student', id)}-sit-front-0[12]$`),
        })));
        expect(new Set(students.map(({ clip }) => clip!.split('-sit-')[0])).size).toBe(students.length);
        const guests = await page.evaluate(() => Object.entries(window.__bistro!.roomSignals!().boxes)
          .filter(([key]) => key.startsWith('guest-')).map(([, box]) => box));
        expect(guests).toHaveLength(room === 'terrace' ? 3 : 2);
        for (let i = 0; i < guests.length; i++) for (let j = i + 1; j < guests.length; j++) {
          const a = guests[i]!, b = guests[j]!;
          expect(a.left >= b.right - 0.5 || b.left >= a.right - 0.5 || a.top >= b.bottom - 0.5 || b.top >= a.bottom - 0.5).toBe(true);
        }
      }
      if (width === 667 && room === 'terrace') {
        const story = page.locator('.compact-story');
        await expect(story).toBeVisible();
        // The tables come before the dirty count, which the kitchen view and the overview show.
        const covered = await page.evaluate(() => {
          const hud = Array.from(document.querySelectorAll('.hud-info, .hud-top button, .back-button, .hud-bottom button, .side-column > *, .dev-panel > button'), element => element.getBoundingClientRect());
          return [1, 2, 3, 4, 5, 6, 7, 8].map(number => `table-${number}`).filter(id => {
            const table = window.__bistro!.targetRect!(id)!;
            return table.left < 0 || table.top < 0 || table.right > innerWidth || table.bottom > innerHeight
              || hud.some(box => table.left < box.right - 1 && box.left < table.right - 1 && table.top < box.bottom - 1 && box.top < table.bottom - 1);
          });
        });
        expect(covered).toEqual([]);
        await story.locator('summary').tap();
        await expect(story.locator('.story-lines')).toContainText('Тераса готова');
        await story.locator('summary').tap();
      }
      await page.screenshot({ path: info.outputPath(`${room}.png`) });
      if (room === 'kitchen') expect(await cutSigns(page)).toEqual([]);
      if (width === 667) {
        await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
        await page.screenshot({ path: info.outputPath(`${room}-grey.png`) });
      }
    });
  }
}
