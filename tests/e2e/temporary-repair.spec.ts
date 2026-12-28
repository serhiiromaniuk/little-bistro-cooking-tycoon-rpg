import { expect, savedSlots, seedSave, test } from './fixtures';
import { breakdownOf } from '../../src/core/breakdowns';
import { temporaryFixOf } from '../../src/core/modifications';
import { createGameState } from '../../src/core/state';
import { explanations, lessons } from '../../src/content/story';
import { money } from '../../src/content/money';

test('a paid patch survives reload and the fault returns when it expires', async ({ page }, testInfo) => {
  const items = ['second-burner'];
  const seed = Array.from({ length: 2000 }, (_, i) => i + 1).find(i => breakdownOf(i, 8, items)?.fault.id === 'stove')!;
  const fault = breakdownOf(seed, 8, items)!;
  const state = createGameState(seed);
  Object.assign(state, { day: 8, phase: 'service', items, skills: ['D09', 'D10'], story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false } });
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
  await page.getByRole('button', { name: 'Ремонт' }).tap();
  const panel = page.getByRole('dialog', { name: 'Ремонт' });
  const patch = panel.getByRole('button', { name: `Тимчасово · ${money(temporaryFixOf(fault).costMinor)} · на 2 години` });
  await expect(patch).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('temporary-repair.png') });
  await patch.tap();
  await expect.poll(sign).toBeNull();
  await expect(panel.getByRole('button', { name: /залишилось/ })).toBeDisabled();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.patchTicks.length).toBe(1);
  await resume();
  await expect.poll(sign).toBeNull();
  await expect(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(1000));
    await expect.poll(sign, { timeout: 200 }).toBe('⚠ Зламано');
  }).toPass({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Ремонт' }).tap();
  await expect(page.getByRole('dialog', { name: 'Ремонт' }).getByRole('button', { name: /Тимчасово.*на 2 години/ })).toBeEnabled();
});
