import { expect, test } from './fixtures';

test('a touch tap on «Грати» opens the game screen', async ({ page }) => {
  await page.goto('/');
  const play = page.getByRole('button', { name: 'Грати' });

  await play.tap();

  await expect(page.getByRole('main', { name: 'Ігровий екран' })).toBeVisible();
  await expect(play).toBeHidden();
});
