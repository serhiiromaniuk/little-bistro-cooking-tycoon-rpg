// The production build without a network (T21, Q22). Each test has a server of its own over
// `dist/`, which it can stop for good or make lose a file.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { test as raw, type Page } from '@playwright/test';
import { expect, test as strict } from './fixtures';

const dist = join(import.meta.dirname, '../../dist');
const types: Record<string, string> = {
  '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
};

type Site = { url: string; lose: (path: RegExp | null) => void; stop: () => Promise<void> };

/** `site` and its address, for the strict `test` and for the one that expects console errors. */
const withSite = [{
  site: async ({}: object, use: (site: Site) => Promise<void>) => {
    let lost: RegExp | null = null;
    const server = createServer((request, response) => {
      const path = new URL(request.url!, 'http://site').pathname;
      const file = path === '/' ? 'index.html' : path.slice(1);
      if (lost?.test(path)) return void response.writeHead(503).end();
      readFile(join(dist, file)).then((body) => {
        // No HTTP cache: whatever still loads without the server comes from the worker.
        response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
      }, () => response.writeHead(404).end());
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const stop = () => new Promise<void>((resolve) => {
      if (!server.listening) return resolve();
      server.close(() => resolve());
      server.closeAllConnections();
    });
    await use({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, lose: (path) => { lost = path; }, stop });
    await stop();
  },
  baseURL: async ({ site }: { site: Site }, use: (url: string) => Promise<void>) => use(site.url),
}] as const;
const test = strict.extend<{ site: Site }>(...withSite);
// The lost files are console errors by design.
const cutShort = raw.extend<{ site: Site }>(...withSite);

test.use({ serviceWorkers: 'allow' });
cutShort.use({ serviceWorkers: 'allow' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ready = (page: Page) => expect(page.getByText('Офлайн готово')).toBeVisible({ timeout: 30_000 });
const canvas = (page: Page) => page.locator('.game-area canvas');

/** No fullscreen, as on an iPhone, so every run shows the same screens. */
const noFullscreen = (page: Page) => page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));

test('the game opens, continues and starts anew with its server stopped', async ({ page, site }) => {
  await noFullscreen(page);
  await page.goto('/');
  await ready(page);
  await page.screenshot({ path: test.info().outputPath('title-ready.png') });
  await site.stop();
  await expect(fetch(site.url)).rejects.toThrow();

  // Still the first page: the chunk with the scene was not asked for until now.
  await button(page, 'Грати').tap();
  await expect(canvas(page)).toBeVisible();
  await button(page, 'Відкрити').tap();
  await expect(button(page, 'Відкрити')).toHaveCount(0);
  await button(page, 'Назад').tap();
  await expect(button(page, 'Продовжити')).toBeVisible();

  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await ready(page);
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(canvas(page)).toBeVisible();
  // The saved bistro is the open one.
  await expect(page.getByRole('button', { name: /^Лев,/ })).toBeVisible();
  await expect(button(page, 'Відкрити')).toHaveCount(0);
  await button(page, 'Назад').tap();

  await button(page, 'Нова гра').tap();
  await button(page, 'Почати заново').tap();
  await expect(canvas(page)).toBeVisible();
  await expect(button(page, 'Відкрити')).toBeVisible();
});

cutShort('a lost file claims nothing, leaves the game playable and is fetched again', async ({ page, site }) => {
  await noFullscreen(page);
  site.lose(/apple-touch-icon/);
  await page.goto('/');
  const status = page.getByRole('status');
  await expect(status).toContainText('Офлайн ще не готово');
  await expect(page.getByText('Офлайн готово')).toHaveCount(0);
  await page.screenshot({ path: cutShort.info().outputPath('title-failed.png') });
  await button(page, 'Грати').tap();
  await expect(canvas(page)).toBeVisible();
  await expect(button(page, 'Відкрити')).toBeVisible();
  await button(page, 'Назад').tap();
  await expect(status).toContainText('Офлайн ще не готово');

  site.lose(null);
  await button(page, 'Спробувати ще раз').tap();
  await ready(page);
});

cutShort('a first load without the scene says so and recovers on reload', async ({ page, site }) => {
  await noFullscreen(page);
  site.lose(/\/assets\/game-/);
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('Офлайн ще не готово');
  await button(page, 'Грати').tap();
  await expect(page.getByRole('alert')).toContainText('Гру завантажено не повністю');

  site.lose(null);
  await button(page, 'Оновити сторінку').tap();
  await ready(page);
  await button(page, 'Грати').tap();
  await expect(canvas(page)).toBeVisible();
});
