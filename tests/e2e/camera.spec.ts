import { awaitEggs } from '../unit/waiting';
import {
  advanceUntil, cameraSettled, expect, gateFrames, heroes, holdMidSwitch, releaseFrames,
  playMorning, savedSlots, seedSave, targetPoint, test, ticksLeft, watchArrival,
} from './fixtures';
import { startLayout } from '../../src/content/layout';
import { createGameState } from '../../src/core/state';

test('the kitchen fills the phone and its stations clear the HUD', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await cameraSettled(page);
  await expect(page.locator('.tickets')).toHaveCount(0);
  const ids = startLayout.entries.filter(entry => entry.zone === 'kitchen' && !entry.item).map(entry => entry.id);
  const result = await page.evaluate(ids => {
    const game = window.__bistro!;
    const canvas = document.querySelector('canvas')!;
    const bounds = canvas.getBoundingClientRect();
    const hud = [...document.querySelectorAll('.hud-info, .hud button, .back-button, .dev-panel > button, .hint-card, .toasts > *, .side-column > *, .fullscreen-note')].map(el => el.getBoundingClientRect()).filter(box => box.width && box.height);
    return {
      scale: game.camera!().zoom * bounds.height / canvas.height,
      covered: ids.filter(id => {
        const station = game.targetRect!(id)!;
        return hud.some(box => station.left < box.right && station.right > box.left && station.top < box.bottom && station.bottom > box.top);
      }),
    };
  }, ids);
  await page.screenshot({ path: test.info().outputPath('kitchen.png') });
  expect(result.scale).toBeGreaterThanOrEqual(1.08);
  expect(result.covered).toEqual([]);
});

