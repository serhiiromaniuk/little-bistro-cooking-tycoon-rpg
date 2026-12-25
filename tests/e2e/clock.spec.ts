import { expect, test } from './fixtures';

for (const fps of [30, 60]) {
  test(`session advances at ${fps} FPS and a new visit starts fresh`, async ({ page }) => {
    await page.goto(`/?renderer=canvas&fps=${fps}`);
    await page.getByRole('button', { name: 'Грати' }).tap();
    await expect(page.getByText(/День 1 · 08:30/)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThanOrEqual(20);
    await expect(page.getByText(/День 1 · 08:31/)).toBeVisible();
    const snapshot = await page.evaluate(() => window.__bistro!.session!());
    expect(snapshot).toMatchObject({ phase: 'morning', paused: false, reasons: [] });
    await page.getByRole('button', { name: 'Назад' }).tap();
    await page.getByRole('button', { name: 'Грати' }).tap();
    await expect(page.getByText(/День 1 · 08:30/)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeLessThan(20);
  });
}
