// The real IndexedDB of each browser across reloads and leaving (TR §4.2, Q11/Q12).
import type { Page } from '@playwright/test';
import { createGameState } from '../../src/core/state';
import { createSnapshot } from '../../src/platform/snapshot';
import { continueFrom, expect, savedSlots, test, playMorning } from './fixtures';

const tick = (page: Page) => page.evaluate(() => window.__bistro?.session?.().tick);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const pauseDialog = (page: Page) => page.getByRole('dialog', { name: 'Пауза' });

async function newGame(page: Page) {
  await page.goto('/?renderer=canvas');
  await playMorning(page);
}

/**
 * Runs `act` in the page between two autosaves, when no write is under way, and returns the tick
 * it happened at. Reading the tick and acting are one task, so no tick can pass between them.
 */
async function betweenAutosaves(page: Page, act: 'pause' | 'block-writes') {
  const at = await page.waitForFunction((action) => {
    const now = window.__bistro?.session?.().tick ?? 0;
    if (now < 45 || now % 20 < 5 || now % 20 > 10) return false;
    if (action === 'pause') [...document.querySelectorAll<HTMLButtonElement>('.hud-top button')].find(({ textContent }) => textContent === 'Пауза')!.click();
    // As a killed app: nothing more reaches the database from this document.
    else IDBObjectStore.prototype.put = () => { throw new DOMException('Killed', 'AbortError'); };
    return now;
  }, act);
  return at.jsonValue() as Promise<number>;
}

test('the paused first frame places heroes by ID even when the save lists hero-2 first', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await expect(button(page, 'Грати')).toBeEnabled();
  const state = createGameState(0);
  state.story.learned.push('intro');
  state.characters.reverse();
  await page.evaluate((value) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('little-bistro-save');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('slots', 'readwrite');
      tx.objectStore('slots').put({ slot: 'primary', value });
      tx.oncomplete = () => { open.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }), createSnapshot(state, 1));
  await page.reload();
  await button(page, 'Продовжити').tap();
  await expect(pauseDialog(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
  const positions = await page.evaluate(() => window.__bistro!.heroes!().map(({ id }) =>
    window.__bistro!.spritePosition!(id)));
  expect(positions).toEqual([{ x: 496, y: 281 }, { x: 368, y: 185 }]);
});

test('a reload between autosaves and a cancelled new game restore the last autosave without catch-up', async ({ page }) => {
  await newGame(page);
  const stopped = await betweenAutosaves(page, 'block-writes');
  const committed = stopped - (stopped % 20);
  await page.reload();
  await expect(button(page, 'Продовжити')).toBeVisible();
  expect((await savedSlots(page)).primary!.state.tick).toBe(committed);
  // Time away from the game is not game time.
  await page.waitForTimeout(2500);
  // Declining a new game leaves the save as it was, also across another reload.
  const saved = ((await savedSlots(page)).primary)!;
  await button(page, 'Нова гра').tap();
  await test.info().attach('confirm-new-game', { body: await page.screenshot(), contentType: 'image/png' });
  await button(page, 'Скасувати').tap();
  expect((await savedSlots(page)).primary).toEqual(saved);
  await page.reload();
  await expect(button(page, 'Продовжити')).toBeVisible();
  expect((await savedSlots(page)).primary).toEqual(saved);
  await test.info().attach('saved-title', { body: await page.screenshot(), contentType: 'image/png' });

  await button(page, 'Продовжити').tap();
  await expect(pauseDialog(page)).toBeVisible();
  await expect(page.getByText(new RegExp(`День 1 · 08:${30 + Math.floor(committed / 20)}`))).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__bistro!.session!())).toEqual({ tick: saved.state.tick, phase: 'morning', paused: true, reasons: ['restored'] });
  expect((await savedSlots(page)).primary).toEqual(saved);
  await test.info().attach('restored', { body: await page.screenshot(), contentType: 'image/png' });

  await button(page, 'Продовжити').tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => tick(page)).toBeGreaterThan(saved.state.tick);
  expect(await tick(page)).toBeLessThan(saved.state.tick + 20);
  expect(await page.evaluate(() => window.__bistro!.session!().reasons)).toEqual([]);
});

test('a pause between autosaves is committed and a reload restores that tick', async ({ page }) => {
  await newGame(page);
  const frozen = await betweenAutosaves(page, 'pause');
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(frozen);
  await page.reload();
  await expect(button(page, 'Продовжити')).toBeVisible();
  expect((await savedSlots(page)).primary!.state.tick).toBe(frozen);
  await continueFrom(page, frozen);
});

test('rapid leave and re-entry waits for the final write and restores the left tick', async ({ page }) => {
  await newGame(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(3);
  // A second connection of our own, to hold up the app's writes as a slow disk would.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('little-bistro-save');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const held = window as unknown as { hold: () => void; release: () => void };
      let holding = false;
      held.hold = () => {
        holding = true;
        const store = open.result.transaction('slots', 'readwrite').objectStore('slots');
        // A transaction stays open as long as it has a request waiting.
        const spin = () => { if (holding) store.get('primary').onsuccess = spin; };
        spin();
      };
      held.release = () => { holding = false; };
      resolve();
    };
  }));

  for (let visit = 0; visit < 4; visit++) {
    await test.step(`visit ${visit + 1}`, async () => {
      const left = await page.evaluate(() => {
        (window as unknown as { hold: () => void }).hold();
        const { tick } = window.__bistro!.session!();
        document.querySelector<HTMLButtonElement>('.back-button')!.click();
        return tick;
      });
      // The title offers nothing while the final write is still waiting.
      await expect(button(page, 'Грати')).toBeDisabled();
      await page.waitForTimeout(200);
      await expect(button(page, 'Грати')).toBeDisabled();
      await expect(button(page, 'Продовжити')).toHaveCount(0);
      await page.evaluate(() => (window as unknown as { release: () => void }).release());
      await expect(button(page, 'Продовжити')).toBeVisible();
      expect((await savedSlots(page)).primary!.state.tick).toBe(left);
      await continueFrom(page, left);
    });
  }
});

test('a damaged primary recovers from the backup, and the next save repairs it', async ({ page }) => {
  await newGame(page);
  const frozen = await betweenAutosaves(page, 'pause');
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(frozen);
  const { backup } = await savedSlots(page);
  expect(backup!.state.tick).toBeLessThan(frozen);
  // The reload adds a pause reason and so asks for one more write. The damaged primary leaves
  // the backup's older revision current, so that write is refused and cannot undo the damage.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('little-bistro-save');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction('slots', 'readwrite');
      transaction.objectStore('slots').put({ slot: 'primary', value: { broken: true } });
      transaction.oncomplete = () => { open.result.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }));
  await page.reload();
  await expect(button(page, 'Продовжити')).toBeVisible();
  expect(await savedSlots(page)).toEqual({ primary: { broken: true }, backup });
  await continueFrom(page, backup!.state.tick);

  await button(page, 'Пауза').tap();
  const next = await tick(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state?.tick).toBe(next);
  const repaired = await savedSlots(page);
  expect(repaired.primary!.saveRevision).toBe(backup!.saveRevision + 1);
  expect(repaired.backup).toEqual(backup);
});
