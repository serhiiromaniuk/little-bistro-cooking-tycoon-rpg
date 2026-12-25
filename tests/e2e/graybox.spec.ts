import { expect, startNewGame, test } from './fixtures';

for (const renderer of ['webgl', 'canvas'] as const) {
  test(`${renderer} draws the graybox and survives repeated visits`, async ({ page }) => {
    await page.goto(`/?renderer=${renderer}`);
    for (let visit = 0; visit < 5; visit++) {
      if (visit === 0) await page.getByRole('button', { name: 'Грати' }).tap();
      else await startNewGame(page);
      await expect.poll(() => page.evaluate(() => window.__bistro?.renderer)).toBe(renderer);
      await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(1);
      await expect(page.locator('canvas')).toHaveCount(1);
      if (visit === 0) {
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
      }
      await page.getByRole('button', { name: 'Назад' }).tap();
      await expect(page.locator('canvas')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(0);
    }
    await startNewGame(page);
    await expect.poll(() => page.evaluate(() => window.__bistro?.renderer)).toBe(renderer);
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(1);
  });
}
