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
      for (const id of ['fridge', 'table-2']) {
        const point = await targetPoint(page, id);
        await page.touchscreen.tap(point.x, point.y);
        await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(id);
      }
      // The hero in front is no target: a finger on him lands on what is behind, or on nothing.
      await page.waitForFunction(() => !window.__bistro!.heroes!()[0]!.walk);
      await cameraSettled(page);
      const lev = (await page.evaluate(() => window.__bistro!.picturePoint!('hero-1')))!;
      await page.evaluate(() => { window.__bistro!.tapped = undefined; });
      await page.touchscreen.tap(lev.x, lev.y);
      await expect.poll(() => page.evaluate(() => window.__bistro!.tapped)).not.toBeUndefined();
      expect(await page.evaluate(() => window.__bistro!.tapped)).not.toBe('hero-1');
      const other = await targetPoint(page, 'hero-2');
      await page.touchscreen.tap(other.x, other.y);
      await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe('hero-2');
      await zoomAfterDraw(page);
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

test('the active hero takes no tap from what is behind them, at both zooms', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  const fridge = await targetPoint(page, 'fridge');
  await page.touchscreen.tap(fridge.x, fridge.y);
  const arrived = () => page.waitForFunction(() => !window.__bistro!.heroes!()[0]!.walk);
  await arrived();
  for (const zoom of ['focus', 'overview']) {
    if (zoom === 'overview') await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    const lev = (await page.evaluate(() => window.__bistro!.picturePoint!('hero-1')))!;
    await page.evaluate(() => { window.__bistro!.tapped = undefined; });
    await page.touchscreen.tap(lev.x, lev.y);
    await expect.poll(() => page.evaluate(() => window.__bistro!.tapped)).not.toBeUndefined();
    expect(await page.evaluate(() => window.__bistro!.tapped)).not.toBe('hero-1');
    await arrived();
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
