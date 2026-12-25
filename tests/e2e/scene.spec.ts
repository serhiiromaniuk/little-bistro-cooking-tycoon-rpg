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
      const transformed = await page.evaluate(() => window.__bistro!.targetPoint!('table-2'));
      expect(transformed).not.toBeNull();
      await page.touchscreen.tap(transformed!.x, transformed!.y);
      await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe('table-2');
      await page.getByRole('button', { name: 'Огляд' }).tap();
      expect(await page.evaluate(() => window.__bistro?.selected)).toBe('table-2');
    });
  }
}
