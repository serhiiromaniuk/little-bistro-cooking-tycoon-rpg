import { alone, cameraSettled, expect, heroes, seedSave, targetPoint, test, playMorning, startNewGame } from './fixtures';
import { createGameState } from '../../src/core/state';
import { startLayout } from '../../src/content/layout';
import type { Guest } from '../../src/core/guests';
import type { Page } from '@playwright/test';

async function zoomAfterDraw(page: Page) {
  const before = await page.evaluate(() => {
    const game = window.__bistro!;
    game.setCamera!(1.1, 20, 10);
    return game.loopCounts!().draws;
  });
  // Phaser updates its camera matrix on render. A capped frame may skip a browser callback.
  await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBeGreaterThan(before);
}

for (const renderer of ['webgl', 'canvas'] as const) {
  for (const scene of ['base', 'stress'] as const) {
    test(`${renderer} ${scene}: touch selects frontmost targets and HUD consumes taps`, alone(renderer), async ({ page }) => {
      await page.goto(`/?renderer=${renderer}&scene=${scene}`);
      await playMorning(page);
      await expect.poll(() => page.evaluate(() => window.__bistro?.actorCount)).toBe(scene === 'base' ? 2 : 22);
      await page.getByRole('button', { name: 'Пауза' }).tap();
      expect(await page.evaluate(() => window.__bistro?.selected)).toBeNull();
      await page.getByRole('button', { name: 'Продовжити' }).tap();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await page.evaluate(() => window.__bistro?.selected)).toBeNull();
      await page.getByRole('button', { name: 'Огляд' }).tap();
      for (const id of ['fridge', 'table-2', 'hero-1']) {
        if (id === 'hero-1') await page.waitForFunction(() => !window.__bistro!.heroes!()[0]!.walk);
        const point = await targetPoint(page, id);
        await page.touchscreen.tap(point.x, point.y);
        await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(id);
      }
      // hero-1 stands beside this overlap once arrived; read it only then.
      await page.waitForFunction(() => !window.__bistro!.heroes!()[0]!.walk);
      await cameraSettled(page);
      const overlap = await page.evaluate(() => window.__bistro!.overlap!());
      expect(overlap).not.toBeNull();
      expect(overlap!.front).toBe('cutting-board');
      expect(overlap!.behind).toBe('fridge');
      await page.touchscreen.tap(overlap!.x, overlap!.y);
      await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(overlap!.front);
      await zoomAfterDraw(page);
      // That tap sent hero-1 on to the cutting board, across the same spot.
      await page.waitForFunction(() => !window.__bistro!.heroes!()[0]!.walk);
      const zoomedOverlap = await page.evaluate(() => window.__bistro!.overlap!());
      expect(zoomedOverlap).not.toBeNull();
      await page.touchscreen.tap(zoomedOverlap!.x, zoomedOverlap!.y);
      await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(zoomedOverlap!.front);
      const transformed = await targetPoint(page, 'table-2');
      await page.touchscreen.tap(transformed.x, transformed.y);
      await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe('table-2');
      await page.getByRole('button', { name: 'Огляд' }).tap();
      expect(await page.evaluate(() => window.__bistro?.selected)).toBe('table-2');
    });
  }
}

