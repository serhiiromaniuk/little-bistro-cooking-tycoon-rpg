import { expect, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';

for (const large of [false, true]) test(`fills the basket for the selected menu, large text ${large}`, async ({ page }) => {
  await page.addInitScript(value => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: value })), large);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const night = createGameState(0);
  Object.assign(night, { day: 2, phase: 'night', menu: ['salad', 'pasta'], story: { learned: [], opened: [], hints: false } });
  await seedSave(page, night);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: 'Додати потрібні продукти до кошика' }).tap();
  const tomato = page.locator('.night-stock-card', { has: page.locator('summary', { hasText: 'Томат' }) });
  await tomato.locator('summary').tap();
  await expect(tomato.locator('.basket-controls span')).toHaveText('8');
  await expect(page.getByRole('button', { name: 'Додати потрібні продукти до кошика' })).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath('basket.png') });
});
