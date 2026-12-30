import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { SCHEMA_VERSION } from '../../src/platform/snapshot';
import { advanceUntil, leaveShift, expect, savedSlots, test, playMorning, resumeAfterGap } from './fixtures';

const tick = (page: Page) => page.evaluate(() => window.__bistro?.session?.().tick);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function waitForAutosave(page: Page) {
  await expect.poll(async () => {
    await resumeAfterGap(page);
    return (await savedSlots(page)).primary?.state.tick;
  }, { timeout: 15_000 }).toBeGreaterThanOrEqual(20);
}

/**
 * While `sessionStorage['quota']` is set, writing the primary slot fails as a full disk does.
 * The backup has been rotated by then, so only an aborted transaction leaves it unchanged.
 */
const injectQuotaFault = (page: Page) => page.addInitScript(() => {
  const original = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (value, key) {
    if (sessionStorage.getItem('quota') && value?.slot === 'primary') throw new DOMException('Quota exceeded', 'QuotaExceededError');
    return original.call(this, value, key);
  };
});
const setQuotaFault = (page: Page, full: boolean) => page.evaluate((on) => {
  if (on) sessionStorage.setItem('quota', 'yes');
  else sessionStorage.removeItem('quota');
}, full);

async function exportedSave(page: Page) {
  const download = page.waitForEvent('download');
  await button(page, 'Експортувати копію').tap();
  const file = await download;
  expect(file.suggestedFilename()).toBe('bistro-save.json');
  return JSON.parse(await readFile(await file.path(), 'utf8'));
}

test('a quota fault freezes the game without touching the save, and retry writes the frozen state', async ({ page }) => {
  await injectQuotaFault(page);
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await waitForAutosave(page);
  const before = await savedSlots(page);

  await setQuotaFault(page, true);
  const failure = page.getByRole('alertdialog', { name: 'Не вдалося зберегти' });
  await expect(failure).toBeVisible();
  await expect(button(page, 'Продовжити')).toHaveCount(0);
  const frozen = (await page.evaluate(() => window.__bistro!.session!()));
  expect(frozen).toMatchObject({ paused: true, reasons: ['storage-error'] });
  expect(frozen.tick).toBeGreaterThan(before.primary!.state.tick);
  const kept = await savedSlots(page);
  expect(kept.primary!.state.tick).toBeLessThan(frozen.tick);
  await page.screenshot({ path: test.info().outputPath('save-failed.png') });
  expect(await exportedSave(page)).toMatchObject({ schemaVersion: SCHEMA_VERSION, saveRevision: kept.primary!.saveRevision + 1, state: { tick: frozen.tick } });

  await button(page, 'Спробувати ще раз').tap();
  await expect(button(page, 'Спробувати ще раз')).toBeEnabled();
  await expect(failure).toBeVisible();
  await page.waitForTimeout(500);
  expect(await tick(page)).toBe(frozen.tick);
  expect(await savedSlots(page)).toEqual(kept);

  await setQuotaFault(page, false);
  await button(page, 'Спробувати ще раз').tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  await expect(failure).toHaveCount(0);
  expect(await page.evaluate(() => window.__bistro!.session!())).toEqual({ tick: frozen.tick, phase: 'morning', paused: true, reasons: [] });
  const written = await savedSlots(page);
  expect(written.primary).toMatchObject({ saveRevision: kept.primary!.saveRevision + 1, state: { tick: frozen.tick } });
  expect(written.backup).toEqual(kept.primary);
  await button(page, 'Продовжити').tap();
  await expect.poll(() => tick(page)).toBeGreaterThan(frozen.tick);
});

