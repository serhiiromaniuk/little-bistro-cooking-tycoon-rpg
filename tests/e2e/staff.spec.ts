import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { wareCount } from '../../src/core/wares';
import { expect, savedSlots, seedSave, test, skipComic } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page): Promise<GameState | undefined> => (await savedSlots(page)).primary?.state;
const says = (page: Page, id = 'helper-1') => page.evaluate(id => window.__bistro?.staff?.().find(worker => worker.id === id)?.says ?? null, id);
const wages = async (page: Page) => (await saved(page))!.ledger.entries.filter(({ kind }) => kind === 'wages').map(({ amountMinor }) => amountMinor);

async function reloadAndContinue(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

test('the helper is hired at night, carries what the assistant washes, and both are paid once', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  // A night with a dirty table and dirty dishes left on the rack, the assistant hired, and nothing to sell tomorrow.
  Object.assign(state, { day: 2, phase: 'night', skills: ['D03', 'F07', 'F09', 'F10'], wroteOff: true, menu: ['tea'], batches: [] });
  state.staff = [{ id: 'assistant-1', works: true, xp: 0, level: 1, jobs: ['chop', 'wash'], cell: { x: 3, y: 5 }, walk: null, task: null, carrying: null }];
  state.growth['hero-2'] = { level: 3, xp: 0, sp: 1, today: 0 };
  state.tableWares['table-1'] = 'plate';
  state.wares.plate.clean = 3;
  state.wares.cup.clean = 1;
  state.rack = { plate: 2, cup: 1 };
  state.story.hints = false;
  // The morning's talk would hide the sink.
  state.story.learned = ['third-morning'];
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);

  await button(page, 'Зрозуміло').tap();

  // Two plates and a cup on the rack, one plate on the table.
  await expect(page.locator('.night-title')).toContainText('брудний посуд: 4');
  await button(page, 'Герої').tap();
  const card = page.getByRole('region', { name: 'Тарас' });
  await page.getByRole('button', { name: /^Я не можу розірватися/ }).tap();
  await button(page, 'Вивчити').tap();
  // Hiring help is a large node, so it asks once more.
  await button(page, 'Так, вивчити').tap();
  await expect.poll(async () => (await saved(page))?.skills).toContain('D11');
  await button(page, 'Персонал').tap();
  await card.locator('summary').tap();
  await button(page, 'Найняти: Тарас').tap();
  await expect.poll(async () => (await saved(page))?.staff.map(({ id }) => id)).toEqual(['assistant-1', 'helper-1']);
  await expect(page.getByRole('dialog', { name: 'Перший помічник' })).toBeVisible();
  await skipComic(page);
  await expect(card).toContainText('На зміні');
  await page.screenshot({ path: test.info().outputPath('staff-tab.png') });
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Відкрити').tap();

  // Nothing is tapped from here on: he clears and carries, and she washes and stacks.
  await expect.poll(() => says(page)).toMatch(/^Тарас · прибирає/);
  expect(await page.evaluate(() => window.__bistro!.spriteFrame!('helper-1'))).toBe('helper');
  await page.screenshot({ path: test.info().outputPath('helper-clears.png') });
  const held = () => page.evaluate(() => window.__bistro!.ware!().shown['load-helper-1'] ?? null);
  await expect.poll(async () => {
    const frame = await held();
    if (!frame) await page.evaluate(() => window.__bistro!.advanceFrames!(1));
    return frame;
  }, { timeout: 30_000, intervals: [10] }).toMatch(/^tub-/);
  await page.screenshot({ path: test.info().outputPath('helper-carries.png') });
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(20));
    const now = (await saved(page))!;
    // Six plates and two cups, wherever they are.
    expect(wareCount(now)).toEqual({ plate: 6, cup: 2 });
    return [now.wares.plate, now.wares.cup];
  }, { timeout: 30_000 }).toEqual([{ clean: 6, dirty: 0 }, { clean: 2, dirty: 0 }]);
  expect((await saved(page))!.tableWares['table-1']).toBeNull();

  await reloadAndContinue(page);
  await expect.poll(() => says(page)).toBe('Тарас');
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(8000));
    return (await saved(page))?.phase;
  }, { timeout: 30_000 }).toBe('evening');
  const helper = page.locator('.report-helper').filter({ hasText: 'Тарас' });
  await expect(helper).toContainText('прибрав столів: 1 · відніс посуду до мийки: 4');
  await expect(page.locator('.report-helper').filter({ hasText: 'Оля' })).toContainText('помив посуду: 4');
  const wage = page.locator('.report-grid dl > div').filter({ hasText: 'Зарплата' });
  await expect(wage).toHaveText('Зарплата300 ₴');
  await helper.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('helper-report.png') });
  await reloadAndContinue(page);
  await expect(wage).toHaveText('Зарплата300 ₴');
  expect(await wages(page)).toEqual([18_000, 12_000]);
});
