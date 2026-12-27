import { expect, skipComic, test } from './fixtures';

test.use({ baseURL: `http://127.0.0.1:${process.env.E2E_PORT ?? 4317}` });

test('a touch tap on «Грати» opens the game screen and the first morning', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => '__bistro' in window)).toBe(false);
  const play = page.getByRole('button', { name: 'Грати' });

  await play.tap();

  await expect(page.getByRole('main', { name: 'Ігровий екран' })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  expect(await page.evaluate(() => '__bistro' in window)).toBe(false);
  await expect(play).toBeHidden();
  await skipComic(page);
  await expect(page.getByRole('button', { name: 'Відкрити', exact: true })).toBeVisible();
});
