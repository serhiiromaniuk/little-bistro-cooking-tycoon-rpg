import { allDishes } from '../../src/content/dishes';
import { createGameState } from '../../src/core/state';
import { weatherOf } from '../../src/core/district';
import { lookOf } from '../../src/content/looks';
import { roomOf, wholeRoom } from '../../src/core/room';
import { awaitEggs, pan, plated, takeWares } from '../unit/waiting';
import { cameraSettled, expect, resumeWithLooks, seedSave, test, waitForLane } from './fixtures';
import type { Page } from '@playwright/test';

/** Places of the kitchen that are off the screen in part or lie under a button or a panel. */
const cutPlaces = (page: Page) => page.evaluate(() => {
  const hud = Array.from(document.querySelectorAll('.hud-top button, .hud-bottom button, .hud-actions button, .ticket, .ticket-more, .side-column > details'), element => element.getBoundingClientRect());
  return ['dry-shelf', 'fridge', 'cutting-board', 'stove', 'stove2', 'sink', 'drainer', 'counter', 'tea-corner', 'shelf', 'pass', 'rack'].filter(id => {
    const place = window.__bistro!.targetRect!(id)!;
    return place.left < 0 || place.top < 0 || place.right > innerWidth || place.bottom > innerHeight
      || hud.some(box => place.left < box.right - 1 && box.left < place.right - 1 && place.top < box.bottom - 1 && box.top < place.bottom - 1);
  });
});

// Keep all four construction states visible for the lane-patch review, including the
// two independent expansions. Wait for the asynchronously loaded lane before capture.
for (const [name, built] of [
  ['starting', []], ['large', ['larger-hall']],
  ['terrace-only', ['terrace']], ['large-terrace', ['larger-hall', 'terrace']],
] as const) {
  test(`lane ${name} at the four release sizes`, async ({ page }, info) => {
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    const flags: readonly string[] = built;
    const requests: string[] = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    let seed = 1;
    while (weatherOf(seed, 8).id !== 'clear') seed++;
    const fresh = createGameState(seed);
    fresh.day = 8;
    const state = awaitEggs(fresh, 2);
    state.built = [...built];
    state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
    state.activeCharacterId = 'hero-2';
    Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: ['larger-hall'], opened: [], hints: false } });
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await resumeWithLooks(page, state.guests.length);
    const note = page.getByRole('note').getByRole('button');
    if (await note.isVisible()) await note.tap();
    await waitForLane(page);
    expect(requests.some(path => /\/lane-hall-[\w-]+\.webp$/.test(path))).toBe(flags.includes('larger-hall'));
    expect(requests.some(path => /\/lane-terrace-[\w-]+\.webp$/.test(path))).toBe(flags.includes('terrace'));
    for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const canvas = document.querySelector('canvas')!;
        return Math.abs(canvas.width / canvas.height - innerWidth / innerHeight) < 0.01;
      });
      await cameraSettled(page);
      await expect.poll(() => page.evaluate(() => window.__bistro!.rooms!())).toContain(flags.includes('larger-hall') ? 'room-large' : 'room');
      await expect.poll(() => page.evaluate(() => window.__bistro!.terrace!())).toBe(flags.includes('terrace') ? 'terrace' : null);
      await page.screenshot({ path: info.outputPath(`lane-${name}-${width}.png`) });
    }
  });
}

test('the hall patch loads when works open in the morning', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  const state = createGameState(1);
  Object.assign(state, { day: 8, phase: 'night', works: { projectId: 'larger-hall', daysLeft: 0 }, story: { learned: ['larger-hall'], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, 0);
  await waitForLane(page);
  expect(requests.some(path => /\/lane-hall-[\w-]+\.webp$/.test(path))).toBe(false);
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro!.rooms!())).toContain('room-large');
  await waitForLane(page);
  expect(requests.some(path => /\/lane-hall-[\w-]+\.webp$/.test(path))).toBe(true);
});

test('the terrace patch loads when works open in the morning', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  const state = createGameState(1);
  Object.assign(state, { day: 8, phase: 'night', works: { projectId: 'terrace', daysLeft: 0 }, story: { learned: ['larger-hall'], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, 0);
  await waitForLane(page);
  expect(requests.some(path => /\/lane-terrace-[\w-]+\.webp$/.test(path))).toBe(false);
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro!.terrace!())).toBe('terrace');
  await waitForLane(page);
  expect(requests.some(path => /\/lane-terrace-[\w-]+\.webp$/.test(path))).toBe(true);
});

