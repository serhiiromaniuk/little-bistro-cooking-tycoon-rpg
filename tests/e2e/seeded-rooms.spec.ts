import { createGameState } from '../../src/core/state';
import { lookOf } from '../../src/content/looks';
import { roomOf, wholeRoom } from '../../src/core/room';
import { strips } from '../../src/content/comics';
import { explanations, lessons, scenes } from '../../src/content/story';
import { guestTypes } from '../../src/content/guests';
import { staff } from '../../src/content/staff';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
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

// A reproducible peak crowd, including both independent building projects.
for (const [width, height] of [[667, 320], [844, 390], [926, 428], [915, 412]] as const) {
  for (const built of [[], ['larger-hall'], ['terrace'], ['larger-hall', 'terrace']] as const) {
    test(`crowd ${built.join('+') || 'start'} at ${width}×${height}`, async ({ page }, info) => {
      const state = awaitEggs(createGameState(1), 2);
      state.day = 8;
      state.built = [...built];
      const { queue, desk, deskNext, seats } = roomOf(state).layout.guestCells;
      state.tableWares = Object.fromEntries(Object.keys(seats).map(id => [id, null]));
      const template = state.guests[0]!;
      const places = [desk, ...deskNext, ...queue];
      state.guests = places.map((cell, i) => ({ ...template, id: `g8-${i + 1}`, type: (['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer', 'student', 'grandma'] as const)[i]!, phase: i === 0 ? 'paying' : i < 3 ? 'to-desk' : 'queue', tableId: null, quality: i < 3 ? 80 : null, patience: 300, sinceTick: i === 0 ? 1000 : 0, cell: { ...cell }, path: [], ware: null }));
      for (const guest of state.guests) guest.budgetMinor = guestTypes.find(type => type.id === guest.type)!.budgetMin;
      state.orders = state.guests.slice(0, 3).map(guest => ({ id: guest.id, guestId: guest.id, dishId: 'fried-eggs', priceMinor: 7000 }));
      state.staff = staff.map(person => ({ id: person.id, works: true, xp: 0, level: 1, jobs: [...person.jobs], cell: { ...person.startCell }, walk: null, task: null, carrying: null }));
      Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, view: 'overview', wroteOff: true, skills: ['D03', 'D11', 'D12', 'F07', 'F09', 'F10'], story: { learned: [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id), opened: [], hints: false } });
      expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
      await page.setViewportSize({ width, height });
      await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
      await page.goto('/?renderer=canvas');
      await seedSave(page, state);
      await page.reload();
      await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
      await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
      const ids = [...state.guests.map(g => g.id), ...state.staff.map(s => s.id), ...state.characters.map(c => c.id)];
      const figures = await page.evaluate(ids => ids.map(id => ({ id, position: window.__bistro!.spritePosition!(id), frame: window.__bistro!.spriteFrame!(id) })), ids);
      expect(figures.every(figure => figure.position && figure.frame)).toBe(true);
      expect(new Set(figures.map(({ position }) => `${position!.x},${position!.y}`)).size).toBe(ids.length);
      await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
      const note = page.getByRole('note').getByRole('button');
      if (await note.isVisible()) await note.tap();
      await cameraSettled(page);
      // One coin at the till, and no bar or tag of a guest lies on another's.
      const { marks, boxes } = await page.evaluate(() => ({ marks: window.__bistro!.marks!(), boxes: window.__bistro!.roomSignals!().boxes }));
      expect(marks.filter(({ text }) => text.includes('₴'))).toHaveLength(1);
      const signals = Object.entries(boxes).filter(([key]) => /^(guest|patience)-/.test(key));
      expect(signals.filter(([key]) => key.startsWith('patience-')).length).toBeGreaterThan(2);
      expect(signals.flatMap(([key, a], i) => signals.slice(i + 1).filter(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map(([other]) => `${key} on ${other}`))).toEqual([]);
      await page.screenshot({ path: info.outputPath('crowd.png') });
    });
  }
}