test('a failed final write offers no new game, and retry from the title keeps the left state', async ({ page }) => {
  await injectQuotaFault(page);
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await waitForAutosave(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(22);

  await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
  const paused = await tick(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(paused);
  // The fault and the tap happen together, so the write on leaving is the first to fail.
  const left = await page.evaluate(() => {
    sessionStorage.setItem('quota', 'yes');
    const { tick } = window.__bistro!.session!();
    document.querySelector<HTMLButtonElement>('.back-button')!.click();
    return tick;
  });
  const failure = page.getByRole('alert');
  await expect(failure).toContainText('Не вдалося зберегти');
  for (const name of ['Грати', 'Продовжити', 'Нова гра']) await expect(button(page, name)).toHaveCount(0);
  // A timed run would start another game, so it is not offered either.
  await button(page, '10 хв').tap();
  await expect(button(page, 'Грати')).toHaveCount(0);
  await button(page, 'Без запису').tap();
  const kept = await savedSlots(page);
  // The slot holds what the pause wrote; the write on leaving failed, and only a retry makes the next revision.
  expect(kept.primary!.state.tick).toBe(left);
  await failure.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('final-save-failed.png') });
  expect(await exportedSave(page)).toMatchObject({ state: { tick: left } });

  await button(page, 'Спробувати ще раз').tap();
  await expect(button(page, 'Спробувати ще раз')).toBeEnabled();
  await expect(failure).toContainText('Не вдалося зберегти');
  expect(await savedSlots(page)).toEqual(kept);

  await setQuotaFault(page, false);
  await button(page, 'Спробувати ще раз').tap();
  await expect(button(page, 'Продовжити')).toBeVisible();
  expect((await savedSlots(page)).primary).toMatchObject({ saveRevision: kept.primary!.saveRevision + 1, state: { tick: left } });
  await button(page, 'Продовжити').tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  // The dialog is up before the game has loaded and can report its tick.
  await expect.poll(() => tick(page)).toBe(left);
});