for (const renderer of ['webgl', 'canvas'] as const) {
  test(`${renderer} draws all three views and survives re-entry`, alone(renderer), async ({ page }, testInfo) => {
    await page.goto(`/?renderer=${renderer}`);
    // lifecycle.spec exercises the 20-visit resource check. Here check both renderers on re-entry.
    await playMorning(page);
    await expect.poll(() => page.evaluate(() => window.__bistro?.renderer)).toBe(renderer);
    await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(1);
    await expect(page.locator('canvas')).toHaveCount(1);
    await cameraSettled(page);
    const screenshot = await page.locator('canvas').screenshot();
    const colors = await page.evaluate(async (base64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${base64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const colors = new Set<string>();
      for (let i = 0; i < data.length; i += 40) colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      return colors.size;
    }, screenshot.toString('base64'));
    expect(colors).toBeGreaterThan(20);
    await page.screenshot({ path: testInfo.outputPath('kitchen-focus.png') });
    await page.getByRole('button', { name: 'Міра, готова' }).tap();
    await cameraSettled(page);
    await page.screenshot({ path: testInfo.outputPath('dining-focus.png') });
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    await page.screenshot({ path: testInfo.outputPath('overview.png') });
    await page.getByRole('button', { name: 'Назад' }).tap();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(0);
    await startNewGame(page);
    await expect.poll(() => page.evaluate(() => window.__bistro?.renderer)).toBe(renderer);
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(1);
  });
}

test('zoomed taps order the active hero and feet follow interpolated core positions', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.heroes?.().length)).toBe(2);
  await zoomAfterDraw(page);
  const tap = async (id: string) => {
    const point = await targetPoint(page, id);
    await page.touchscreen.tap(point.x, point.y);
  };
  const sample = () => page.evaluate(() => {
    const heroes = window.__bistro!.heroes!();
    return heroes.map(hero => ({ ...hero, sprite: window.__bistro!.spritePosition!(hero.id)! }));
  });
  const verify = (heroes: Awaited<ReturnType<typeof sample>>) => {
    for (const hero of heroes) {
      expect(hero.sprite.x).toBeCloseTo(400 + (hero.foot.x - hero.foot.y) * 32, 5);
      expect(hero.sprite.y).toBeCloseTo(105 + (hero.foot.x + hero.foot.y) * 16, 5);
    }
  };
  verify(await sample());
  expect(await page.evaluate(() => [window.__bistro!.spriteFrame!('hero-1'), window.__bistro!.spriteFrame!('hero-2')])).toEqual(['lev', 'mira']);
  await tap('fridge');
  await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe('fridge');
  // A tap creates the walk immediately, before the first frame can draw its new foot.
  await page.waitForFunction(() => {
    const walk = window.__bistro!.heroes!()[0]!.walk;
    return walk?.targetId === 'fridge' && walk.stepTicks > 0;
  });
  const moving = await sample();
  verify(moving);
  expect(await page.evaluate(() => window.__bistro!.spriteFrame!('hero-1'))).toBe('lev');
  expect(moving[1]!.walk).toBeNull();
  expect(moving[1]!.cell).toEqual({ x: 7, y: 4 });
  await expect.poll(async () => (await sample())[0]!.walk, { timeout: 5000 }).toBeNull();
  const arrived = await sample();
  verify(arrived);
  expect(arrived[0]!.cell).toEqual({ x: 1, y: 1 });
  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await expect(page.getByRole('button', { name: 'Міра, готова' })).toHaveAttribute('aria-pressed', 'true');
  await tap('table-1');
  await page.waitForFunction(() => {
    const walk = window.__bistro!.heroes!()[1]!.walk;
    return walk?.targetId === 'table-1' && walk.stepTicks > 0;
  });
  const second = await sample();
  verify(second);
  expect(second[0]!.walk).toBeNull();
  const screenshot = test.info().outputPath('walking-scene.png');
  await page.screenshot({ path: screenshot });
  await test.info().attach('walking-scene', { path: screenshot, contentType: 'image/png' });
});

test('a tap on the other hero\'s work names whose it is and orders nobody, also in overview', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  const overview = page.getByRole('button', { name: 'Огляд' });
  const prompt = page.locator('.switch-prompt');
  const tap = async (id: string) => {
    const point = await targetPoint(page, id);
    await page.touchscreen.tap(point.x, point.y);
  };
  await overview.tap();
  await cameraSettled(page);
  const before = await heroes(page);
  await tap('table-1');
  await expect(prompt).toContainText('Це робота Міри');
  expect(await heroes(page)).toEqual(before);
  await expect(page.getByRole('button', { name: 'Лев, готовий' })).toHaveAttribute('aria-pressed', 'true');
  await expect(overview).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: test.info().outputPath('switch-prompt.png') });

  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await expect(prompt).toHaveCount(0);
  await overview.tap();
  await tap('fridge');
  await expect(prompt).toContainText('Це робота Лева');
  expect(await heroes(page)).toEqual(before);
  await tap('table-1');
  await expect(prompt).toHaveCount(0);
  const after = await heroes(page);
  expect(after[1]!.walk?.targetId).toBe('table-1');
  expect(after[0]).toEqual(before[0]);
});

