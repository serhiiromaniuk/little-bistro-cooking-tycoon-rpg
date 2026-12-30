import { fullNight } from "./late-game-fixture";
// The production build without a network (T21, Q22) and its update (Q23). Each test has a server
// of its own over `dist/`, which it can stop for good, make lose a file or hand a newer build.
import { cp, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createServer, type RequestListener } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { extname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { test as raw, type Page } from '@playwright/test';
import { leaveShift, alone, expect, savedSlots, seedSave, test as strict, playMorning, skipComic } from './fixtures';
import { serviceWorker } from '../../scripts/sw-plugin';
import { strips } from '../../src/content/comics';
import { findDish } from '../../src/content/dishes';
import { CLOSING_TICKS } from '../../src/core/day';
import { post } from '../../src/core/ledger';
import { createGameState } from '../../src/core/state';
import { SCHEMA_VERSION } from '../../src/platform/snapshot';
import { consumeIngredients } from '../../src/core/stock';
import { awaitEggs, takeWares } from '../unit/waiting';

const root = join(import.meta.dirname, '../..');
const dist = join(root, 'dist');
const types: Record<string, string> = {
  '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json',
};

type Site = { url: string; publish: (directory: string) => void; lose: (path: RegExp | null) => void; stop: () => Promise<void>; measure: () => { path: string; bytes: number }[] };

/** A throwaway loopback certificate for the production HTTPS fixture. Never written to disk. */
function httpsServer(serve: RequestListener) {
  const pem = execFileSync('openssl', [
    'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes',
    '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1', '-days', '1', '-keyout', '-', '-out', '-',
  ], { stdio: ['ignore', 'pipe', 'ignore'] });
  return createHttpsServer({ cert: pem, key: pem }, serve);
}

/** `site` and its address, for the strict `test` and for the one that expects console errors. */
const withSite = [{
  site: async ({ browserName, ignoreHTTPSErrors }: { browserName: string; ignoreHTTPSErrors: boolean }, use: (site: Site) => Promise<void>) => {
    let lost: RegExp | null = null;
    let root = dist;
    const measured: { path: string; bytes: number }[] = [];
    let measuring = false;
    const serve: RequestListener = (request, response) => {
      const path = new URL(request.url!, 'http://site').pathname;
      const file = path === '/' ? 'index.html' : path.slice(1);
      if (lost?.test(path)) return void response.writeHead(503).end();
      readFile(join(root, file)).then((body) => {
        // No HTTP cache: whatever still loads without the server comes from the worker.
        const compress = measuring && /\.(html|js|css|json|svg|webmanifest)$/.test(file) && /gzip/.test(request.headers['accept-encoding'] ?? '');
        const payload = compress ? gzipSync(body) : body;
        if (measuring) measured.push({ path, bytes: payload.length });
        response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', ...(compress ? { 'content-encoding': 'gzip', vary: 'Accept-Encoding' } : {}) }).end(payload);
      }, () => response.writeHead(404).end());
    };
    // Chromium refuses a worker script with a self-signed certificate even when the page accepts it.
    const secure = browserName === 'webkit' && ignoreHTTPSErrors;
    const server = secure ? httpsServer(serve) : createServer(serve);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const stop = () => new Promise<void>((resolve) => {
      if (!server.listening) return resolve();
      server.close(() => resolve());
      server.closeAllConnections();
    });
    const protocol = secure ? 'https' : 'http';
    await use({ url: `${protocol}://127.0.0.1:${(server.address() as AddressInfo).port}`, publish: (directory) => { root = directory; }, lose: (path) => { lost = path; }, stop, measure: () => { measuring = true; return measured; } });
    await stop();
  },
  baseURL: async ({ site }: { site: Site }, use: (url: string) => Promise<void>) => use(site.url),
}] as const;
const test = strict.extend<{ site: Site }>(...withSite);
// The lost files are console errors by design.
const cutShort = raw.extend<{ site: Site }>(...withSite);

test.use({ serviceWorkers: 'allow', ignoreHTTPSErrors: true });
cutShort.use({ serviceWorkers: 'allow' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ready = (page: Page) => expect(page.getByText('Офлайн готово')).toBeVisible({ timeout: 30_000 });
const canvas = (page: Page) => page.locator('.game-area canvas');

/** The share of the room's picture in the plain ground colour, `GROUND` of src/scene/art.ts. This build has no harness. */
async function bare(page: Page) {
  const shot = await canvas(page).screenshot();
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const copy = document.createElement('canvas');
    copy.width = image.width;
    copy.height = image.height;
    const context = copy.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    let ground = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] === 0xa0 && data[i + 1] === 0xa4 && data[i + 2] === 0x88) ground++;
    return ground / (data.length / 4);
  }, shot.toString('base64'));
}