for (const room of ['hall', 'terrace'] as const) {
  test(`${room} seeded at the four release sizes`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 667, height: 320 });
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
    state.activeCharacterId = 'hero-2';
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
    await resumeWithLooks(page, state.guests.length);
    const note = page.getByRole('note').getByRole('button');
    if (await note.isVisible()) await note.tap();
    await waitForLane(page);
    for (const [width, height] of [[667, 320], [844, 390], [926, 428], [915, 412]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const canvas = document.querySelector('canvas')!;
        return Math.abs(canvas.width / canvas.height - innerWidth / innerHeight) < 0.01;
      });
      await cameraSettled(page);
      await expect(page.locator('.ticket')).toHaveCount(room === 'terrace' ? 3 : 2);
      expect(await page.evaluate(() => window.__bistro!.camera!().framing)).toBe('dining');
      const readStudents = () => page.evaluate(ids => ids.map(id => ({
        type: window.__bistro!.spriteFrame!(id), clip: window.__bistro!.spriteClip!(id),
      })), state.guests.map(({ id }) => id));
      await expect.poll(readStudents).toEqual(state.guests.map(({ id }) => ({
        type: 'student', clip: expect.stringMatching(`^${lookOf('student', id)}-sit-front-0[12]$`),
      })));
      const students = await readStudents();
      expect(new Set(students.map(({ clip }) => clip!.split('-sit-')[0])).size).toBe(students.length);
      const guests = await page.evaluate(() => Object.entries(window.__bistro!.roomSignals!().boxes)
        .filter(([key]) => key.startsWith('guest-')).map(([, box]) => box));
      expect(guests).toHaveLength(room === 'terrace' ? 3 : 2);
      for (let i = 0; i < guests.length; i++) for (let j = i + 1; j < guests.length; j++) {
        const a = guests[i]!, b = guests[j]!;
        expect(a.left >= b.right - 0.5 || b.left >= a.right - 0.5 || a.top >= b.bottom - 0.5 || b.top >= a.bottom - 0.5).toBe(true);
      }
      if (width === 667 && room === 'terrace') {
        // The tables come before the dirty count, which the kitchen view and the overview show.
        const covered = await page.evaluate(() => {
          const hud = Array.from(document.querySelectorAll('.hud-top button, .hud-bottom button, .hud-actions button, .ticket, .ticket-more, .dev-panel > button'), element => element.getBoundingClientRect());
          return [1, 2, 3, 4, 5, 6, 7, 8].map(number => `table-${number}`).filter(id => {
            const table = window.__bistro!.targetRect!(id)!;
            return table.left < 0 || table.top < 0 || table.right > innerWidth || table.bottom > innerHeight
              || hud.some(box => table.left < box.right - 1 && box.left < table.right - 1 && table.top < box.bottom - 1 && box.top < table.bottom - 1);
          });
        });
        expect(covered).toEqual([]);
      }
      if (room === 'terrace') {
        // Three tickets fill the column, so the talk is behind the top line at either size.
        await expect(page.locator('.compact-story')).toHaveCount(0);
        await expect(page.locator('.talk .story-lines')).toHaveCount(0);
        await page.locator('.hud-info').tap();
        await expect(page.locator('.shift-panel .story-lines')).toContainText('Тераса готова');
        await page.getByRole('button', { name: 'Закрити', exact: true }).tap();
      }
      const capture = async (name: string) => {
        await page.screenshot({ path: info.outputPath(`${name}-${width}.png`) });
        if (width === 667) {
          const grey = await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
          await page.screenshot({ path: info.outputPath(`${name}-grey.png`) });
          await grey.evaluate(element => element.parentNode?.removeChild(element));
        }
      };
      await capture(room);
      if (room === 'hall') {
        // The same pans, orders and ware are visible from Lev's side.
        await page.getByRole('button', { name: /^Лев,/ }).tap();
        await cameraSettled(page);
        expect(await page.evaluate(() => window.__bistro!.camera!().framing)).toBe('kitchen');
        await capture('kitchen');
        expect(await cutPlaces(page)).toEqual([]);
        await page.getByRole('button', { name: /^Міра,/ }).tap();
        await cameraSettled(page);
      }
    }
  });
}

test('any three dishes on the pass lie apart', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  const state = awaitEggs(createGameState(1), 1);
  state.pass = [plated(100, 'fried-eggs'), plated(100, 'tea'), plated(100, 'toast')];
  takeWares(state);
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, state.guests.length);
  const overlapping = await page.evaluate(ids => {
    const places = [0, 1, 2].map(place => ids.map(id => ({ id, outline: window.__bistro!.passOutline!(id, place) })));
    // Two convex outlines are apart when a side of one of them has the whole other one beyond it.
    type Outline = { x: number; y: number }[];
    const apart = (a: Outline, b: Outline) => [a, b].some(one => one.some((from, i) => {
      const to = one[(i + 1) % one.length]!, side = (p: { x: number; y: number }) => (to.y - from.y) * p.x - (to.x - from.x) * p.y;
      return Math.max(...a.map(side)) < Math.min(...b.map(side)) || Math.max(...b.map(side)) < Math.min(...a.map(side));
    }));
    return [[0, 1], [0, 2], [1, 2]].flatMap(([i, j]) => places[i!]!.flatMap(a => places[j!]!
      .filter(b => !apart(a.outline, b.outline)).map(b => `${a.id} in place ${i} and ${b.id} in place ${j}`)));
  }, allDishes.map(({ id }) => id));
  expect(overlapping).toEqual([]);
});
