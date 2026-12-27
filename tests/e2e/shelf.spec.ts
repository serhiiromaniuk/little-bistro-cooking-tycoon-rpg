// The dish set aside lies on the counter beside the work and the clean stacks (T46), on the small phone.
import { advanceUntil, cameraSettled, expect, seedSave, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitToast, raw, takeWares } from '../unit/waiting';

test.use({ viewport: { width: 667, height: 320 } });

test('a dish set aside shows on the counter while another is assembled there', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitToast(createGameState(1));
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, story: { learned: [], opened: [], hints: false } });
  state.aside = { ...raw('pasta'), stepsDone: 1, worked: 210 };
  takeWares(state);
  await page.goto('/?renderer=canvas&shelf=1');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  const prop = (id: string) => page.evaluate(id => window.__bistro!.decorProp?.(id)?.frame ?? null, id);
  await expect.poll(() => prop('aside')).toBe('food-pasta-1');

  const point = await targetPoint(page, 'counter');
  await page.touchscreen.tap(point.x, point.y);
  await advanceUntil(page, () => prop('work-hero-1')).toMatch(/^food-toast/);
  expect(await prop('aside')).toBe('food-pasta-1');
  expect((await page.evaluate(() => window.__bistro!.ware!())).shown).toHaveProperty('clean-plate');
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('aside.png') });
});
