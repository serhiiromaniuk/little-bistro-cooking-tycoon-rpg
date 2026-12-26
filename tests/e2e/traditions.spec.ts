import { createGameState } from '../../src/core/state';
import { expect, savedSlots, seedSave, test } from './fixtures';

test('shows the gain and price before learning family traditions', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(1);
  Object.assign(state, { day: 8, phase: 'night', skills: ['F01', 'F03', 'F04', 'D01', 'D02', 'D06', 'D08'] });
  for (const id of ['hero-1', 'hero-2'] as const) state.growth[id] = { level: 9, xp: 0, sp: 1, today: 0 };
  state.story.hints = false;
  state.story.learned = ['third-morning'];
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('note').getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: 'Навички', exact: true }).tap();
  await page.getByRole('button', { name: /^Сімейні традиції,/ }).tap();
  const details = page.locator('.skill-details');
  await expect(details).toContainText('+8 до якості');
  await expect(details).toContainText('кухарі не отримують');
  await details.getByRole('button', { name: 'Вивчити', exact: true }).tap();
  await expect(details.getByRole('alert')).toContainText('1 очко Лева і 1 очко Міри');
  await expect(details.getByRole('alert')).toContainText('по 3 ₴ чайових');
  await page.screenshot({ path: test.info().outputPath('traditions.png') });
  await details.getByRole('button', { name: 'Так, вивчити' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary!.state.skills).toContain('J03');
});