test('the active hero wins a tap over a station drawn across them, at both zooms', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  const fridge = await targetPoint(page, 'fridge');
  await page.touchscreen.tap(fridge.x, fridge.y);
  await page.waitForFunction(() => {
    const { cell, walk } = window.__bistro!.heroes!()[0]!;
    return !walk && cell.x === 1 && cell.y === 1;
  });
  // The fridge stands one row nearer the front than the hero using it, so it is drawn on top.
  const overlap = () => page.evaluate(() => {
    const a = window.__bistro!.targetRect!('hero-1')!, b = window.__bistro!.targetRect!('fridge')!;
    const left = Math.max(a.left, b.left), right = Math.min(a.right, b.right);
    const top = Math.max(a.top, b.top), bottom = Math.min(a.bottom, b.bottom);
    return right - left > 10 && bottom - top > 10 ? { x: (left + right) / 2, y: (top + bottom) / 2 } : null;
  });
  for (const zoom of ['focus', 'overview']) {
    if (zoom === 'overview') await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    const point = await overlap();
    expect(point).not.toBeNull();
    const station = await targetPoint(page, 'fridge');
    await page.touchscreen.tap(station.x, station.y);
    await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe('fridge');
    await page.touchscreen.tap(point!.x, point!.y);
    await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe('hero-1');
    // Tapping the active hero returns to focus, like their portrait.
    await expect(page.getByRole('button', { name: 'Огляд' })).toHaveAttribute('aria-pressed', 'false');
  }
});

test('portrait status follows a walk from departure through arrival', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  const idle = page.getByRole('button', { name: 'Лев, готовий' });
  await expect(idle).toBeVisible();
  const point = await targetPoint(page, 'fridge');
  await page.touchscreen.tap(point.x, point.y);
  await expect(page.getByRole('button', { name: 'Лев, у дорозі' })).toBeVisible();
  await expect(idle).toBeVisible({ timeout: 10000 });
});

test('guests are drawn from the state, and the sprites of one who left are destroyed', async ({ page }) => {
  const state = createGameState(0);
  Object.assign(state, { tick: 700, phase: 'service', phaseStartTick: 600 });
  const { seats, queue } = startLayout.guestCells;
  const guest = (n: number, type: Guest['type'], patience: number, tableId: string | null = null): Guest =>
    ({ id: `g1-${n}`, tick: 620, type, budgetMinor: type === 'couple' ? 9000 : type === 'gourmet' ? 10000 : 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience, phase: tableId ? 'ordering' : 'queue', tableId, cell: { ...(tableId ? seats[tableId]! : queue[n - 3]!) }, path: [], stepTicks: 0, quality: null, ware: null, sinceTick: 0 });
  // The first one has 8 s left; the two in the queue show a half and a nearly spent bar.
  state.guests = [guest(1, 'student', 160, 'table-1'), guest(2, 'grandma', 3600, 'table-2'),
    guest(3, 'office', 1200), guest(4, 'couple', 500), guest(5, 'gourmet', 1200)];
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  const sprite = (id: string) => page.evaluate(id => window.__bistro?.spritePosition?.(id) ?? null, id);
  const objects = () => page.evaluate(() => window.__bistro!.perf!().liveObjects);
  // The restored game waits paused and already shows everyone.
  await expect.poll(() => sprite('g1-4')).not.toBeNull();
  expect(await page.evaluate(() => [1, 2, 3, 4, 5].map(n => window.__bistro!.spriteFrame!(`g1-${n}`)))).toEqual(['student', 'grandma', 'office', 'couple', 'gourmet']);
  const before = await objects();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('guests.png') });
  const seat = await sprite('g1-1');
  await expect.poll(() => sprite('g1-1'), { timeout: 15_000 }).not.toEqual(seat);
  await expect.poll(() => sprite('g1-1'), { timeout: 15_000 }).toBeNull();
  // The body, the bubble and the two parts of the patience bar are gone.
  expect(await objects()).toBe(before - 4);
  expect(await sprite('g1-2')).not.toBeNull();
});
