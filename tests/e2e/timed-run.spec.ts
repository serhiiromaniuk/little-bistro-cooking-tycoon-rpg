import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

async function choose(page: Page, names: string[]) {
  for (const name of names) {
    await page.getByRole('button', { name, exact: true }).tap();
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  }
}

async function exported(page: Page) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).tap();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('bistro-run.json');
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString());
}

/** Change what the page reports, as switching apps does. */
function setHidden(page: Page, hidden: boolean) {
  return page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

test('a short run started by taps ends with a report to export and copy', async ({ page }) => {
  // The phone opens the LAN preview over plain HTTP, where there is no Clipboard API.
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/');
  await choose(page, ['Canvas', '1280×720', '30 FPS', 'Стрес · 20', 'Проба · 12 с']);
  await test.info().attach('start', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws ?? 0)).toBeGreaterThan(10);
  await page.locator('canvas').tap({ position: { x: 100, y: 100 } });

  await expect(page.getByRole('heading', { name: 'Результат запису' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('alert')).toBeHidden();
  await test.info().attach('result', { body: await page.screenshot(), contentType: 'image/png' });

  const data = await exported(page);
  expect(data).toMatchObject({ renderer: 'canvas', size: '1280x720', cap: 30, scene: 'stress', runMs: 12_000, interrupted: false, hiddenCount: 0 });
  expect(data.commit).toBeTruthy();
  expect(data.total.recordedMs).toBeGreaterThanOrEqual(12_000);
  expect(data.total.frames).toBeGreaterThan(0);
  expect(data.total.inputs).toBeGreaterThan(0);
  expect(data.minutes).toHaveLength(1);
  expect(data.minutes[0].frames).toBe(data.total.frames);
  expect(data.liveObjects).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Копіювати JSON' }).tap();
  await expect(page.getByRole('status')).toHaveText('Скопійовано');
  expect(JSON.parse(await page.getByRole('textbox', { name: 'JSON результату' }).inputValue())).toEqual(data);

  // The choices stay for the next run.
  await page.getByRole('button', { name: 'Новий запис' }).tap();
  await expect(page.getByRole('button', { name: 'Стрес · 20' })).toHaveAttribute('aria-pressed', 'true');
});

test('hiding the page marks the run as interrupted and leaves the gap out', async ({ page }) => {
  await page.goto('/?renderer=canvas&run=0.1');
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws ?? 0)).toBeGreaterThan(10);
  await setHidden(page, true);
  await page.waitForTimeout(1500);
  await setHidden(page, false);

  await expect(page.getByRole('alert')).toContainText('Запис перерваний', { timeout: 30_000 });
  const data = await exported(page);
  expect(data).toMatchObject({ runMs: 6000, interrupted: true, hiddenCount: 1 });
  expect(data.hiddenMs).toBeGreaterThanOrEqual(1500);
  expect(data.total.frameMaxMs).toBeLessThan(1400);
});
