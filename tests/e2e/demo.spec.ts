// The R1 demo script (Roadmap §4) played through in one go on a toast: assemble, switch, cook, hide and reload.
import type { Page } from '@playwright/test';
import { collect, expect, heroes, prepareDiningWalk, savedSlots, setHidden, targetPoint, test, startSeeded, ticksLeft, watchArrival } from './fixtures';

const session = (page: Page) => page.evaluate(() => window.__bistro!.session!());
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const pauseDialog = (page: Page) => page.getByRole('dialog', { name: 'Пауза' });
const pad = (page: Page) => page.locator('.task-pad');
const work = async (page: Page) => (await heroes(page))[0]!.task;
const completions = (page: Page) => page.evaluate(() => (window as unknown as { completions: number }).completions);

async function tapTarget(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

/** One swipe across the pad, then the wait until its boost is spent, so the next one counts. */
async function swipe(page: Page) {
  const box = (await pad(page).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await work(page))?.boostTicks ?? 0, { intervals: [20] }).toBe(0);
}

async function finishWork(page: Page) {
  await expect(pad(page)).toBeVisible();
  // The work also goes on by itself, so the pad may leave before a swipe can land.
  await expect.poll(async () => {
    if (await work(page)) await swipe(page).catch(async (error) => { if (await work(page)) throw error; });
    return work(page);
  }, { intervals: [20] }).toBeNull();
}

/** Hides the page for a minute of its own clock and comes back to the pause screen. Returns the frozen tick. */
async function hideForAWhile(page: Page) {
  await setHidden(page, true);
  await expect(pauseDialog(page)).toBeVisible();
  const { tick } = await session(page);
  const before = await heroes(page);
  await page.evaluate(() => {
    const now = performance.now.bind(performance);
    Object.defineProperty(performance, 'now', { configurable: true, value: () => now() + 60_000 });
  });
  await page.waitForTimeout(1500);
  expect((await session(page)).tick).toBe(tick);
  expect(await heroes(page)).toEqual(before);
  await setHidden(page, false);
  await expect(pauseDialog(page)).toBeVisible();
  expect((await session(page)).tick).toBe(tick);
  return tick;
}

/** From the title after a reload: the saved game, shown paused at its saved tick. */
async function restore(page: Page) {
  await button(page, 'Продовжити').tap();
  await expect(pauseDialog(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__bistro?.heroes?.().length)).toBe(2);
  const { state } = (await savedSlots(page)).primary!;
  await page.waitForTimeout(500);
  expect(await session(page)).toMatchObject({ tick: state.tick, paused: true, reasons: ['restored'] });
  expect(await heroes(page)).toEqual(state.characters);
  return state;
}

