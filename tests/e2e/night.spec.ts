import { expect, savedSlots, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { createSession } from '../../src/app/session';

 test('night shopping and menu survive reload and the next morning', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  const state = createGameState(1);
  Object.assign(state, { tick: 6600, phase: 'service', phaseStartTick: 600 });
  const session = createSession(() => {}, { state });
  session.frame(0); session.frame(100); session.goToNight();
  await page.goto('/?renderer=canvas');
  await seedSave(page, session.exportSave().state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  if (await page.getByRole('button', { name: 'Зрозуміло' }).isVisible()) await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: 'Більше: Яйця' }).tap();
  await page.getByRole('button', { name: 'Купити запаси' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.cashMinor).toBe(78200);
  await page.getByRole('button', { name: 'Магазин', exact: true }).tap();
  await page.getByRole('button', { name: 'Купити: Дошка' }).tap();
  await expect(page.getByRole('button', { name: 'Куплено' })).toBeVisible();
  await page.getByRole('button', { name: 'Меню', exact: true }).tap();
  await page.getByRole('button', { name: 'Прибрати: Чай' }).tap();
  await expect(page.getByRole('button', { name: 'Додати: Чай' })).toBeVisible();
  for (const tab of ['Запаси', 'Магазин', 'Меню']) {
    await page.getByRole('button', { name: tab, exact: true }).tap();
    const sizes = await page.locator('.night-content button').evaluateAll(buttons => buttons.map(b => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }));
    expect(sizes.every(([w, h]) => w! >= 44 && h! >= 44)).toBe(true);
  }
  await page.screenshot({ path: test.info().outputPath('night.png') });
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  if (await page.getByRole('button', { name: 'Зрозуміло' }).isVisible()) await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(page.getByText('Яйця: 7', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Магазин', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Куплено' })).toBeVisible();
  await page.getByRole('button', { name: 'Меню', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Додати: Чай' })).toBeVisible();
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  await expect(page.getByText(/День 2 · 08:30/)).toBeVisible();
  const saved = (await savedSlots(page)).primary!.state;
  expect(saved).toMatchObject({ day: 2, phase: 'morning', cashMinor: 53200, items: ['chalkboard'], menu: ['toast', 'fried-eggs'] });
  expect(saved.batches.filter(b => b.ingredientId === 'eggs').reduce((n, b) => n + b.count, 0)).toBe(7);
});
