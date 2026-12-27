import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { expect, savedSlots, seedSave, test, skipComic } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page): Promise<GameState | undefined> => (await savedSlots(page)).primary?.state;
const says = (page: Page) => page.evaluate(() => window.__bistro?.staff?.()[0]?.says ?? null);
const wages = async (page: Page) => (await saved(page))!.ledger.entries.filter(({ kind }) => kind === 'wages').map(({ amountMinor }) => amountMinor);

async function reloadAndContinue(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

test('the helper is hired at night, clears and washes by himself, and is paid once', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  // A night with a dirty table and dirty dishes left over, and nothing to sell tomorrow.
  Object.assign(state, { day: 2, phase: 'night', skills: ['D03'], menu: ['tea'], batches: [] });
  state.growth['hero-2'] = { level: 3, xp: 0, sp: 1, today: 0 };
  state.tableWares['table-1'] = 'plate';
  state.wares.plate = { clean: 3, dirty: 2 };
  state.story.hints = false;
  // The morning's talk would hide the sink.
  state.story.learned = ['third-morning'];
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);

  await button(page, 'Зрозуміло').tap();

  // «Персонал» appears with the skill that hires.
  await expect(button(page, 'Персонал')).toHaveCount(0);
  await button(page, 'Герої').tap();
  const card = page.getByRole('region', { name: 'Тарас' });
  await page.getByRole('button', { name: /^Я не можу розірватися/ }).tap();
  await button(page, 'Вивчити').tap();
  // Hiring help is a large node, so it asks once more.
  await button(page, 'Так, вивчити').tap();
  await expect.poll(async () => (await saved(page))?.skills).toContain('D11');
  await button(page, 'Персонал').tap();
  await button(page, 'Найняти: Тарас').tap();
  await expect.poll(async () => (await saved(page))?.staff.map(({ id }) => id)).toEqual(['helper-1']);
  await expect(page.getByRole('dialog', { name: 'Перший помічник' })).toBeVisible();
  await skipComic(page);
  await expect(card).toContainText('На зміні');
  await page.screenshot({ path: test.info().outputPath('staff-tab.png') });
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();

  // Nothing is tapped from here on: he does both jobs by himself.
  await expect.poll(() => says(page)).toMatch(/^Тарас · прибирає/);
  expect(await page.evaluate(() => window.__bistro!.spriteFrame!('helper-1'))).toBe('helper');
  await page.screenshot({ path: test.info().outputPath('helper-clears.png') });
  // Clearing alone takes five active seconds, plus the time to commit the change.
  await expect.poll(async () => (await saved(page))?.tableWares['table-1'], { timeout: 10_000 }).toBeNull();
  await expect.poll(() => says(page)).toMatch(/^Тарас · миє/);
  await page.screenshot({ path: test.info().outputPath('helper-washes.png') });
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(20));
    return (await saved(page))?.wares.plate;
    // Three washes and the autosave after them; the default five seconds were only just enough.
  }, { timeout: 15_000 }).toEqual({ clean: 6, dirty: 0 });

  await reloadAndContinue(page);
  await expect.poll(() => says(page)).toBe('Тарас');
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(8000));
    return (await saved(page))?.phase;
  }, { timeout: 30_000 }).toBe('evening');
  const helper = page.locator('.report-helper');
  await expect(helper).toContainText('прибрав столів: 1 · помив посуду: 3');
  const wage = page.locator('.report-grid dl > div').filter({ hasText: 'Зарплата' });
  await expect(wage).toHaveText('Зарплата120 ₴');
  await helper.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('helper-report.png') });
  await reloadAndContinue(page);
  await expect(wage).toHaveText('Зарплата120 ₴');
  expect(await wages(page)).toEqual([12_000]);
});
