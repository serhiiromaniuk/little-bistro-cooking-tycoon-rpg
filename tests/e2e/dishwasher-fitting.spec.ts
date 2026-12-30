import { expect, savedSlots, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { explanations, lessons } from '../../src/content/story';

test('buys a dishwasher rack and keeps it after reload', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  Object.assign(state, { day: 8, phase: 'night', skills: ['D09', 'F05', 'F14'], items: ['dishwasher', 'second-burner'], cashMinor: 100_000, ledger: { openingMinor: 100_000, entries: [] }, story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false } });
  await seedSave(page, state);
  const resume = async () => {
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    const note = page.getByRole('note').getByRole('button');
    if (await note.isVisible()) await note.tap();
  };
  await page.reload(); await resume();
  await page.getByRole('button', { name: 'Будівництво' }).tap();
  const card = page.getByRole('region', { name: 'Посудомийка' });
  await expect(card).toContainText('За раз миється більше посуду');
  await expect(card).toContainText('Кожне миття триває довше');
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('rack.png') });
  await expect(page.getByRole('region', { name: 'Друга конфорка' })).toContainText('Турбопальник');
  await card.locator('summary', { hasText: 'Другий поверх кошиків' }).tap();
  await card.getByRole('button', { name: 'Встановити: Другий поверх кошиків' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary!.state.fitted.dishwasher).toBe('double-rack');
  await page.reload(); await resume();
  await page.getByRole('button', { name: 'Будівництво' }).tap();
  await card.locator('summary', { hasText: 'Другий поверх кошиків' }).tap();
  await expect(card.getByRole('button', { name: 'Зняти: Другий поверх кошиків' })).toBeVisible();
  expect((await savedSlots(page)).primary!.state.cashMinor).toBe(60_000);
});
