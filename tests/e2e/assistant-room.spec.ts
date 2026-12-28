import { expect, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';

test('Olia loads the dishwasher and returns its batch to the clean stacks', async ({ page }) => {
  test.setTimeout(120_000);
  const state = createGameState(1);
  Object.assign(state, { day: 5, phase: 'night', items: ['dishwasher'], skills: ['F01', 'F05', 'F07', 'F09', 'F10', 'F14'], wroteOff: true, story: { learned: [], opened: [], hints: false } });
  expect(dispatch(state, createPauseController(), { type: 'HIRE_WORKER', workerId: 'assistant-1' }).accepted).toBe(true);
  state.phase = 'service';
  state.arrivals = [];
  state.wares.plate = { clean: 4, dirty: 2 };
  expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  const shown = () => page.evaluate(() => window.__bistro!.ware?.().shown ?? {});
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(1));
    const room = await shown();
    return [room['dirty-plate'], room['clean-plate']];
  }, { timeout: 30_000, intervals: [10] }).toEqual([undefined, 'clean-plates-4']);
  await page.screenshot({ path: test.info().outputPath('batch.png') });
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(1));
    return (await shown())['clean-plate'];
  }, { timeout: 30_000, intervals: [10] }).toBe('clean-plates-6');
  await page.screenshot({ path: test.info().outputPath('stacked.png') });
});