test('unavailable storage blocks normal play and retry restores the existing save', async ({ page }) => {
  await page.addInitScript(() => {
    const original = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      if (sessionStorage.getItem('block-storage') === 'yes') throw new DOMException('Storage unavailable', 'SecurityError');
      return original.apply(this, args);
    };
  });
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(5);
  await leaveShift(page);
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem('block-storage', 'yes'));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Сховище недоступне');
  await expect(page.getByRole('button', { name: 'Грати', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Продовжити' })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('storage-unavailable.png') });
  await page.evaluate(() => sessionStorage.removeItem('block-storage'));
  await page.getByRole('button', { name: 'Спробувати ще раз' }).tap();
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(5);
});

test('two tabs stop on a stale revision and offer export and reload', async ({ page, context }) => {
  await page.goto('/?renderer=canvas');
  await expect(button(page, 'Грати')).toBeEnabled();
  const stale = await context.newPage();
  await stale.goto('/?renderer=canvas');
  await expect(button(stale, 'Грати')).toBeEnabled();
  await playMorning(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.saveRevision).toBeGreaterThan(0);
  // Freeze the winning tab and wait for its pause checkpoint before testing the stale one.
  await button(page, 'Пауза').tap();
  const winningTick = await tick(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(winningTick);
  // The second title observed an empty slot before the first tab saved.
  await button(stale, 'Грати').tap();
  const conflict = stale.getByRole('alertdialog', { name: 'Конфлікт збереження' });
  await expect(conflict).toBeVisible();
  // The first write can fail while the scene chunk is still loading.
  await expect.poll(() => tick(stale)).toBe(0);
  const frozen = await tick(stale);
  const committed = await savedSlots(stale);
  expect(await exportedSave(stale)).toMatchObject({ state: { tick: frozen } });
  await expect(button(stale, 'Спробувати ще раз')).toHaveCount(0);
  await stale.screenshot({ path: test.info().outputPath('save-conflict.png') });
  await stale.waitForTimeout(300);
  expect(await savedSlots(stale)).toEqual(committed);
  await button(stale, 'Перезавантажити').tap();
  await expect(button(stale, 'Продовжити')).toBeVisible();
  expect(await savedSlots(stale)).toEqual(committed);
  await button(stale, 'Продовжити').tap();
  await expect.poll(() => tick(stale)).toBe(committed.primary!.state.tick);
  await expect(stale.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
});

for (const kind of ['corrupt', 'unsupported'] as const) {
  test(`both ${kind} slots require an explicit restart`, async ({ page }) => {
    await page.goto('/?renderer=canvas');
    await expect(button(page, 'Грати')).toBeEnabled();
    await page.evaluate(({ fixture, version }) => new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('little-bistro-save');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('slots', 'readwrite');
        const value = fixture === 'corrupt' ? { broken: true } : { schemaVersion: version - 1 };
        tx.objectStore('slots').put({ slot: 'primary', value });
        tx.objectStore('slots').put({ slot: 'backup', value });
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    }), { fixture: kind, version: SCHEMA_VERSION });
    const original = await savedSlots(page);
    await page.reload();
    const error = page.getByRole('alert');
    await expect(error).toContainText(kind === 'corrupt' ? 'пошкоджене' : 'зі старішої версії');
    await expect(button(page, 'Грати')).toHaveCount(0);
    await button(page, 'Почати заново').tap();
    await button(page, 'Скасувати').tap();
    expect(await savedSlots(page)).toEqual(original);
    await page.screenshot({ path: test.info().outputPath(`${kind}-save.png`) });
    await button(page, 'Почати заново').tap();
    await button(page, 'Підтвердити перезапуск').tap();
    await expect(button(page, 'Продовжити')).toBeVisible();
    const restarted = await savedSlots(page);
    expect(restarted.primary).toMatchObject({ state: { tick: 0 } });
    expect(restarted.backup).toBeUndefined();
  });
}

for (const source of ['primary', 'backup'] as const) {
  test(`mixed slots with readable ${source} require a choice and recover`, async ({ page }) => {
    await page.goto('/?renderer=canvas');
    await playMorning(page);
    await advanceUntil(page, () => tick(page)).toBeGreaterThan(5);
    await leaveShift(page);
    await expect(button(page, 'Продовжити')).toBeVisible();
    const readable = (await savedSlots(page)).primary!;
    const incompatible = { schemaVersion: SCHEMA_VERSION + 1, marker: 'older-build' };
    const setPair = async (marker: string) => page.evaluate(({ source, readable, incompatible, marker }) => new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('little-bistro-save');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('slots', 'readwrite');
        tx.objectStore('slots').put({ slot: source, value: readable });
        tx.objectStore('slots').put({ slot: source === 'primary' ? 'backup' : 'primary', value: { ...incompatible, marker } });
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    }), { source, readable, incompatible, marker });
    await setPair('older-build');
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('несумісної версії');
    await expect(button(page, 'Продовжити')).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath(`mixed-${source}.png`) });
    for (const [name, expected] of [['Зберегти копію гри', readable], ['Зберегти несумісну копію', incompatible]] as const) {
      const download = page.waitForEvent('download');
      await button(page, name).tap();
      expect(JSON.parse(await readFile(await (await download).path(), 'utf8'))).toEqual(expected);
    }
    const before = await savedSlots(page);
    await button(page, 'Залишити гру').tap();
    await button(page, 'Скасувати').tap();
    await button(page, 'Почати заново').tap();
    await button(page, 'Скасувати').tap();
    await page.locator('input[type=file]').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(readable)) });
    await expect(page.getByText('Несумісне збереження буде видалено', { exact: false })).toBeVisible();
    await button(page, 'Скасувати').tap();
    expect(await savedSlots(page)).toEqual(before);
    await button(page, 'Залишити гру').tap();
    await setPair('changed');
    await button(page, 'Підтвердити збереження гри').tap();
    await expect(page.getByRole('alert').last()).toContainText('Збереження змінилося');
    expect((await savedSlots(page))[source === 'primary' ? 'backup' : 'primary']).toMatchObject({ marker: 'changed' });
    await button(page, 'Перевірити знову').tap();
    await button(page, 'Залишити гру').tap();
    await button(page, 'Підтвердити збереження гри').tap();
    await expect(button(page, 'Продовжити')).toBeVisible();
    await button(page, 'Продовжити').tap();
    await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await advanceUntil(page, () => tick(page)).toBeGreaterThan(readable.state.tick);
    await expect.poll(async () => (await savedSlots(page)).primary?.saveRevision).toBeGreaterThan(readable.saveRevision);
  });
}
