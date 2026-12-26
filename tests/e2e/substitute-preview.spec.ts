import { expect, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';

test('the substitute skill explains its cost and remains locked', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(1);
  Object.assign(state, { day: 2, phase: 'night', skills: ['F05'] });
  state.growth['hero-1'] = { level: 3, xp: 0, sp: 1, today: 0 };
  state.story.hints = false;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.locator('.fullscreen-note button').tap();
  await page.getByRole('button', { name: 'Навички', exact: true }).tap();
  await page.getByRole('button', { name: /З нічого — вечеря/ }).tap();
  const details = page.locator('.skill-details');
  await expect(details).toContainText('Кожна заміна знижує якість');
  await expect(details).toContainText('Ще готується');
  await expect(details.getByRole('button', { name: 'Замкнено' })).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath('substitute-skill.png') });
});
