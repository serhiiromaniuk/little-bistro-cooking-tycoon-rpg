// What moves on the lane (T61): only while the game runs, only in sight, and never under a place or a mark.
import { createGameState } from '../../src/core/state';
import { weatherOf } from '../../src/core/district';
import { roomOf } from '../../src/core/room';
import { awaitEggs, pan } from '../unit/waiting';
import { canvasHeight, expect, resumeAfterGap, resumeWithLooks, screens, seedSave, setScreen, test, waitForLane } from './fixtures';
import type { Page } from '@playwright/test';

const views = { kitchen: /^Лев,/, dining: /^Міра,/, overview: /^Огляд/ } as const;
const poses = (page: Page) => page.evaluate(() => window.__bistro!.street!().map(({ id, pose }) => `${id} ${pose}`));
const tick = (page: Page) => page.evaluate(() => window.__bistro!.session!().tick);

/**
 * A clear day's shift with two guests waiting, dishes on both burners and the board on the wall. With `held` it
 * stays as restored, behind the pause.
 */
async function shift(page: Page, built: readonly ('larger-hall' | 'terrace')[] = [], held = false) {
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
  if (held) await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  else await resumeWithLooks(page, state.guests.length);
  await waitForLane(page);
}

/** What the player would see: each part that is drawn on the screen, and whatever it lies under. */
const lane = (page: Page) => page.evaluate(() => window.__bistro!.street!());
const covered = async (page: Page) => (await lane(page)).filter(({ under }) => under.length).map(({ id, under }) => `${id} under ${under}`);

async function look(page: Page, view: keyof typeof views) {
  await page.getByRole('button', { name: views[view] }).tap();
  // A slow renderer can pause the game on the way, where the camera never settles.
  await expect.poll(async () => {
    await resumeAfterGap(page);
    return page.evaluate(() => window.__bistro!.camera!().settled);
  }).toBe(true);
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

for (const screen of screens) {
  test(`what the camera leaves waits for it, the visitor too, at ${screen.width}×${screen.height} in ${screen.sharpness}`, async ({ page }) => {
    // Ten seconds go by before the first visitor, on every engine.
    test.slow();
    await setScreen(page, screen);
    // The first visitor is the cat, due after ten seconds on a wall that the kitchen view does not show.
    await page.addInitScript(() => { window.streetRandom = () => 0; });
    await shift(page);
    expect(await canvasHeight(page)).toBe(screen.sharpness === 'high' ? 900 : 720);
    await look(page, 'overview');
    const inView = async () => (await lane(page)).filter(part => part.inView && !part.id.startsWith('glint')).map(({ id }) => id);
    await expect.poll(async () => {
      await resumeAfterGap(page);
      return await inView();
    }, { timeout: 30_000, intervals: [100] }).toContain('visitors');
    const shown = await inView();
    await look(page, 'kitchen');
    const left = (await lane(page)).filter(part => shown.includes(part.id) && !part.inView).map(({ id }) => id);
    expect(left).toContain('visitors');
    const held = async () => (await lane(page)).filter(({ id }) => left.includes(id)).map(({ id, pose }) => `${id} ${pose}`);
    const before = await held();
    await resumeAfterGap(page);
    const watched = await watch(page, 30);
    expect(await held()).toEqual(before);
    expect(watched.moved.length).toBeGreaterThan(0);
    expect(watched.wrong.filter(line => /^(visitors|glint)/.test(line))).toEqual([]);
    await look(page, 'overview');
    await expect.poll(async () => {
      await resumeAfterGap(page);
      return (await held()).filter((pose, i) => pose === before[i]);
    }).toEqual([]);
    // A tree by the counter may stand still under it; what walks or glints is never left drawn under anything.
    expect((await covered(page)).filter(line => /^(visitors|glint)/.test(line))).toEqual([]);
  });
}

test('a restored game is laid clear of places and marks before it takes a step', async ({ page }) => {
  await shift(page, ['larger-hall', 'terrace'], true);
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  const at = await tick(page);
  expect((await lane(page)).filter(({ inView }) => inView).length).toBeGreaterThan(3);
  expect((await lane(page)).filter(({ id, under }) => id.startsWith('glint') && under.length)).toEqual([]);
  expect(await tick(page)).toBe(at);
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
  expect((await lane(page)).filter(({ id, under }) => id.startsWith('glint') && under.length)).toEqual([]);
});
