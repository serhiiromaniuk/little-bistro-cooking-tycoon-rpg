import { expect, startNewGame, test } from './fixtures';

test('20 leave and re-entry cycles keep one game and bounded scene resources', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?renderer=canvas');
  let baseline: { liveObjects: number; textures: number } | undefined;

  for (let visit = 0; visit < 20; visit++) {
    await test.step(`visit ${visit + 1}`, async () => {
      if (visit === 0) await page.getByRole('button', { name: 'Грати' }).tap();
      else await startNewGame(page);
      await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(1);
      await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(0);
      await expect(page.locator('canvas')).toHaveCount(1);
      const resources = await page.evaluate(() => {
        const { liveObjects, textures } = window.__bistro!.perf!();
        return { liveObjects, textures };
      });
      if (!baseline) {
        expect(resources.liveObjects).toBeGreaterThan(0);
        expect(resources.textures).toBeGreaterThan(0);
        baseline = resources;
      }
      expect(resources).toEqual(baseline);
      await page.getByRole('button', { name: 'Пауза' }).tap();
      await page.getByRole('button', { name: 'Назад' }).tap();
      await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(0);
      await expect(page.locator('canvas')).toHaveCount(0);
      expect(await page.evaluate(() => window.__bistro?.perf)).toBeUndefined();
    });
  }
});

test('a monotonic five-minute gap freezes the integrated game until explicit resume', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(3);

  // Keep the clock monotonic: subsequent reads retain the five-minute offset.
  const before = await page.evaluate(() => {
    const snapshot = { tick: window.__bistro!.session!().tick, sprite: window.__bistro!.spritePosition!('hero-1')!, ...window.__bistro!.loopCounts!() };
    const now = performance.now.bind(performance);
    Object.defineProperty(performance, 'now', { configurable: true, value: () => now() + 300_000 });
    return snapshot;
  });
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  expect(await page.evaluate(() => window.__bistro!.session!())).toMatchObject({ paused: true, reasons: ['unexpected-gap'], tick: before.tick });
  const frozen = await page.evaluate(() => ({ tick: window.__bistro!.session!().tick, sprite: window.__bistro!.spritePosition!('hero-1')!, ...window.__bistro!.loopCounts!() }));
  expect(frozen.sprite).toEqual(before.sprite);
  expect(frozen.draws).toBe(before.draws + 1);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => ({ tick: window.__bistro!.session!().tick, sprite: window.__bistro!.spritePosition!('hero-1')!, ...window.__bistro!.loopCounts!() }))).toEqual(frozen);

  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(frozen.tick);
  expect(await page.evaluate(() => window.__bistro!.session!().tick)).toBeLessThan(frozen.tick + 20);
});
