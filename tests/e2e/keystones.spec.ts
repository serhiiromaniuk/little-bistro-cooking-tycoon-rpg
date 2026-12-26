import { createGameState } from '../../src/core/state';
import { expect, savedSlots, seedSave, test } from './fixtures';

test('choosing a place for regulars closes the other keystones', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(1);
  Object.assign(state, { day: 8, phase: 'night', wroteOff: true, skills: ['F01', 'F03', 'F04', 'F05', 'F14', 'F07', 'F09', 'F10', 'D01', 'D02', 'D06', 'D08', 'D09', 'D10'] });
  for (const id of ['hero-1', 'hero-2'] as const) state.growth[id] = { level: 20, xp: 0, sp: 5, today: 0 };
  state.story.hints = false;
  state.story.learned = ['third-morning'];
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('note').getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: 'Навички', exact: true }).tap();
  await page.getByRole('button', { name: /^Місце для своїх,/ }).tap();
  const details = page.locator('.skill-details');
  await expect(details).toContainText('Оксана й Тарас');
  await expect(details).toContainText('на 20% менше');
  await details.getByRole('button', { name: 'Вивчити', exact: true }).tap();
  await expect(details.getByRole('alert')).toContainText('1 очко Лева і 1 очко Міри');
  await page.screenshot({ path: test.info().outputPath('keystone.png') });
  await details.getByRole('button', { name: 'Так, вивчити' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary!.state.skills).toContain('J05');
  for (const name of ['Сімейні традиції', 'Кухня майбутнього']) {
    await page.getByRole('button', { name: new RegExp(`^${name},`) }).tap();
    await expect(details).toContainText('Спершу віддай «Місце для своїх»');
    await expect(details.getByRole('button', { name: 'Замкнено', exact: true })).toBeDisabled();
  }
});
