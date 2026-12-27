import { expect, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';

test('fills the basket for the selected menu', async ({ page }) => {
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
  const tomato = page.locator('.night-row', { has: page.getByRole('button', { name: 'Більше: Томат' }) });
  await expect(tomato.locator('.basket-controls span')).toHaveText('8');
  await expect(page.getByRole('button', { name: 'Додати потрібні продукти до кошика' })).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath('basket.png') });
});
