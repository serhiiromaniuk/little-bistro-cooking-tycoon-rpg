import { createGameState } from '../../src/core/state';
import { expect, savedSlots, seedSave, test } from './fixtures';

test('hires the waiter and assistant, reorders work, and both work', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(1);
  Object.assign(state, { day: 2, phase: 'night', skills: ['D03', 'D11', 'D12', 'F07', 'F09', 'F10'], wroteOff: true });
  state.story.hints = false;
  state.story.learned = ['third-morning'];
  state.wares.plate.clean--; state.wares.plate.dirty++;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: 'Персонал', exact: true }).tap();
  await page.getByRole('button', { name: 'Найняти: Софія' }).tap();
  await page.getByRole('button', { name: 'Найняти: Оля' }).tap();
  const card = page.getByRole('region', { name: 'Оля' });
  await card.getByRole('button', { name: 'Підняти: Миття посуду' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.staff.find(w => w.id === 'assistant-1')?.jobs).toEqual(['wash', 'chop']);
  await expect(card).toContainText('Рівень 1');
  await page.screenshot({ path: test.info().outputPath('priorities.png') });
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  await page.getByRole('button', { name: 'Відкрити', exact: true }).tap();
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(200));
    return (await savedSlots(page)).primary?.state.staff.map(w => ({ id: w.id, xp: w.xp }));
  }, { timeout: 30000 }).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'assistant-1', xp: expect.any(Number) }), expect.objectContaining({ id: 'waiter-1', xp: expect.any(Number) })]));
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(500));
    return (await savedSlots(page)).primary?.state.staff.every(w => w.xp > 0);
  }, { timeout: 30000 }).toBe(true);
});
