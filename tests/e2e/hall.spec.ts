import { cameraSettled, expect, seedSave, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { step } from '../../src/core/clock';

test('the finished hall fits and its new tables can be tapped', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  Object.assign(state, { day: 2, phase: 'night', cashMinor: 1_000_000, ledger: { openingMinor: 1_000_000, entries: [] } });
  const pause = createPauseController();
  expect(dispatch(state, pause, { type: 'START_PROJECT', projectId: 'larger-hall' }).accepted).toBe(true);
  for (let day = 0; day < 5; day++) {
    expect(dispatch(state, pause, { type: 'START_NEXT_DAY' }).accepted).toBe(true);
    for (let i = 0; i < 15000 && state.phase !== 'evening'; i++) step(state, pause, []);
    expect(state.phase).toBe('evening');
    expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted).toBe(true);
  }
  expect(dispatch(state, pause, { type: 'START_NEXT_DAY' }).accepted).toBe(true);
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Міра, готова' }).tap();
  await cameraSettled(page);
  for (const id of ['table-3', 'table-4', 'table-5', 'table-6']) expect(await targetPoint(page, id)).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('hall.png') });
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await cameraSettled(page);
  for (const id of ['table-3', 'table-4', 'table-5', 'table-6']) {
    const point = await targetPoint(page, id);
    await page.touchscreen.tap(point.x, point.y);
    await expect.poll(() => page.evaluate(() => window.__bistro?.selected)).toBe(id);
  }
});
