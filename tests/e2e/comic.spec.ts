import { expect, savedSlots, test } from './fixtures';

test('new game, reload, replay the intro and skip the first evening', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати', exact: true }).tap();
  const intro = page.getByRole('dialog', { name: 'Як усе почалося' });
  await expect(page.locator('.comic')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('comic.png') });
  const comic = page.locator('.comic');
  for (let i = 0; i < 3; i++) await comic.getByRole('button', { name: 'Далі' }).tap();
  await comic.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.story.learned).toContain('intro');
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  const pause = page.getByRole('dialog', { name: 'Пауза' });
  await expect(pause).toBeVisible();
  await expect(page.locator('.comic')).toHaveCount(0);
  await pause.getByRole('button', { name: 'Як усе почалося' }).tap();
  await expect(intro).toBeVisible();
  for (let i = 0; i < 3; i++) await intro.getByRole('button', { name: 'Далі' }).tap();
  await intro.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(pause).toBeVisible();
  await pause.getByRole('button', { name: 'Продовжити' }).tap();
  for (const phase of ['service', 'closing', 'evening']) {
    await page.evaluate(() => window.__bistro!.advanceFrames!(8000));
    await expect.poll(async () => (await savedSlots(page)).primary?.state.phase).toBe(phase);
  }
  const evening = page.getByRole('dialog', { name: 'Перший вечір' });
  await expect(evening).toBeVisible();
  await evening.getByRole('button', { name: 'Пропустити' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.story.learned).toContain('first-evening');
  await expect(evening).toHaveCount(0);
});
