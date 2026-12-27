import { expect, savedSlots, seedSave, test } from './fixtures';
import { breakdownOf } from '../../src/core/breakdowns';
import { createGameState } from '../../src/core/state';
import { explanations, lessons } from '../../src/content/story';
import { money } from '../../src/content/money';

test('a broken stove is marked, repaired for money and stays repaired after a reload', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const items = ['second-burner'];
  const seed = Array.from({ length: 2000 }, (_, i) => i + 1).find(i => breakdownOf(i, 8, items)?.fault.id === 'stove')!;
  const fault = breakdownOf(seed, 8, items)!;
  const state = createGameState(seed);
  Object.assign(state, { day: 8, items, story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  const resume = async () => {
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити' }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  };
  await resume();
  const sign = () => page.evaluate(() => window.__bistro?.brokenSign?.() ?? null);
  await expect.poll(sign).toBe('⚠ Зламано');
  await page.screenshot({ path: testInfo.outputPath('broken.png') });
  await page.getByRole('button', { name: 'Ремонт' }).tap();
  const panel = page.getByRole('region', { name: 'Ремонт' });
  await expect(panel).toContainText(fault.fault.headline);
  await expect(panel).toContainText(fault.stillWorks);
  await panel.getByRole('button', { name: `Полагодити · ${money(fault.repairMinor)}` }).tap();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ремонт' })).toHaveCount(0);
  await expect.poll(sign).toBeNull();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.repairTick ?? null).not.toBeNull();
  expect((await savedSlots(page)).primary!.state.cashMinor).toBe(state.cashMinor - fault.repairMinor);
  await resume();
  await expect(page.locator('.hud-top')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ремонт' })).toHaveCount(0);
  expect(await sign()).toBeNull();
});
