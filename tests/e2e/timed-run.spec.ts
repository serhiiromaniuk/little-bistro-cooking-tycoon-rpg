import type { Page } from '@playwright/test';
import { leaveShift, continueFrom, savedSlots, expect, setHidden, test, playMorning } from './fixtures';

async function choose(page: Page, names: string[]) {
  for (const name of names) {
    await page.getByRole('button', { name, exact: true }).tap();
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  }
}

async function exported(page: Page) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Зберегти дані' }).tap();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('bistro-run.json');
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString());
}

test('a short run started by taps ends with a report to export and copy', async ({ page }) => {
  // The phone opens the LAN preview over plain HTTP, where there is no Clipboard API.
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/');
  await choose(page, ['Canvas', '1280×720', '30 FPS', 'Стрес · 20', 'Проба · 12 с']);
  await test.info().attach('start', { body: await page.screenshot(), contentType: 'image/png' });
  await playMorning(page);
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

  await page.getByRole('button', { name: 'Копіювати дані' }).tap();
  await expect(page.getByRole('status')).toHaveText('Скопійовано');
  expect(JSON.parse(await page.getByRole('textbox', { name: 'Дані результату' }).inputValue())).toEqual(data);

  // The choices stay for the next run.
  await page.getByRole('button', { name: 'Новий запис' }).tap();
  await expect(page.getByRole('button', { name: 'Стрес · 20' })).toHaveAttribute('aria-pressed', 'true');
});

test('abandoned and interrupted runs leave both save slots intact and exclude the hidden gap', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick, { timeout: 15_000 }).toBeGreaterThanOrEqual(40);
  await leaveShift(page);
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  const saved = await savedSlots(page);

  await page.getByRole('button', { name: '10 хв', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Нова гра', exact: true })).toHaveCount(0);
  await playMorning(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(25);
  await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
  await page.getByRole('button', { name: 'Назад', exact: true }).tap();
  // Back to a normal game: the earlier one is still offered, unchanged.
  await page.getByRole('button', { name: 'Без запису', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Продовжити', exact: true })).toBeVisible();
  expect(await savedSlots(page)).toEqual(saved);

  await page.goto('/?renderer=canvas&run=0.1');
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeLessThan(saved.primary!.state.tick);
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws ?? 0)).toBeGreaterThan(10);
  await setHidden(page, true);
  await page.waitForTimeout(1500);
  await setHidden(page, false);
  // Returning does not resume the run, and the wait for the tap is not part of it either.
  const resume = page.getByRole('button', { name: 'Продовжити' });
  await expect(resume).toBeVisible();
  const frozen = await page.evaluate(() => window.__bistro!.loopCounts!());
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__bistro!.loopCounts!())).toEqual(frozen);
  await resume.tap();

  await expect(page.getByRole('alert')).toContainText('Запис перерваний', { timeout: 30_000 });
  const data = await exported(page);
  expect(data).toMatchObject({ runMs: 6000, interrupted: true, hiddenCount: 1 });
  expect(data.hiddenMs).toBeGreaterThanOrEqual(1500);
  expect(data.total.frameMaxMs).toBeLessThan(1400);
  expect(await savedSlots(page)).toEqual(saved);

  await page.goto('/?renderer=canvas');
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  expect(await savedSlots(page)).toEqual(saved);
  await continueFrom(page, saved.primary!.state.tick);
});
