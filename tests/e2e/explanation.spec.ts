import { expect, seedSave, test } from './fixtures';
import { lessons } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { fullPatience } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';

test('patience explanation leaves the controls clear at 667×320', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  const pause = createPauseController();
  dispatch(state, pause, { type: 'OPEN_BISTRO' });
  while (state.guests[0]?.phase !== 'ordering') step(state, pause);
  const guest = state.guests[0]!;
  guest.patience = fullPatience(guest.type, state.day) / 2;
  state.story.learned = [...lessons.map(({ id }) => id), 'intro'];
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  const card = page.locator('[data-lesson="patience"]');
  await expect(card).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('patience.png') });
  const overlaps = await card.evaluate(element => {
    const a = element.getBoundingClientRect();
    return [...document.querySelectorAll('button')].filter(button => !element.contains(button) && button.offsetWidth && button.offsetHeight).map(button => {
      const b = button.getBoundingClientRect();
      return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top ? button.textContent : null;
    }).filter(Boolean);
  });
  expect(overlaps).toEqual([]);
  await card.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' }).getByText('Терпіння гостя.')).toBeVisible();
});