for (const size of ['', '960x540', '1280x720']) {
  test(`${size || 'auto'}: camera switches, resizes and restores before the paused draw`, async ({ page }) => {
    await page.goto(`/?renderer=canvas${size ? '&size=' + size : ''}`);
    await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await playMorning(page);
    await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.())).not.toBeUndefined();
    const camera = () => page.evaluate(() => window.__bistro!.camera!());
    await cameraSettled(page);
    const canvasSize = () => page.locator('canvas').evaluate((el: HTMLCanvasElement) => `${el.width}x${el.height}`);
    expect(await canvasSize()).toBe(size || '1948x900');
    const initial = await camera();
    expect(initial.framing).toBe('kitchen');
    const gameCount = await page.evaluate(() => window.__bistro!.games);
    const point = await targetPoint(page, 'fridge');
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForFunction(() => !!window.__bistro!.heroes!()[0]!.walk);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__bistro!.heroes!()[0]!.walk)).not.toBeNull();
    expect(await camera()).toEqual(initial);
    await page.getByRole('button', { name: 'Міра, готова' }).tap();
    await page.waitForTimeout(70);
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await expect.poll(async () => (await camera()).framing).toBe('overview');
    await page.waitForTimeout(300);
    const overview = await camera();
    expect(overview.zoom).toBeLessThan(initial.zoom);
    await page.setViewportSize({ width: 740, height: 360 });
    await expect.poll(() => page.evaluate(() => window.__bistro!.games)).toBe(gameCount);
    await page.waitForTimeout(300);
    await expect.poll(canvasSize).toBe(size || '1850x900');
    const resized = await camera();
    await page.screenshot({ path: test.info().outputPath('camera.png') });
    await expect.poll(async () => (await savedSlots(page)).primary?.state.view).toBe('overview');
    await page.reload();
    await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.getByRole('button', { name: 'Продовжити' }).tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.().framing)).toBe('overview');
    await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBe(1);
    const restored = await camera();
    expect(restored.x).toBeCloseTo(resized.x, 3);
    expect(restored.y).toBeCloseTo(resized.y, 3);
    expect(restored.zoom).toBeCloseTo(resized.zoom, 3);
    expect((await page.evaluate(() => window.__bistro!.loopCounts!())).draws).toBe(1);
  });
}

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  test(`the room stands still while panels open over it at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    const state = awaitEggs(createGameState(1));
    state.wares.plate.dirty = 2;
    state.wares.plate.clean -= 2;
    Object.assign(state, { phase: 'service', phaseStartTick: state.tick, story: { learned: [], opened: [], hints: false } });
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await page.getByRole('button', { name: 'Зрозуміло' }).tap();
    await cameraSettled(page);
    const camera = () => page.evaluate(() => { const { x, y, zoom } = window.__bistro!.camera!(); return { x, y, zoom }; });
    const still = await camera();
    // Mira's work asked of Lev brings the offer to switch, and the washing its panel.
    const table = await targetPoint(page, 'table-1');
    await page.touchscreen.tap(table.x, table.y);
    await expect(page.locator('.switch-prompt')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await camera()).toEqual(still);
    const sink = await targetPoint(page, 'sink');
    await page.touchscreen.tap(sink.x, sink.y);
    await advanceUntil(page, () => page.locator('.task-panel').isVisible()).toBe(true);
    await page.waitForTimeout(300);
    expect(await camera()).toEqual(still);
    await page.screenshot({ path: test.info().outputPath('panel.png') });
  });
}

test('reduced motion snaps between zones', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.().framing)).toBe('kitchen');
  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.().framing)).toBe('dining');
  const camera = await page.evaluate(() => window.__bistro!.camera!());
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__bistro!.camera!())).toEqual(camera);
});

test('a tap during a switch hits what was last drawn', async ({ page }) => {
  await gateFrames(page);
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.().framing)).toBe('kitchen');
  const camera = () => page.evaluate(() => window.__bistro!.camera!());
  const kitchen = await camera();
  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await expect.poll(async () => (await camera()).framing).toBe('dining');
  await cameraSettled(page);
  const dining = await camera();
  await page.getByRole('button', { name: 'Лев, готовий' }).tap();
  await expect.poll(async () => (await camera()).framing).toBe('kitchen');
  await cameraSettled(page);

  await holdMidSwitch(page, 'dining', kitchen.x, () => page.getByRole('button', { name: 'Міра, готова' }).tap());
  const drawn = await camera();
  expect(drawn.x).toBeGreaterThan(kitchen.x);
  expect(drawn.x).toBeLessThan(dining.x);
  // The middle of table-1's sprite, placed on screen by the transform that was drawn.
  const point = await page.evaluate(({ x, y, zoom }) => {
    const canvas = document.querySelector('canvas')!;
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + rect.width / 2 + (592 - x) * zoom * rect.width / canvas.width, y: rect.top + rect.height / 2 + (259 - y) * zoom * rect.height / canvas.height };
  }, drawn);
  // Move the camera without letting it draw: the tap must still resolve against the drawn frame.
  await page.evaluate(() => window.__bistro!.setCamera!(2, 200, 100));
  await page.touchscreen.tap(point.x, point.y);
  expect(await page.evaluate(() => window.__bistro!.selected)).toBe('table-1');
  const ordered = await heroes(page);
  expect(ordered[1]!.walk?.targetId).toBe('table-1');
  expect(ordered[0]!.walk).toBeNull();
});

// Q03 (TR §8): portraits switched faster than the camera moves, with both heroes under way.
const route = (cells: string) => cells.split(' ').map((cell) => {
  const [x, y] = cell.split(',').map(Number);
  return { x: x!, y: y! };
});

/**
 * Both heroes on long winding walks of over 5 s, so that they outlast the taps on a busy machine.
 * Hero-1 stays low in the kitchen, at least 4 cells from the fridge until the walk is nearly over.
 */
function longWalks() {
  const state = createGameState(0);
  state.view = 'overview';
  state.characters = [
    { id: 'hero-1', cell: { x: 4, y: 2 }, walk: { targetId: 'counter', stepTicks: 0, path: route('4,3 4,4 4,5 4,6 4,7 3,7 3,6 3,5 3,4 2,4 2,5 2,6 2,7 1,7 1,6 1,5 1,4') }, task: null, carrying: null },
    { id: 'hero-2', cell: { x: 10, y: 5 }, walk: { targetId: 'pass', stepTicks: 0, path: route('10,4 10,3 10,2 10,1 9,1 9,2 9,3 9,4 9,5 9,6 9,7 8,7 8,6 7,6 7,5 7,4 7,3 7,2 6,2') }, task: null, carrying: null },
  ];
  return state;
}

for (const fps of [60, 30]) {
  test(`${fps} FPS cap: 20 rapid switches during walks, a tap mid-switch and a paused overview restore`, async ({ page }) => {
    await gateFrames(page);
    // The walks last seconds of real time, so this one takes the canvas that is quickest to paint.
    await page.goto(`/?renderer=canvas&size=960x540&fps=${fps}`);
    const camera = () => page.evaluate(() => window.__bistro!.camera!());
    const session = () => page.evaluate(() => window.__bistro!.session!());
    const tapAt = (point: { x: number; y: number }) => page.touchscreen.tap(point.x, point.y);
    const portraits = ['Лев', 'Міра'].map((name) => page.getByRole('button', { name: new RegExp(`^${name},`) }));
    const overviewButton = page.getByRole('button', { name: 'Огляд' });
    const resume = page.getByRole('button', { name: 'Продовжити' });
    /** From the title into the saved game, which waits paused. */
    const open = async () => {
      await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
      await resume.tap();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
    };

    await expect(page.getByRole('button', { name: 'Грати' })).toBeVisible();
    await seedSave(page, longWalks());
    await page.reload();
    await open();
    const overview = await camera();
    expect(overview.framing).toBe('overview');
    await resume.tap();
    await portraits[0]!.tap();
    await cameraSettled(page);
    const kitchen = await camera();
    expect(kitchen.framing).toBe('kitchen');

    // Portrait centres, read once: a locator tap waits for stability and is not rapid.
    const centres = await Promise.all(portraits.map(async (portrait) => {
      const box = (await portrait.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }));
    await page.evaluate(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      const hud = document.querySelector('.hud-bottom')!;
      new MutationObserver(() => {
        seen.push([...hud.querySelectorAll('.hero > button[aria-pressed="true"]')].map((button) => ({ Лев: 1, Міра: 2 })[button.getAttribute('aria-label')!.split(',')[0]!]).join());
      }).observe(hud, { attributeFilter: ['aria-pressed'], subtree: true });
    });
    /** Each walking hero's arrival tick, which only a lost, repeated or reset step would move. */
    const arrivals = () => page.evaluate(() => ({
      tick: window.__bistro!.session!().tick,
      walks: window.__bistro!.heroes!().map(({ walk }) => walk),
    })).then(({ tick, walks }) => ({ tick, due: walks.map((walk) => walk && { target: walk.targetId, at: tick + ticksLeft(walk) }) }));
    const before = await arrivals();
    expect(before.due.map((walk) => walk?.target)).toEqual(['counter', 'pass']);

    for (let i = 0; i < 19; i++) {
      await tapAt(centres[(i + 1) % 2]!);
      // One frame each, so the camera keeps being retargeted on its way.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    }
    // Let the 19th switch get on its way to the dining room, with the fridge still on the screen, then turn back with the 20th.
    await page.waitForFunction((x) => {
      const { framing, x: now } = window.__bistro!.camera!();
      return framing === 'dining' && now > x + 30;
    }, kitchen.x);
    await holdMidSwitch(page, 'kitchen', kitchen.x, () => tapAt(centres[0]!));

    const drawn = await camera();
    expect(drawn.x).toBeGreaterThan(kitchen.x);
    const fridge = (await page.evaluate(() => window.__bistro!.targetPoint!('fridge')))!;
    const held = await heroes(page);
    const during = await arrivals();
    await tapAt(fridge);
    const ordered = await heroes(page);
    expect(await page.evaluate(() => window.__bistro!.selected)).toBe('fridge');
    await releaseFrames(page);

    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(Array.from({ length: 20 }, (_, i) => i % 2 ? '1' : '2'));
    // Both walks went on through the switches, neither restarted nor duplicated.
    expect(during.tick).toBeGreaterThan(before.tick);
    expect(during.due).toEqual(before.due);
    // The tap belongs to the active hero alone, who finishes any begun step first.
    const replaced = held[0]!.walk!;
    expect(ordered[0]!.walk?.targetId).toBe('fridge');
    expect(ordered[0]!.cell).toEqual(held[0]!.cell);
    expect(ordered[0]!.walk?.stepTicks).toBe(replaced.stepTicks);
    // Between two steps there is none to finish, and the new route may leave another way.
    if (replaced.stepTicks > 0) expect(ordered[0]!.walk?.path[0]).toEqual(replaced.path[0]);
    expect(ordered[1]).toEqual(held[1]);

    await cameraSettled(page);
    const final = await camera();
    expect(final.framing).toBe('kitchen');
    for (const key of ['x', 'y', 'zoom'] as const) expect(final[key]).toBeCloseTo(kitchen[key], 3);
    expect((await session()).reasons).toEqual([]);

    await overviewButton.tap();
    await page.getByRole('button', { name: 'Пауза' }).tap();
    const frozen = { tick: (await session()).tick, heroes: await heroes(page) };
    expect(frozen.heroes[0]!.walk?.targetId).toBe('fridge');
    await expect.poll(async () => {
      const state = (await savedSlots(page)).primary?.state;
      return state && { view: state.view, active: state.activeCharacterId, tick: state.tick, heroes: state.characters };
    }).toEqual({ view: 'overview', active: 'hero-1', ...frozen });

    await page.reload();
    await open();
    const restored = await camera();
    expect(restored.framing).toBe('overview');
    for (const key of ['x', 'y', 'zoom'] as const) expect(restored[key]).toBeCloseTo(overview[key], 3);
    expect({ tick: (await session()).tick, heroes: await heroes(page) }).toEqual(frozen);
    await expect(overviewButton).toHaveAttribute('aria-pressed', 'true');
    await expect(portraits[0]!).toHaveAttribute('aria-pressed', 'true');
    await expect(portraits[1]!).toHaveAttribute('aria-pressed', 'false');
    await page.screenshot({ path: test.info().outputPath('restored-overview.png') });

    const arrival = watchArrival(page, 0);
    await resume.tap();
    expect((await arrival).cell).toEqual({ x: 1, y: 1 });
  });
}
