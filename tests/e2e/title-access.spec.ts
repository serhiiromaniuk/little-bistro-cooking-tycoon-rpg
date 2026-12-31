// RL 6 for the title, copies and save errors, on the production build the player gets.
import type { Locator, Page } from '@playwright/test';
import { createGameState } from '../../src/core/state';
import { createSnapshot, SCHEMA_VERSION } from '../../src/platform/snapshot';
import { faults } from './access-audit';
import { expect, savedSlots, seedSave, skipComic, test } from './fixtures';

test.use({ baseURL: `http://127.0.0.1:${process.env.E2E_PORT ?? 4317}` });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Both slots as given; `undefined` empties one. */
const putSlots = (page: Page, primary: unknown, backup: unknown) => page.evaluate((values) => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('little-bistro-save');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('slots', 'readwrite');
    for (const [slot, value] of values) {
      if (value === null) tx.objectStore('slots').delete(slot as string);
      else tx.objectStore('slots').put({ slot, value });
    }
    tx.oncomplete = () => { open.result.close(); resolve(); };
    tx.onerror = () => reject(tx.error);
  };
}), [['primary', primary ?? null], ['backup', backup ?? null]]);

/** Sound on every step: nothing hidden, small, unnamed, faint or past the safe edges. */
async function audit(page: Page, root: Locator, step: string) {
  expect.soft(await faults(root), step).toEqual([]);
  if (page.viewportSize()!.width !== 844) return;
  // The check scrolled what it read, also the screens around it.
  await page.evaluate(() => { for (const each of document.querySelectorAll('*')) each.scrollTop = 0; });
  await page.screenshot({ path: test.info().outputPath(`${step}.png`) });
}

/** By keyboard alone, as far as `target`. */
async function enter(page: Page, target: Locator) {
  await target.focus();
  await page.keyboard.press('Enter');
}

async function chooseCopy(page: Page, text: string) {
  const chooser = page.waitForEvent('filechooser');
  await enter(page, button(page, 'Відкрити копію'));
  await (await chooser).setFiles({ name: 'bistro-save.json', mimeType: 'application/json', buffer: Buffer.from(text) });
}

