// What moves on the lane (T61): only while the game runs, only in sight, and never under a place or a mark.
import { createGameState } from '../../src/core/state';
import { weatherOf } from '../../src/core/district';
import { roomOf } from '../../src/core/room';
import { awaitEggs, pan } from '../unit/waiting';
import { cameraSettled, expect, resumeAfterGap, resumeWithLooks, seedSave, test, waitForLane } from './fixtures';
import type { Page } from '@playwright/test';

const views = { kitchen: /^Лев,/, dining: /^Міра,/, overview: /^Огляд/ } as const;
const poses = (page: Page) => page.evaluate(() => window.__bistro!.street!().map(({ id, pose }) => `${id} ${pose}`));
const tick = (page: Page) => page.evaluate(() => window.__bistro!.session!().tick);

/** A clear day's shift with two guests waiting, dishes on both burners and the board on the wall. */
async function shift(page: Page, built: readonly ('larger-hall' | 'terrace')[] = []) {
  let seed = 1;
  while (weatherOf(seed, 8).id !== 'clear') seed++;
  const fresh = createGameState(seed);
  fresh.day = 8;
  const state = awaitEggs(fresh, 2);
  state.built = [...built];
  state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
  state.items.push('second-burner', 'chalkboard');
  state.stations.stove = pan(875);
  state.stations.stove2 = pan(1000);
  Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, story: { learned: ['larger-hall'], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, state.guests.length);
  await waitForLane(page);
}

async function look(page: Page, view: keyof typeof views) {
  await page.getByRole('button', { name: views[view] }).tap();
  await cameraSettled(page);
}

/** Watches every frame for so many ticks: what moved, and whatever did so off the screen, under a place or under a mark. */
const watch = (page: Page, ticks: number) => page.evaluate(ticks => new Promise<{ moved: string[]; wrong: string[] }>(resolve => {
  const { session, street } = window.__bistro!, until = session!().tick + ticks;
  const moved = new Set<string>(), wrong = new Set<string>();
  let last = street!();
  const next = () => {
    const now = street!();
    now.forEach(({ id, pose, area, under }, i) => {
      if (pose === last[i]!.pose) return;
      moved.add(id);
      if (under.length) wrong.add(`${id} under ${under.join(', ')}`);
      if (area.right < 0 || area.left > innerWidth || area.bottom < 0 || area.top > innerHeight) wrong.add(`${id} off the screen`);
    });
    last = now;
    if (session!().tick >= until || session!().paused) resolve({ moved: [...moved], wrong: [...wrong] });
    else requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}), ticks);

for (const [name, built] of [['starting', []], ['whole', ['larger-hall', 'terrace']]] as const) {
  test(`the lane of the ${name} room moves only in sight and clear of places and marks`, async ({ page }) => {
    await shift(page, built);
    const seen = { kitchen: ['crown-3', 'laundry'], dining: name === 'whole' ? ['laundry'] : ['crown-2'], overview: ['crown-2', 'crown-3', 'laundry', 'smoke', 'cloud'] };
    for (const view of ['overview', 'kitchen', 'dining'] as const) {
      await look(page, view);
      const moved = new Set<string>();
      await expect.poll(async () => {
        await resumeAfterGap(page);
        const watched = await watch(page, 15);
        expect(watched.wrong).toEqual([]);
        watched.moved.forEach(id => moved.add(id));
        return seen[view].filter(id => !moved.has(id));
      }).toEqual([]);
    }
  });
}

test('a pause holds the lane, and it goes on from there', async ({ page }) => {
  await shift(page);
  await look(page, 'overview');
  await watch(page, 10);
  await page.locator('.pause-button').tap();
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  await expect(dialog).toBeVisible();
  const held = await poses(page), at = await tick(page);
  await page.waitForTimeout(1000);
  expect(await poses(page)).toEqual(held);
  expect(await tick(page)).toBe(at);
  await dialog.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(async () => (await poses(page)).filter((pose, i) => pose !== held[i]).length).toBeGreaterThan(3);
});

test('reduced motion shows the lane as a still picture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await shift(page);
  await look(page, 'overview');
  const held = await poses(page), at = await tick(page);
  expect(held.length).toBeGreaterThan(10);
  await expect.poll(async () => {
    await resumeAfterGap(page);
    return tick(page);
  }).toBeGreaterThan(at + 20);
  expect(await poses(page)).toEqual(held);
});