/** No fullscreen, as on an iPhone, so every run shows the same screens. */
const noFullscreen = (page: Page) => page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));

const pauseMenu = (page: Page) => page.getByRole('dialog', { name: 'Пауза' });

/** Opens a page nobody has played on: it says nothing about offline play and registers nothing. */
async function firstVisit(page: Page) {
  await page.goto('/');
  await expect(button(page, 'Грати')).toBeEnabled();
  await expect(page.locator('.offline-note')).toHaveCount(0);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()) === undefined)).toBe(true);
}

/** A fresh install: the first morning starts it, and the pause menu says when it is done. Ends paused in that morning. */
async function install(page: Page) {
  await firstVisit(page);
  await playMorning(page);
  await expect(button(page, 'Відкрити')).toBeVisible();
  await button(page, 'Пауза').tap();
  await expect(pauseMenu(page).getByText('Офлайн готово')).toBeVisible({ timeout: 30_000 });
}

/** From the paused game to the title, which knows the installed worker. */
async function toTitle(page: Page) {
  await button(page, 'Назад').tap();
  await expect(button(page, 'Нова гра')).toBeVisible();
  await ready(page);
}

test('first visit transfer stays within the start budget', async ({ page, site }) => {
  const transfers = site.measure();
  await noFullscreen(page);
  // Exclude the separate offline installation, which begins once the morning is playable.
  await page.addInitScript(() => { Object.defineProperty(navigator.serviceWorker, 'register', { value: async () => undefined }); });
  await firstVisit(page);
  await playMorning(page);
  await expect(button(page, 'Відкрити')).toBeVisible();
  await page.waitForLoadState('networkidle');
  const bytes = transfers.reduce((sum, item) => sum + item.bytes, 0);
  console.log('FIRST VISIT TRANSFER', JSON.stringify({ bytes, transfers }));
  expect(bytes).toBeLessThanOrEqual(5_000_000);
});

test('the game opens, continues and starts anew with its server stopped', alone('webgl'), async ({ page, site, request }) => {
  await noFullscreen(page);
  await install(page);
  await page.screenshot({ path: test.info().outputPath('pause-ready.png') });
  await site.stop();
  await expect(request.get(site.url)).rejects.toThrow(/ECONNREFUSED/);

  // Still the first page and its first morning.
  await pauseMenu(page).getByRole('button', { name: 'Продовжити' }).tap();
  await button(page, 'Відкрити').tap();
  await expect(button(page, 'Відкрити')).toHaveCount(0);
  await leaveShift(page);
  await expect(button(page, 'Продовжити')).toBeVisible();

  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await ready(page);
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(canvas(page)).toBeVisible();
  // The saved bistro is the open one.
  await expect(page.getByRole('button', { name: /^Лев,/ })).toBeVisible();
  // The lane too: seen from over the room, hardly any of the plain ground is left in its place.
  await button(page, 'Огляд').tap();
  await expect.poll(() => bare(page)).toBeLessThan(0.02);
  await expect(button(page, 'Відкрити')).toHaveCount(0);
  await leaveShift(page);

  await button(page, 'Нова гра').tap();
  await button(page, 'Почати заново').tap();
  await skipComic(page);
  await expect(canvas(page)).toBeVisible();
  await expect(button(page, 'Відкрити')).toBeVisible();
});

