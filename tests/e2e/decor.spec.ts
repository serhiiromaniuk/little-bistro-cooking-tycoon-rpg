import type { Page } from '@playwright/test';
import { cameraSettled, expect, savedSlots, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { allDishes } from '../../src/content/dishes';
import { startNextDay } from '../../src/core/day';
import { knownDishes } from '../../src/core/items';
import { fullNight } from './late-game-fixture';
import { explanations, lessons } from '../../src/content/story';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const saved = async (page: Page) => (await savedSlots(page)).primary!.state;

async function resume(page: Page) {
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

test('the hall takes the player’s name, colours and decorations, and keeps them', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  Object.assign(state, {
    phase: 'night', cashMinor: 500_000, skills: ['F05', 'D01', 'D02', 'D03'],
    story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false },
  });
  state.items.push('pro-knife');
  state.ledger.openingMinor = state.cashMinor;
  await seedSave(page, state);
  await page.reload();
  await resume(page);
  // The fullscreen note of a browser that has none.
  await button(page, 'Зрозуміло').tap();

  await button(page, 'Декор').tap();
  const name = page.getByRole('textbox', { name: 'Назва бістро' });
  await name.fill('Bistro');
  await expect(button(page, 'Назвати')).toBeDisabled();
  await name.fill('У бабусі Зої');
  await button(page, 'Назвати').tap();
  await expect.poll(async () => (await saved(page)).bistro.name).toBe('У бабусі Зої');
  for (const [group, colour] of [['Підлога', 'Горіх'], ['Стіни', 'Троянда']] as const) {
    const choice = page.getByRole('group', { name: group }).getByRole('button', { name: colour });
    await choice.tap();
    await expect(choice).toHaveAttribute('aria-pressed', 'true');
  }
  await page.screenshot({ path: test.info().outputPath('decor-tab.png') });
  const names = ['Рослина', 'Великий фікус', 'Лампа', 'Гірлянда', 'Сімейні фото', 'Картина з соняхами', 'Вініловий програвач', 'Бабусин буфет'];
  for (const piece of names) {
    await button(page, `Купити: ${piece}`).tap();
    await expect(button(page, new RegExp(`^Продати .*${piece}$`))).toBeVisible();
    // The next button may scroll to the same spot, where a tap this soon would count as a double tap.
    await page.waitForTimeout(600);
  }
  const atmosphere = page.getByRole('table', { name: 'Атмосфера залу' });
  await expect(atmosphere.getByRole('row', { name: /^Зелень/ })).toContainText('Рослина +5, Великий фікус +8+10 з 10');
  await expect(atmosphere.getByRole('row', { name: /^Атмосфера/ })).toContainText('100 з 100');
  await atmosphere.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('decor-atmosphere.png') });

  // After a reload the title already wears the name.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('У бабусі Зої');
  await resume(page);
  await button(page, 'Зрозуміло').tap();
  await button(page, 'Декор').tap();
  await expect(name).toHaveValue('У бабусі Зої');
  await expect(page.getByRole('group', { name: 'Підлога' }).getByRole('button', { name: 'Горіх' })).toHaveAttribute('aria-pressed', 'true');

  // A sold piece leaves the hall with it.
  await button(page, /^Продати .*Великий фікус$/).tap();
  await expect(button(page, 'Купити: Великий фікус')).toBeVisible();

  // The morning's hall shows the name over the door, the colours and every piece still owned.
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Огляд').tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.nameSign?.())).toBe('У бабусі Зої');
  await expect.poll(() => page.evaluate(() => window.__bistro?.hallDecor?.())).toEqual({
    floor: 'walnut', wall: 'rose',
    pieces: ['plant', 'lamp', 'sideboard', 'record-player', 'garland', 'painting', 'family-photos'],
  });
  for (const id of ['plant', 'sideboard', 'garland', 'family-photos', 'pro-knife']) {
    expect(await page.evaluate(id => window.__bistro?.decorProp?.(id)?.sheet, id), id).toBe('decor');
  }
  expect(await page.evaluate(() => window.__bistro?.decorProp?.('ficus'))).toBeNull();
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('decor-hall.png') });
});

/** A morning with every dish on the board and the widest name the game accepts over the door. */
function fullBoard(hall: 'start' | 'large') {
  const state = fullNight();
  state.lab.book = allDishes.filter(dish => dish.base).map((dish, i) => ({ variantId: dish.id, name: ['Зелений сад', 'Ніжна юшка', 'Тепла мрія', 'Вершкові хмарки'][i]! }));
  state.items.push('chalkboard');
  state.menu = knownDishes(state).map(({ id }) => id);
  state.newRecipes.announced = [...state.menu];
  state.bistro.name = 'Щ'.repeat(24);
  startNextDay(state);
  if (hall === 'start') Object.assign(state, { built: [], tableWares: createGameState(1).tableWares });
  return state;
}

for (const hall of ['start', 'large'] as const) {
  test(`a full board and the longest name are whole on the small phone, ${hall} hall`, async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 320 });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    const state = fullBoard(hall);
    await seedSave(page, state);
    await page.reload();
    await resume(page);
    await button(page, 'Зрозуміло').tap();
    await button(page, 'Огляд').tap();
    await cameraSettled(page);
    await expect.poll(async () => {
      const signs = await page.evaluate(() => window.__bistro!.signs!());
      const whole = [signs.name, signs.board!].every(({ left, top, right, bottom }) => left >= 0 && top >= 0 && right <= 667 && bottom <= 320);
      return { whole, lines: signs.lines.length };
    }).toEqual({ whole: true, lines: state.menu.length });
    await page.screenshot({ path: test.info().outputPath(`board-${hall}.png`) });
  });
}
