import { expect, savedSlots, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { explanations, lessons } from '../../src/content/story';

test('Mira learns D08 and the estimates follow the shift', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 667, height: 320 });
  const state = createGameState(1);
  Object.assign(state, { day: 8, phase: 'night', skills: ['D01', 'D02', 'D06'], story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false } });
  state.growth['hero-2'].sp = 1;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();

  const radar = page.getByRole('region', { name: 'Районний радар' });
  await page.getByRole('button', { name: 'Зміна', exact: true }).tap();
  await expect(radar).toHaveCount(0);

  await page.getByRole('button', { name: 'Герої' }).tap();
  await page.getByRole('button', { name: /^Районний радар/ }).tap();
  await page.getByRole('button', { name: 'Вивчити' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary!.state.skills).toContain('D08');

  await page.getByRole('button', { name: 'Зміна', exact: true }).tap();
  const hours = radar.locator('tbody tr');
  const total = radar.getByRole('heading');
  await expect(hours).toHaveCount(6);
  await expect(radar).toContainText('Враховано:');
  const long = await total.textContent();
  await radar.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('radar.png') });

  await page.getByRole('button', { name: 'Працювати 4 год' }).tap();
  await expect(hours).toHaveCount(4);
  await expect(hours.last()).toContainText('12:00–13:00');
  await expect(total).not.toHaveText(long!);
});