test('the comic pictures not yet seen play with the server stopped', alone('webgl'), async ({ page, site }) => {
  await noFullscreen(page);
  await install(page);
  await toTitle(page);
  await site.stop();

  const walk = async (title: string, count: number) => {
    const comic = page.getByRole('dialog', { name: title });
    for (let i = 0; i < count; i++) {
      await expect(comic.locator('.comic-count')).toHaveText(`${i + 1} / ${count}`);
      await expect(comic.locator('img')).toHaveJSProperty('naturalWidth', 960);
      await comic.getByRole('button', { name: i === count - 1 ? 'Зрозуміло' : 'Далі' }).tap();
    }
    await expect(comic).toHaveCount(0);
  };
  // The first play of the intro, then every strip from the pause menu.
  await button(page, 'Нова гра').tap();
  await button(page, 'Почати заново').tap();
  await walk(strips[0]!.title, strips[0]!.panels.length);
  await leaveShift(page);
  const state = createGameState(0);
  state.story.learned = strips.map(({ id }) => id);
  await seedSave(page, state);
  await page.reload();
  await button(page, 'Продовжити').tap();
  for (const strip of strips) {
    await pauseMenu(page).getByRole('button', { name: strip.title }).tap();
    await walk(strip.title, strip.panels.length);
  }
});

cutShort('a lost file claims nothing, leaves the game playable and is fetched again', alone('webgl'), async ({ page, site }) => {
  await noFullscreen(page);
  site.lose(/apple-touch-icon/);
  await firstVisit(page);
  await playMorning(page);
  await expect(canvas(page)).toBeVisible();
  await expect(button(page, 'Відкрити')).toBeVisible();
  await button(page, 'Пауза').tap();
  const status = page.locator('.offline-note');
  await expect(status).toContainText('Офлайн ще не готово', { timeout: 30_000 });
  await page.screenshot({ path: cutShort.info().outputPath('pause-failed.png') });
  await button(page, 'Назад').tap();
  await expect(button(page, 'Нова гра')).toBeVisible();
  await expect(status).toContainText('Офлайн ще не готово');
  await expect(page.getByText('Офлайн готово')).toHaveCount(0);

  // The failed install left nothing behind, so the next visit starts it from the game again.
  await page.reload();
  await expect(button(page, 'Продовжити')).toBeVisible();
  await expect(status).toHaveCount(0);
  await button(page, 'Продовжити').tap();
  await expect(status).toContainText('Офлайн ще не готово', { timeout: 30_000 });
  site.lose(null);
  await status.getByRole('button', { name: 'Спробувати ще раз' }).tap();
  await expect(status).toHaveText('Офлайн готово', { timeout: 30_000 });
});

for (const [what, file] of [['the scene', /\/assets\/game-/], ['a picture of the room', /\/assets\/stations-/]] as const) {
  cutShort(`a first load without ${what} says so, registers nothing and recovers on reload`, async ({ page, site }) => {
    await noFullscreen(page);
    site.lose(file);
    await firstVisit(page);
    await button(page, 'Грати').tap();
    await expect(page.getByRole('alert')).toContainText('Гру завантажено не повністю');
    await expect(canvas(page)).toHaveCount(0);
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()) === undefined)).toBe(true);

    site.lose(null);
    await button(page, 'Оновити сторінку').tap();
    await expect(button(page, 'Продовжити')).toBeVisible();
    await expect(page.locator('.offline-note')).toHaveCount(0);
    await button(page, 'Продовжити').tap();
    await skipComic(page);
    await expect(canvas(page)).toBeVisible();
    await expect(pauseMenu(page).getByText('Офлайн готово')).toBeVisible({ timeout: 30_000 });
    await pauseMenu(page).getByRole('button', { name: 'Продовжити' }).tap();
    await expect(button(page, 'Відкрити')).toBeVisible();
  });
}

