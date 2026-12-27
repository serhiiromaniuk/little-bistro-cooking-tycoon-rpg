import { expect, seedSave, test } from './fixtures';
import { districtOf } from '../../src/core/district';
import { createGameState } from '../../src/core/state';
import { explanations, lessons } from '../../src/content/story';

test('tomorrow’s district forecast becomes the morning headline', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const seed = Array.from({ length: 100 }, (_, i) => i + 1).find(i => districtOf(i, 8).event !== null)!;
  const tomorrow = districtOf(seed, 8);
  const state = createGameState(seed);
  Object.assign(state, { day: 7, phase: 'night', story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const bulletin = page.getByRole('region', { name: 'Районний вісник' });
  await bulletin.locator('summary').tap();
  await expect(bulletin.getByText(tomorrow.weather.forecast)).toBeVisible();
  await expect(bulletin.getByText(tomorrow.event!.forecast)).toBeVisible();
  await expect(bulletin).toContainText(tomorrow.weather.headline);
  await expect(bulletin).toContainText(tomorrow.weather.forecast);
  await expect(bulletin).toContainText(tomorrow.event!.headline);
  await expect(bulletin).toContainText(tomorrow.event!.forecast);
  await page.screenshot({ path: testInfo.outputPath('district.png') });
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  await expect(bulletin).toContainText(tomorrow.weather.headline);
  await expect(bulletin).toContainText(tomorrow.event!.headline);
});
