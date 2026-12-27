// The hidden skills on a small phone: F08 and D09 come onto the map when their events have happened,
// and F08 puts a later date on what Lev cuts (TR §3.3 «T29 keeping»).
import type { Page } from '@playwright/test';
import { expect, savedSlots, seedSave, targetPoint, test } from './fixtures';
import { findSkill } from '../../src/content/skills';
import { explanations, lessons } from '../../src/content/story';
import { createGameState, type GameState } from '../../src/core/state';

test.use({ viewport: { width: 667, height: 320 } });

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const node = (page: Page, id: string) => page.getByRole('group', { name: 'Карта навичок' }).getByRole('button', { name: new RegExp(`^${findSkill(id)!.name.replace('?', '\\?')},`) });

async function open(page: Page, state: GameState) {
  // From the title, where no running game writes over the seeded one.
  await page.goto('about:blank');
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  // No fullscreen here, so the Home Screen note comes up as on an iPhone; a player puts it away.
  await button(page, 'Зрозуміло').tap();
}

/** Hurries the clock until this button is up. */
async function until(page: Page, name: string) {
  await expect(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(2000));
    await expect(button(page, name)).toBeVisible({ timeout: 200 });
  }).toPass({ timeout: 30_000 });
}

function night(day: number): GameState {
  const state = createGameState(1);
  Object.assign(state, { day, phase: 'night', story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false } });
  return state;
}

test('F08 and D09 appear after their events, and F08 keeps a portion a day longer', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await open(page, night(2));
  await button(page, 'Герої').tap();
  await expect(node(page, 'F07')).toBeVisible();
  await expect(node(page, 'F08')).toHaveCount(0);
  await expect(node(page, 'D09')).toHaveCount(0);
  await expect(node(page, 'D10')).toHaveCount(0);
  await expect(node(page, 'J03')).toHaveCount(0);
  await expect(node(page, 'J04')).toHaveCount(0);
  await expect(node(page, 'J05')).toHaveCount(0);
  const links = page.locator('.skill-canvas line');
  const before = await links.count();

  const state = night(8);
  Object.assign(state, { wroteOff: true, skills: ['F07'], items: ['containers'], menu: ['tea', 'salad'],
    batches: (['tomato', 'cucumber', 'oil'] as const).map(ingredientId => ({ id: ingredientId, ingredientId, count: 6, unitCostMinor: 500, expiresDay: ingredientId === 'oil' ? null : 12 })) });
  state.growth['hero-1'] = { level: 2, xp: 0, sp: 1, today: 0 };
  await open(page, state);
  await button(page, 'Герої').tap();
  await expect(node(page, 'F08')).toBeVisible();
  await expect(node(page, 'D10')).toBeVisible();
  await expect(node(page, 'J03')).toBeVisible();
  await expect(node(page, 'J04')).toBeVisible();
  await expect(node(page, 'J05')).toBeVisible();
  // F07 → F08, Mira → D09 → D10, then two prerequisites for each of the three choices.
  await expect(links).toHaveCount(before + 3 + 3 * 2);
  await node(page, 'D09').tap();
  await expect(page.locator('.skill-details')).toContainText('Доробки плит');
  await node(page, 'F08').tap();
  await button(page, 'Вивчити').tap();
  await expect.poll(async () => (await savedSlots(page)).primary!.state.skills).toContain('F08');
  await button(page, 'Зменшити').tap();
  await node(page, 'D09').scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('hidden-skills.png') });

  await button(page, 'Перейти до ранку').tap();
  const point = await targetPoint(page, 'cutting-board');
  await page.touchscreen.tap(point.x, point.y);
  const chooser = page.getByRole('dialog', { name: 'Заготовка' });
  await expect(chooser).toContainText('Зберігати до Дня 11');
  await chooser.getByRole('button', { name: 'Нарізати 1 порцію' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary!.state.preps.map(({ lastDay }) => lastDay), { timeout: 30_000 }).toEqual([11]);
  await button(page, 'Відкрити').tap();
  await until(page, 'До ночі');
  await button(page, 'До ночі').tap();
  await button(page, 'Запаси').tap();
  await expect(page.getByRole('region', { name: 'Заготовки в контейнерах' })).toContainText('зберігаються до Дня 11');
});