/** A newer build: the same game with the scene in a file of another name, and a mark in its page. */
async function nextBuild(directory: string, mark = 2) {
  await cp(dist, directory, { recursive: true });
  const assets = join(directory, 'assets');
  const names = await readdir(assets);
  const scene = names.find((name) => /^game-.*\.js$/.test(name))!;
  const renamed = scene.replace('game-', 'game-2-');
  await rename(join(assets, scene), join(assets, renamed));
  for (const name of await readdir(assets)) {
    if (!name.endsWith('.js')) continue;
    const file = join(assets, name);
    await writeFile(file, (await readFile(file, 'utf8')).replaceAll(scene, renamed));
  }
  const page = join(directory, 'index.html');
  await writeFile(page, (await readFile(page, 'utf8')).replace('</head>', `<meta name="bistro-build" content="${mark}"></head>`));
  await writeFile(join(directory, 'sw.js'), serviceWorker(directory));
  return { directory, oldScene: `/assets/${scene}` };
}

/** Looks for a newer build, as the browser does by itself, and says how its install ended. */
const fetchUpdate = (page: Page) => page.evaluate(async () => {
  const registration = (await navigator.serviceWorker.getRegistration())!;
  const ended = new Promise<string>((resolve) => registration.addEventListener('updatefound', () => {
    const worker = registration.installing!;
    worker.addEventListener('statechange', () => resolve(worker.state));
  }, { once: true }));
  await registration.update();
  return ended;
});

const newBuild = (page: Page) => page.locator('meta[name="bistro-build"]');
const offer = (page: Page) => button(page, 'Оновити гру');
/** Gone after any reload. */
const stillTheSamePage = (page: Page) => page.evaluate(() => (window as { opened?: boolean }).opened === true);

/** The last guest of Day 1 eats, and closing has 8 seconds left. */
function lastMinutes() {
  const state = awaitEggs(createGameState(0));
  Object.assign(state, { tick: 7120, phase: 'closing', phaseStartTick: 7120 - CLOSING_TICKS + 80 });
  Object.assign(state.guests[0]!, { phase: 'eating', sinceTick: 7120, quality: 80, ware: 'plate' });
  takeWares(state);
  post(state, 'cogs', consumeIngredients(state.batches, findDish('fried-eggs')!.ingredients)!, 'g1-1');
  state.tally = { arrived: 1, paid: 0, lost: {}, served: { 'fried-eggs': 1 }, servedByStaff: {}, tipsMinor: 0, missing: {}, wasted: {}, helped: {} };
  return state;
}

test('a newer build waits for the evening, then comes with the same save', alone('webgl'), async ({ page, context, site, request }) => {
  test.setTimeout(90_000);
  await noFullscreen(page);
  // A full disk, on demand: the primary slot cannot be written.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if ((window as { full?: boolean }).full && value?.slot === 'primary') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return put.call(this, value, key);
    };
  });
  await install(page);
  await toTitle(page);
  await seedSave(page, lastMinutes());
  await page.reload();
  await ready(page);
  // Another tab of the old build, which has not asked for the scene yet.
  const other = await context.newPage();
  await noFullscreen(other);
  await other.goto('/');
  await ready(other);
  await button(page, 'Продовжити').tap();
  await expect(canvas(page)).toBeVisible();
  await page.evaluate(() => Object.assign(window, { opened: true }));

  const build = await nextBuild(test.info().outputPath('build-2'));
  site.publish(build.directory);
  expect(await fetchUpdate(page)).toBe('installed');
  await expect(offer(page)).toHaveCount(0);
  // The day runs on, with no offer and no reload.
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.waitForTimeout(2000);
  await expect(offer(page)).toHaveCount(0);
  await skipComic(page);
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible({ timeout: 20_000 });
  await expect(offer(page)).toBeInViewport({ ratio: 1 });
  expect(await stillTheSamePage(page)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('evening-offer.png') });

  await button(page, 'До ночі').tap();
  await expect(page.getByRole('heading', { name: 'Ніч · День 1' })).toBeVisible();
  await expect(offer(page)).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 667, height: 320 });
  await expect(offer(page)).toBeInViewport({ ratio: 1 });
  await expect(button(page, 'Перейти до ранку')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: test.info().outputPath('night-offer.png') });

  // A save that fails cancels the update.
  await page.evaluate(() => Object.assign(window, { full: true }));
  await offer(page).tap();
  const failure = page.getByRole('alertdialog', { name: 'Не вдалося зберегти' });
  await expect(failure).toBeVisible();
  expect(await stillTheSamePage(page)).toBe(true);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.waiting?.state)).toBe('installed');
  await page.evaluate(() => Object.assign(window, { full: false }));
  await failure.getByRole('button', { name: 'Спробувати ще раз' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();

  const before = (await savedSlots(page)).primary!.state;
  expect(before).toMatchObject({ phase: 'night', tally: { paid: 1 } });
  await offer(page).tap();
  await expect(newBuild(page)).toHaveCount(1);
  await ready(page);
  await expect(offer(page)).toHaveCount(0);
  expect((await savedSlots(page)).primary!.state).toEqual(before);
  // The night looks for a newer build by itself.
  site.publish((await nextBuild(test.info().outputPath('build-3'), 3)).directory);
  await button(page, 'Продовжити').tap();
  await expect(page.getByRole('heading', { name: 'Ніч · День 1' })).toBeVisible();
  await expect(offer(page)).toBeVisible({ timeout: 20_000 });

  // The other tab still runs the old build, whose scene only the old cache has by now.
  expect((await request.get(new URL(build.oldScene, site.url).href)).status()).toBe(404);
  await expect(newBuild(other)).toHaveCount(0);
  await button(other, 'Продовжити').tap();
  await expect(canvas(other)).toBeVisible();
});

