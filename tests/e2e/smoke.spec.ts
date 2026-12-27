import { expect, skipComic, test } from './fixtures';

test.use({ baseURL: `http://127.0.0.1:${process.env.E2E_PORT ?? 4317}` });

test('the title picture stands beside the name and leaves the play button in reach on the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/');
  const picture = page.getByRole('img', { name: 'Лев і Міра біля свого бістро' });
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBeGreaterThan(900);
  await expect(picture).toBeInViewport({ ratio: 1 });
  const play = page.getByRole('button', { name: 'Грати' });
  await expect(play).toBeEnabled();
  await expect(play).toBeInViewport({ ratio: 1 });
  const [art, name, button] = await Promise.all([picture, page.getByRole('heading', { level: 1 }), play].map(async (part) => (await part.boundingBox())!));
  expect(art!.height).toBeGreaterThan(200);
  expect(name!.x).toBeGreaterThanOrEqual(art!.x + art!.width);
  expect(button!.x).toBeGreaterThanOrEqual(art!.x + art!.width);
  expect(button!.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: test.info().outputPath('title.png') });
  await play.tap();
  await expect(page.getByRole('main', { name: 'Ігровий екран' })).toBeVisible();

  // With a saved game there are four buttons, and none needs scrolling.
  await skipComic(page);
  await page.getByRole('button', { name: 'Назад' }).tap();
  for (const name of ['Продовжити', 'Нова гра', 'Зберегти копію', 'Відкрити копію']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
});

test.describe('installed', () => {
  test.use({ serviceWorkers: 'allow' });

  test('every icon of the manifest and the page opens offline', async ({ page, context }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Грати' }).tap();
    await skipComic(page);
    await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
    await expect(page.getByText('Офлайн готово')).toBeVisible({ timeout: 30_000 });
    await context.setOffline(true);
    const icons = await page.evaluate(async () => {
      const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!;
      const manifest = await (await fetch(link.href)).json() as { icons: { src: string; sizes: string }[] };
      const files = manifest.icons.map(({ src, sizes }) => ({ url: new URL(src, link.href).href, sizes }));
      for (const { href, sizes } of document.querySelectorAll<HTMLLinkElement>('link[rel=icon], link[rel=apple-touch-icon]')) files.push({ url: href, sizes: String(sizes) || '180x180' });
      return Promise.all(files.map(async ({ url, sizes }) => {
        const image = await createImageBitmap(await (await fetch(url)).blob());
        return { sizes, real: `${image.width}x${image.height}` };
      }));
    });
    expect(icons).toHaveLength(5);
    for (const { sizes, real } of icons) expect(real).toBe(sizes);
  });
});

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
