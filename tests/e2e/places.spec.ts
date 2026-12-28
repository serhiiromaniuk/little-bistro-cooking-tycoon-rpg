import { createGameState } from '../../src/core/state';
import { expect, resumeWithLooks, seedSave, test } from './fixtures';

test('the places panel selects heroes and returns keyboard focus', async ({ page }) => {
  const state = createGameState(1);
  Object.assign(state, { phase: 'service', tick: 1000, phaseStartTick: 1000, arrivals: [], story: { learned: [], opened: [], hints: false } });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, 0);
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.click();
  const day = page.locator('.hud-info');
  await day.focus();
  await page.keyboard.press('Enter');
  const shift = page.getByRole('dialog', { name: 'День 1' });
  await shift.getByRole('button', { name: 'Місця й дії' }).focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: 'Місця й дії' });
  await expect(panel).toBeVisible();
  const mira = panel.getByRole('button', { name: /Міра/ });
  await mira.focus();
  await page.keyboard.press('Enter');
  await expect(mira).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await panel.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await page.screenshot({ path: test.info().outputPath('places.png') });
  await page.keyboard.press('Escape');
  await expect(day).toBeFocused();
});
