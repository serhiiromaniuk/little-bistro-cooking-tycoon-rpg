// Keeping a copy of the game and opening it again (TR §4.2 «T24 copy and import»).
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { createGameState } from '../../src/core/state';
import { createSnapshot, SCHEMA_VERSION } from '../../src/platform/snapshot';
import { leaveShift, expect, savedSlots, seedSave, startNewGame, test } from './fixtures';

const tick = (page: Page) => page.evaluate(() => window.__bistro?.session?.().tick);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const pauseDialog = (page: Page) => page.getByRole('dialog', { name: 'Пауза' });

async function downloaded(page: Page) {
  const download = page.waitForEvent('download');
  await button(page, 'Зберегти копію').tap();
  const file = await download;
  expect(file.suggestedFilename()).toBe('bistro-save.json');
  return readFile(await file.path(), 'utf8');
}

async function openCopy(page: Page, text: string) {
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Відкрити копію').tap();
  await (await chooser).setFiles({ name: 'bistro-save.json', mimeType: 'application/json', buffer: Buffer.from(text) });
}

test('a downloaded copy replaces a newer game after its summary, and bad files change nothing', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await expect(button(page, 'Грати')).toBeEnabled();
  await expect(page.getByText('якщо очистити його дані')).toBeVisible();
  await expect(button(page, 'Зберегти копію')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('title-first-visit.png') });
  const state = createGameState(0);
  Object.assign(state, { day: 3, cashMinor: 123_400, ledger: { openingMinor: 123_400, entries: [] } });
  await seedSave(page, state);
  await page.reload();

  // Said once: not on the next visit.
  await expect(button(page, 'Продовжити')).toBeVisible();
  await expect(page.getByText('якщо очистити його дані')).toHaveCount(0);
  await button(page, 'Продовжити').tap();
  await pauseDialog(page).getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => tick(page)).toBeGreaterThan(5);
  await button(page, 'Пауза').tap();
  await page.screenshot({ path: test.info().outputPath('pause.png') });
  const copy = await downloaded(page);
  const kept = JSON.parse(copy);
  expect(kept).toMatchObject({ schemaVersion: SCHEMA_VERSION, state: { day: 3, cashMinor: 123_400, tick: await tick(page) } });

  await button(page, 'Назад').tap();
  await expect(button(page, 'Продовжити')).toBeVisible();
  // From the title the copy is the slot as it is.
  expect(JSON.parse(await downloaded(page))).toEqual((await savedSlots(page)).primary);
  await startNewGame(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(5);
  await leaveShift(page);
  await expect(button(page, 'Продовжити')).toBeVisible();
  const newer = await savedSlots(page);
  expect(newer.primary!.state.day).toBe(1);

  await openCopy(page, copy);
  await expect(page.getByText(/Копія: день 3, у касі 1\s234 ₴, записана .*\d{4}/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('copy-summary.png') });
  await button(page, 'Скасувати').tap();
  expect(await savedSlots(page)).toEqual(newer);

  await openCopy(page, copy);
  await button(page, 'Замінити збереження').tap();
  await expect(button(page, 'Продовжити')).toBeVisible();
  const opened = await savedSlots(page);
  expect(opened.primary).toEqual({ ...kept, saveRevision: newer.primary!.saveRevision + 1 });
  expect(opened.backup).toEqual(newer.primary);

  for (const [text, reason] of [
    [copy.slice(0, -20), 'пошкоджений'],
    [JSON.stringify({ ...kept, schemaVersion: SCHEMA_VERSION - 1 }), 'з іншої версії'],
  ] as const) {
    await openCopy(page, text);
    await expect(page.getByRole('alert')).toContainText(reason);
    await expect(button(page, 'Замінити збереження')).toHaveCount(0);
    expect(await savedSlots(page)).toEqual(opened);
  }
  await page.screenshot({ path: test.info().outputPath('copy-refused.png') });

  await button(page, 'Продовжити').tap();
  await expect(pauseDialog(page)).toBeVisible();
  await expect.poll(() => tick(page)).toBe(kept.state.tick);
  await pauseDialog(page).getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => tick(page)).toBeGreaterThan(kept.state.tick);
  await expect.poll(async () => (await savedSlots(page)).primary!.state.tick).toBeGreaterThan(kept.state.tick);
});

test('an older save downloads as it is, and a copy can take its place', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await expect(button(page, 'Грати')).toBeEnabled();
  const copy = createSnapshot(createGameState(1), 7);
  const older = { ...copy, schemaVersion: SCHEMA_VERSION - 1 };
  await page.evaluate((value) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('little-bistro-save');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('slots', 'readwrite');
      tx.objectStore('slots').put({ slot: 'primary', value });
      tx.oncomplete = () => { open.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }), older);
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('зі старішої версії');
  expect(JSON.parse(await downloaded(page))).toEqual(older);
  await openCopy(page, JSON.stringify(copy));
  await page.screenshot({ path: test.info().outputPath('copy-over-older.png') });
  await button(page, 'Замінити збереження').tap();
  await expect(button(page, 'Продовжити')).toBeVisible();
  expect(await savedSlots(page)).toEqual({ primary: copy, backup: undefined });
});