/** A real build of the same game whose saved state is one version further on. */
async function newerSchemaBuild(directory: string) {
  const { build } = await import('vite');
  let raised = false;
  await build({
    root, configFile: join(root, 'vite.config.ts'), logLevel: 'error',
    build: { outDir: relative(root, directory), emptyOutDir: true },
    plugins: [{
      name: 'raised-schema', enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/src/platform/snapshot.ts')) return;
        const next = code.replace(`SCHEMA_VERSION = ${SCHEMA_VERSION};`, `SCHEMA_VERSION = ${SCHEMA_VERSION + 1};`);
        raised = next !== code;
        return next;
      },
    }],
  });
  expect(raised).toBe(true);
  return directory;
}

test('an update to a newer save version refuses the old save and lets it be downloaded', alone('webgl'), async ({ page, site }) => {
  test.setTimeout(90_000);
  await noFullscreen(page);
  await install(page);
  await toTitle(page);
  const state = createGameState(0);
  state.phase = 'night';
  await seedSave(page, state);
  await page.reload();
  await ready(page);
  site.publish(await newerSchemaBuild(test.info().outputPath('build-schema')));
  expect(await fetchUpdate(page)).toBe('installed');

  // The player updates from the middle of the old game, which saves it once more on the way out.
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await offer(page).tap();
  const refusal = page.getByRole('alert');
  await expect(refusal).toContainText('Це збереження зі старішої версії гри, і продовжити його не можна. Почніть нову гру.');
  await expect(button(page, 'Продовжити')).toHaveCount(0);
  await ready(page);
  const kept = await savedSlots(page);
  expect(kept.primary).toMatchObject({ schemaVersion: SCHEMA_VERSION, state: { phase: 'night', day: 1, cashMinor: state.cashMinor } });
  await page.screenshot({ path: test.info().outputPath('old-save-refused.png') });

  const download = page.waitForEvent('download');
  await button(page, 'Зберегти копію').tap();
  const file = await (await download).path();
  expect(JSON.parse(await readFile(file, 'utf8'))).toEqual(kept.primary);
  await page.locator('.start-buttons input[type="file"]').setInputFiles(file);
  await expect(page.getByText('Ця копія з іншої версії гри, і відкрити її не можна.')).toBeVisible();
  expect(await savedSlots(page)).toEqual(kept);
});