// Its taps race walks and passive work, so it runs alone after the rest.
test('the demo script: assemble, switch, cook, hide and reload without losing or repeating anything', { tag: '@timing' }, async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
    // Counts the times hero 1's task ends, in this document.
    let working = false;
    Object.assign(window, { completions: 0 });
    const watch = () => {
      const hero = window.__bistro?.heroes?.()[0];
      if (hero) {
        if (working && !hero.task) (window as unknown as { completions: number }).completions++;
        working = !!hero.task;
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  await startSeeded(page, 'toast');
  await collect(page);
  await expect.poll(() => completions(page)).toBe(1);

  // Assemble half, switch, send hero 2 on an errand, return and finish.
  await tapTarget(page, 'counter');
  await expect(pad(page)).toBeVisible();
  while ((await work(page))!.progress < 90) await swipe(page);
  const half = (await work(page))!.progress;
  expect(half).toBeLessThan(150);
  await button(page, /^Міра,/).tap();
  await expect(page.locator('.task-panel')).toHaveCount(0);
  expect((await work(page))!.mode).toBe('passive');
  await tapTarget(page, 'cash-desk');
  await expect.poll(async () => (await heroes(page))[1]!.walk?.targetId).toBe('cash-desk');
  await button(page, /^Лев,/).tap();
  expect((await work(page))!.progress).toBeGreaterThanOrEqual(half);
  await finishWork(page);
  await expect.poll(() => completions(page)).toBe(2);

  // Put the toast on, hide for a while and continue.
  await tapTarget(page, 'stove');
  await expect(page.getByText('Тост із сиром на плиті')).toBeVisible();
  const hidden = await hideForAWhile(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(hidden);
  const pan = (await savedSlots(page)).primary!.state.stations.stove!;
  expect(pan.food.dishId).toBe('toast');
  await button(page, 'Продовжити').tap();
  await expect.poll(async () => (await session(page)).tick).toBeGreaterThan(hidden);
  expect((await session(page)).tick).toBeLessThan(hidden + 20);

  // Reload mid-walk, after the page was put away as a phone does before it drops it.
  const { pass } = await prepareDiningWalk(page);
  await page.touchscreen.tap(pass.x, pass.y);
  await page.waitForFunction(() => (window.__bistro!.heroes!()[1]!.walk?.path.length ?? 7) < 7);
  const away = await hideForAWhile(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(away);
  await page.reload();
  const midWalk = await restore(page);
  expect(midWalk.tick).toBe(away);
  expect(midWalk.stations.stove).toEqual(pan);
  expect(midWalk.characters[0]!.task).toBeNull();
  const walk = midWalk.characters[1]!.walk!;
  expect(walk.targetId).toBe('pass');
  // The restored hero is drawn where its saved step had got to.
  const { sprite, foot } = await page.evaluate(() => ({
    sprite: window.__bistro!.spritePosition!('hero-2')!,
    foot: window.__bistro!.heroes!()[1]!.foot,
  }));
  expect(sprite.x).toBeCloseTo(400 + (foot.x - foot.y) * 32, 5);
  expect(sprite.y).toBeCloseTo(105 + (foot.x + foot.y) * 16, 5);
  const arrival = watchArrival(page, 1);
  await button(page, 'Продовжити').tap();
  // The restored walk holds a cell before the pass, and the hero on its other side has cells of his own.
  await button(page, /^Лев,/).tap();
  await tapTarget(page, 'pass');
  await page.waitForFunction(() => { const { cell, walk } = window.__bistro!.heroes!()[0]!; return !walk && cell.x === 4; });
  const { lastWalking, arrived, cell } = await arrival;
  expect(lastWalking).toBeLessThan(away + ticksLeft(walk));
  expect(arrived).toBeGreaterThanOrEqual(away + ticksLeft(walk));
  expect(cell).toEqual(walk.path.at(-1));

  // The same toast comes off the stove, once.
  await page.waitForFunction((ready) => window.__bistro!.session!().tick >= ready, pan.startTick + 100, { timeout: 20_000 });
  await tapTarget(page, 'stove');
  await expect(page.getByText('Тост із сиром готовий · 100')).toBeVisible();

  // Reload mid-gesture while plating it: the finger is still down on the pad when the page goes.
  await tapTarget(page, 'counter');
  await expect(pad(page)).toBeVisible();
  await swipe(page);
  // A browser may drop the write made while the page unloads, so first wait for an autosave of this
  // work, taken after the finished swipe's boost ran out.
  const committed = async () => (await savedSlots(page)).primary!.state.characters[0]!.task;
  await expect.poll(async () => {
    const task = await committed();
    return !!task && task.progress > 0 && task.boostTicks === 0;
  }, { intervals: [50] }).toBe(true);
  const kept = (await committed())!.progress;
  const box = (await pad(page).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 45, box.y + box.height / 2, { steps: 4 });
  await page.reload();
  const midGesture = await restore(page);
  expect(midGesture.stations.stove).toBeNull();
  const restored = midGesture.characters[0]!.task!;
  expect(restored).toMatchObject({ operationId: 'assemble', dishId: 'toast', mode: 'manual', boostTicks: 0 });
  expect(restored.progress).toBeGreaterThanOrEqual(kept);
  await button(page, 'Продовжити').tap();
  await expect(pad(page)).toBeVisible();
  // The rest of the old swipe belongs to nobody: lifting the finger is not a stroke.
  await page.mouse.move(box.x + 90, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  expect((await work(page))!.boostTicks).toBe(0);
  await finishWork(page);
  // Counted anew since the reload: the plating alone.
  await expect.poll(() => completions(page)).toBe(1);
  await page.waitForTimeout(500);
  expect(await completions(page)).toBe(1);
  expect(await work(page)).toBeNull();
  // One toast from one portion, plated once.
  expect((await heroes(page))[0]!.carrying).toMatchObject({ dishId: 'toast', stepsDone: 4 });
});