/** While `sessionStorage[key]` is set: storage does not open, or the game cannot be written. */
const injectFaults = (page: Page) => page.addInitScript(() => {
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (...args) {
    if (sessionStorage.getItem('blocked')) throw new DOMException('Storage unavailable', 'SecurityError');
    return open.apply(this, args);
  };
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (value, key) {
    if (sessionStorage.getItem('quota') && value?.slot === 'primary') throw new DOMException('Quota exceeded', 'QuotaExceededError');
    return put.call(this, value, key);
  };
});
const fault = (page: Page, key: 'blocked' | 'quota', on: boolean) => page.evaluate(([key, on]) => {
  if (on) sessionStorage.setItem(key as string, 'yes');
  else sessionStorage.removeItem(key as string);
}, [key, on] as const);

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const large of [false, true]) {
    const at = `at ${width}×${height}, large text ${large}`;
    const open = async (page: Page) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(largeText => {
        Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true });
        localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText, motion: 'reduce' }));
        // Desktop emulation reports no insets; a phone has them.
        addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = '.title-screen, .game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important }';
          document.head.append(style);
        });
      }, large);
      await page.goto('/?renderer=canvas');
      await expect(button(page, 'Грати')).toBeEnabled();
    };

    test(`title and copies ${at}`, async ({ page }) => {
      test.setTimeout(90_000);
      await injectFaults(page);
      await open(page);
      const title = page.locator('.title-screen');
      await audit(page, title, 'first-visit');

      const state = createGameState(1);
      Object.assign(state, { day: 3, cashMinor: 123_400, ledger: { openingMinor: 123_400, entries: [] } });
      await seedSave(page, state);
      await page.reload();
      await expect(button(page, 'Продовжити')).toBeVisible();
      await audit(page, title, 'saved');

      // Enter twice on «Нова гра» must not replace the game.
      await enter(page, button(page, 'Нова гра'));
      await expect(button(page, 'Скасувати')).toBeFocused();
      await audit(page, title, 'new-game');
      await page.keyboard.press('Enter');
      await expect(button(page, 'Нова гра')).toBeFocused();

      const copy = JSON.stringify(createSnapshot(state, 4));
      await chooseCopy(page, copy);
      await expect(button(page, 'Скасувати')).toBeFocused();
      await audit(page, title, 'copy');
      await page.keyboard.press('Enter');
      await expect(button(page, 'Відкрити копію')).toBeFocused();
      await chooseCopy(page, copy.slice(0, -20));
      await expect(page.getByRole('alert')).toContainText('пошкоджений');
      await expect(button(page, 'Відкрити копію')).toBeFocused();
      await audit(page, title, 'copy-refused');
      await chooseCopy(page, copy);
      await enter(page, button(page, 'Замінити збереження'));
      await expect(button(page, 'Продовжити')).toBeFocused();

      await fault(page, 'blocked', true);
      await page.reload();
      await expect(page.getByRole('alert')).toContainText('Сховище недоступне');
      await audit(page, title, 'unavailable');
      await fault(page, 'blocked', false);
      await enter(page, button(page, 'Спробувати ще раз'));
      await expect(button(page, 'Продовжити')).toBeFocused();
    });

    test(`unreadable and mixed saves ${at}`, async ({ page }) => {
      test.setTimeout(90_000);
      await open(page);
      const title = page.locator('.title-screen');
      const readable = createSnapshot(createGameState(1), 4);
      for (const [name, value] of [['corrupt', { broken: true }], ['older', { schemaVersion: SCHEMA_VERSION - 1 }]] as const) {
        await putSlots(page, value, value);
        await page.reload();
        await expect(button(page, 'Почати заново')).toBeVisible();
        await audit(page, title, name);
        await enter(page, button(page, 'Почати заново'));
        await expect(button(page, 'Скасувати')).toBeFocused();
        await audit(page, title, `${name}-restart`);
        await page.keyboard.press('Enter');
        await expect(button(page, 'Почати заново')).toBeFocused();
        await chooseCopy(page, JSON.stringify(readable));
        await audit(page, title, `${name}-copy`);
        await enter(page, button(page, 'Скасувати'));
        await expect(button(page, 'Відкрити копію')).toBeFocused();
      }

      await putSlots(page, readable, { schemaVersion: SCHEMA_VERSION + 1 });
      await page.reload();
      await expect(button(page, 'Залишити гру')).toBeVisible();
      await audit(page, title, 'mixed');
      for (const [name, step] of [['Залишити гру', 'mixed-keep'], ['Почати заново', 'mixed-restart']] as const) {
        await enter(page, button(page, name));
        await expect(button(page, 'Скасувати')).toBeFocused();
        await audit(page, title, step);
        await page.keyboard.press('Enter');
        await expect(button(page, name)).toBeFocused();
      }
      await chooseCopy(page, JSON.stringify(readable));
      await audit(page, title, 'mixed-copy');
      await enter(page, button(page, 'Скасувати'));
      await expect(button(page, 'Відкрити копію')).toBeFocused();
      await enter(page, button(page, 'Залишити гру'));
      await enter(page, button(page, 'Підтвердити збереження гри'));
      await expect(button(page, 'Продовжити')).toBeFocused();
    });

    test(`save errors ${at}`, async ({ page, context }) => {
      test.setTimeout(90_000);
      await injectFaults(page);
      await open(page);
      await button(page, 'Грати').tap();
      await skipComic(page);
      await expect.poll(async () => (await savedSlots(page)).primary?.saveRevision).toBeGreaterThan(0);

      await fault(page, 'quota', true);
      await button(page, 'Пауза').tap();
      const failure = page.getByRole('alertdialog', { name: 'Не вдалося зберегти' });
      const retry = button(page, 'Спробувати ще раз');
      await expect(retry).toBeFocused();
      const note = page.locator('.fullscreen-note');
      await expect(note).toBeVisible();
      // What the modal error covers is out of reach: only the error and what lies over it is checked.
      await audit(page, failure, 'save-failed');
      expect.soft(await faults(note), 'note over the error').toEqual([]);
      expect((await page.locator('.game-screen > .back-button').boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // The focus stays among the error's ways out, and on the retry that failed again.
      await retry.focus();
      for (const [key, name] of [['Tab', 'Експортувати копію'], ['Tab', 'Назад'], ['Tab', 'Зрозуміло'], ['Tab', 'Спробувати ще раз'], ['Shift+Tab', 'Зрозуміло']] as const) {
        await page.keyboard.press(key);
        await expect(button(page, name)).toBeFocused();
      }
      await enter(page, retry);
      await expect(retry).toBeEnabled();
      await expect(retry).toBeFocused();
      await fault(page, 'quota', false);
      await page.keyboard.press('Enter');
      await expect(failure).toHaveCount(0);
      await expect(page.locator('.pause-actions button').first()).toBeFocused();

      // The write on leaving fails: the title holds the game.
      await fault(page, 'quota', true);
      await enter(page, button(page, 'Назад'));
      await expect(page.locator('.title-screen [role=alert]')).toContainText('Не вдалося зберегти');
      await audit(page, page.locator('.title-screen'), 'unsaved');
      await enter(page, retry);
      await expect(retry).toBeEnabled();
      await expect(retry).toBeFocused();
      await fault(page, 'quota', false);
      await page.keyboard.press('Enter');
      await expect(button(page, 'Продовжити')).toBeFocused();

      // Another tab writes first.
      const stale = await context.newPage();
      await stale.setViewportSize({ width, height });
      await stale.goto('/?renderer=canvas');
      await expect(button(stale, 'Продовжити')).toBeEnabled();
      await putSlots(page, { ...(await savedSlots(page)).primary, saveRevision: 99 }, undefined);
      await button(stale, 'Продовжити').tap();
      await stale.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
      await button(stale, 'Пауза').tap();
      await expect(stale.getByRole('alertdialog', { name: 'Конфлікт збереження' })).toBeVisible();
      await expect(button(stale, 'Перезавантажити')).toBeFocused();
      await stale.addStyleTag({ content: '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important }' });
      await audit(stale, stale.getByRole('alertdialog'), 'conflict');
    });
  }
}