// The lost file is a console error by design.
cutShort('an update cut off halfway leaves the old build working offline', alone('webgl'), async ({ page, site }) => {
  await noFullscreen(page);
  await install(page);
  await toTitle(page);
  const build = await nextBuild(cutShort.info().outputPath('build-2'));
  site.publish(build.directory);
  site.lose(/\/assets\/game-/);
  expect(await fetchUpdate(page)).toBe('redundant');
  await expect(offer(page)).toHaveCount(0);

  await site.stop();
  await page.reload();
  await ready(page);
  await expect(newBuild(page)).toHaveCount(0);
  await expect(offer(page)).toHaveCount(0);
  await button(page, 'Продовжити').tap();
  await pauseMenu(page).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(canvas(page)).toBeVisible();
  await expect(button(page, 'Відкрити')).toBeVisible();
});

test('a populated late-game save survives an update and an offline reload', alone('webgl'), async ({ page, site, request }) => {
  test.setTimeout(60_000);
  await noFullscreen(page);
  await install(page);
  await toTitle(page);
  await seedSave(page, fullNight());
  await page.reload();
  await ready(page);
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.getByRole('heading', { name: 'Ніч · День 40' })).toBeVisible();
  site.publish((await nextBuild(test.info().outputPath('late-build'))).directory);
  expect(await fetchUpdate(page)).toBe('installed');
  await expect(offer(page)).toBeVisible();
  const beforeUpdate = (await savedSlots(page)).primary!.state;
  await offer(page).tap();
  await expect(newBuild(page)).toHaveCount(1);
  await ready(page);
  expect((await savedSlots(page)).primary!.state).toEqual(beforeUpdate);
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.getByRole('heading', { name: 'Ніч · День 40' })).toBeVisible();
  await button(page, 'Перейти до ранку').tap();
  await expect(page.getByText(/День 41 · 08:30/)).toBeVisible();
  await button(page, 'Пауза').tap();
  await button(page, 'Назад').tap();
  await expect(button(page, 'Продовжити')).toBeVisible();
  const before = (await savedSlots(page)).primary!.state;
  expect(before).toMatchObject({ day: 41, phase: 'morning' });
  await site.stop();
  await expect(request.get(site.url)).rejects.toThrow(/ECONNREFUSED/);
  await page.reload();
  await expect(newBuild(page)).toHaveCount(1);
  await ready(page);
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  expect((await savedSlots(page)).primary!.state).toEqual(before);
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.getByText(/День 41 · 08:30/)).toBeVisible();
  await button(page, 'Відкрити').tap();
  await expect(button(page, 'Відкрити')).toHaveCount(0);
});

test('the expanded room releases repaint sources after an offline reload', async ({ page, site, request }) => {
  site.publish(join(root, 'dist-harness'));
  await noFullscreen(page);
  await firstVisit(page);
  // The harness deliberately does not register a worker; install its real generated worker here.
  await page.evaluate(async () => { await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; });
  await seedSave(page, fullNight());
  await site.stop();
  await expect(request.get(site.url)).rejects.toThrow(/ECONNREFUSED/);
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await button(page, 'Продовжити').tap();
  await pauseMenu(page).getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.lane?.())).toBe(true);
  const { peak, after } = await page.evaluate(() => ({ peak: window.__bistro!.paintTextures!, after: window.__bistro!.textureBytes!() }));
  for (const key of ['art-room-large', 'art-room-large-mask', 'room-large-painted']) expect(peak[key], key).toBeGreaterThan(0);
  for (const key of ['art-lane', 'art-lane-hall', 'art-lane-terrace', 'room-large-painted']) expect(after[key], key).toBeGreaterThan(0);
  expect(after['art-room-large']).toBeUndefined();
  expect(after['art-room-large-mask']).toBeUndefined();
  const total = (items: Record<string, number>) => Object.values(items).reduce((a, b) => a + b, 0);
  console.log('Offline load paint RGBA bytes:', total(peak), 'resident after lane:', total(after));
  expect(total(peak)).toBeLessThanOrEqual(96_000_000);
  expect(total(after)).toBeLessThanOrEqual(96_000_000);
});
