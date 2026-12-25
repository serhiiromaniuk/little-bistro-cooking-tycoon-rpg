import { expect, test } from './fixtures';

for (const renderer of ['webgl', 'canvas'] as const) {
  for (const scene of ['base', 'stress'] as const) {
    test(`${renderer} ${scene}: touch selects frontmost targets and HUD consumes taps`, async ({ page }) => {
      await page.goto(`/?renderer=${renderer}&scene=${scene}`);
      await page.getByRole('button', { name: 'Грати' }).tap();
      await expect.poll(() => page.evaluate(() => window.__bistro?.actorCount)).toBe(scene === 'base' ? 12 : 22);
      await page.getByRole('button', { name: 'Пауза' }).tap();
      expect(await page.evaluate(() => window.__bistro?.selected)).toBeNull();
      await page.getByRole('button', { name: 'Продовжити' }).tap();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await page.evaluate(() => window.__bistro?.selected)).toBeNull();
      for (const id of ['fridge', 'table-2', 'hero-1']) {
        const point = await page.evaluate(id => window.__bistro!.targetPoint!(id), id);
        expect(point).not.toBeNull();
        await page.touchscreen.tap(point!.x, point!.y);
        await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(id);
      }
      const overlap = await page.evaluate(() => window.__bistro!.overlap!());
      expect(overlap).not.toBeNull();
      expect(overlap!.front).toBe('cutting-board');
      expect(overlap!.behind).toBe('fridge');
      await page.touchscreen.tap(overlap!.x, overlap!.y);
      await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(overlap!.front);
      await page.evaluate(() => window.__bistro!.setCamera!(1.1, 20, 10));
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const zoomedOverlap = await page.evaluate(() => window.__bistro!.overlap!());
      expect(zoomedOverlap).not.toBeNull();
      await page.touchscreen.tap(zoomedOverlap!.x, zoomedOverlap!.y);
      await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(zoomedOverlap!.front);
      const transformed = await page.evaluate(() => window.__bistro!.targetPoint!('table-2'));
      expect(transformed).not.toBeNull();
      await page.touchscreen.tap(transformed!.x, transformed!.y);
      await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe('table-2');
      await page.getByRole('button', { name: 'Огляд' }).tap();
      expect(await page.evaluate(() => window.__bistro?.selected)).toBe('table-2');
    });
  }
}

test('zoomed taps order the active hero and feet follow interpolated core positions', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.heroes?.().length)).toBe(2);
  await page.evaluate(() => window.__bistro!.setCamera!(1.1, 20, 10));
  const tap = async (id: string) => {
    const point = await page.evaluate(id => window.__bistro!.targetPoint!(id), id);
    expect(point).not.toBeNull();
    await page.touchscreen.tap(point!.x, point!.y);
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
  await tap('fridge');
  await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe('fridge');
  await expect.poll(async () => (await sample())[0]!.walk?.targetId).toBe('fridge');
  const moving = await sample();
  verify(moving);
  expect(moving[1]!.walk).toBeNull();
  expect(moving[1]!.cell).toEqual({ x: 9, y: 3 });
  await expect.poll(async () => (await sample())[0]!.walk, { timeout: 5000 }).toBeNull();
  const arrived = await sample();
  verify(arrived);
  expect(arrived[0]!.cell).toEqual({ x: 1, y: 1 });
  await page.getByRole('button', { name: 'Герой 2, готовий' }).tap();
  await expect(page.getByRole('button', { name: 'Герой 2, готовий' })).toHaveAttribute('aria-pressed', 'true');
  await tap('table-2');
  await expect.poll(async () => (await sample())[1]!.walk?.targetId).toBe('table-2');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const second = await sample();
  verify(second);
  expect(second[0]!.walk).toBeNull();
  const screenshot = test.info().outputPath('walking-scene.png');
  await page.screenshot({ path: screenshot });
  await test.info().attach('walking-scene', { path: screenshot, contentType: 'image/png' });
});
