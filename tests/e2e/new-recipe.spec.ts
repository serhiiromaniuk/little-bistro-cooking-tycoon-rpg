import { expect, savedSlots, seedSave, test } from './fixtures';
import { explanations, lessons } from '../../src/content/story';
import { createGameState } from '../../src/core/state';

for (const large of [false, true]) test(`takes the salad to the next morning’s menu, large text ${large}`, async ({ page }) => {
  await page.addInitScript(value => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: value })), large);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const night = createGameState(0);
  Object.assign(night, { phase: 'night', story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening'], opened: [], hints: false } });
  await seedSave(page, night);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();

  const card = page.getByRole('region', { name: 'Новий рецепт: Овочевий салат' });
  const menuTab = page.getByRole('button', { name: 'Меню', exact: true });
  await expect(menuTab).toHaveAccessibleDescription('Нове');
  await page.screenshot({ path: test.info().outputPath('card.png') });
  await card.getByRole('button', { name: 'Додати в меню й до кошика' }).tap();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Запаси', exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const name of ['Томат', 'Огірок', 'Олія']) {
    const ingredient = page.locator('.night-stock-card', { has: page.locator('summary', { hasText: name }) });
    await ingredient.locator('summary').tap();
    await expect(ingredient.locator('.basket-controls span')).toHaveText('4');
  }
  await page.getByRole('button', { name: 'Купити запаси' }).tap();
  await expect(page.locator('.basket-controls span').filter({ hasText: /[1-9]/ })).toHaveCount(0);

  await menuTab.tap();
  await page.locator('.item-card summary', { hasText: 'Овочевий салат' }).tap();
  await expect(page.getByRole('button', { name: 'Прибрати: Овочевий салат' })).toBeVisible();
  await expect(menuTab).not.toHaveAccessibleDescription('Нове');
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.phase).toBe('morning');
  const { state } = (await savedSlots(page)).primary!;
  expect([state.day, state.menu.includes('salad')]).toEqual([2, true]);
});
