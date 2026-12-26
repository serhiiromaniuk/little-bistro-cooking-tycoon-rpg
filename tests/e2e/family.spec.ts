import { skills } from '../../src/content/skills';
import { createGameState } from '../../src/core/state';
import { expect, savedSlots, seedSave, test } from './fixtures';

test('buys J02 from both heroes on the full map at 667×320, uses it and gives it back', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(1);
  // Day 8 with a write-off: every hidden node is on the map.
  Object.assign(state, { day: 8, phase: 'night', wroteOff: true, skills: ['D03', 'D11', 'D12', 'F07', 'F09', 'F10'] });
  for (const id of ['hero-1', 'hero-2'] as const) state.growth[id] = { level: 9, xp: 0, sp: 1, today: 0 };
  state.story.hints = false;
  state.story.learned = ['third-morning'];
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();

  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const saved = async () => {
    const { skills: owned, growth, cashMinor, familyDish } = (await savedSlots(page)).primary!.state;
    return { owned: owned.includes('J02'), sp: [growth['hero-1'].sp, growth['hero-2'].sp], cashMinor, familyDish };
  };
  // A browser without fullscreen says so once, over the corner of the panel.
  await page.getByRole('note').getByRole('button', { name: 'Зрозуміло' }).tap();
  await button('Навички').tap();
  await expect(page.locator('.skill-node')).toHaveCount(skills.length);
  const node = button(/^Сімейна справа,/);
  await node.tap();
  const details = page.locator('.skill-details');
  await expect(details.getByRole('group', { name: 'Стоїть на' }).getByRole('button')).toHaveText(['«Старий вовк біля плити»', '«Передай далі»']);
  await button('Вивчити').tap();
  await expect(details.getByRole('alert')).toHaveText('Вивчити? Спишеться 1 очко Лева і 1 очко Міри.');
  await expect(button('Так, вивчити')).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath('family-confirm.png') });
  await button('Так, вивчити').tap();
  await expect.poll(saved).toEqual({ owned: true, sp: [0, 0], cashMinor: state.cashMinor, familyDish: null });

  await button('Персонал').tap();
  const dish = page.getByRole('combobox', { name: 'Сімейна страва' });
  await dish.selectOption('toast');
  await expect.poll(async () => (await saved()).familyDish).toBe('toast');

  // A chosen dish holds the node until it is taken back.
  await button('Навички').tap();
  await node.tap();
  await expect(details).toContainText('Спершу прибери сімейну страву в «Персоналі».');
  await expect(button('Віддати')).toBeDisabled();
  await button('Персонал').tap();
  await dish.selectOption('');
  await expect.poll(async () => (await saved()).familyDish).toBeNull();

  await button('Навички').tap();
  await node.tap();
  await button('Віддати').tap();
  await expect(details.getByRole('alert')).toHaveText('Віддати за 200 ₴? Повернеться 1 очко Лева і 1 очко Міри.');
  await expect(button('Так, віддати')).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath('family-refund.png') });
  await button('Так, віддати').tap();
  await expect.poll(saved).toEqual({ owned: false, sp: [1, 1], cashMinor: state.cashMinor - 20_000, familyDish: null });
  await expect(button('Вивчити')).toBeEnabled();
});
