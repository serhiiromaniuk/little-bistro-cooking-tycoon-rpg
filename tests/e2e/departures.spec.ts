import { startLayout } from '../../src/content/layout';
import { createGameState } from '../../src/core/state';
import type { Guest } from '../../src/core/guests';
import { awaitEggs, takeWares } from '../unit/waiting';
import { advanceUntil, expect, seedSave, signals, targetPoint, test } from './fixtures';

const { queue, desk } = startLayout.guestCells;

test('a guest turned away at a full door is shown at the entrance', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  // One guest at the desk, both tables dirty, the line full, and one more on the way, far enough to look before.
  const state = awaitEggs(createGameState(1));
  Object.assign(state.guests[0]!, { phase: 'paying', tableId: null, quality: 90, cell: { ...desk } });
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, tableWares: { 'table-1': 'plate', 'table-2': 'plate' } });
  for (const [place, cell] of queue.entries()) {
    // The last guest gives up one tick after the next one finds the door full.
    state.guests.push({ ...state.guests[0]!, id: `g1-${place + 2}`, phase: 'queue', quality: null, patience: place === 4 ? 201 : 2000, cell: { ...cell } } satisfies Guest);
  }
  state.arrivals = [{ id: 'g1-7', tick: state.tick + 200, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2000 }];
  takeWares(state);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  const till = await targetPoint(page, 'cash-desk');
  await page.touchscreen.tap(till.x, till.y);

  // The one who paid leaves under a tag of another shape than those who gave up.
  await advanceUntil(page, () => signals(page)).toContain('tag-paid');
  // The walk to the door takes just nine ticks. Watch the actual draws through it.
  await page.evaluate(tick => {
    const game = window.__bistro!;
    game.advanceFrames!(tick - game.session!().tick);
  }, state.arrivals[0]!.tick);
  const frame = await page.waitForFunction(() => {
    const game = window.__bistro!;
    const marks = game.marks!();
    if (marks.some(({ key }) => key === 'guest-g1-6')) {
      return { signs: marks.map(({ key, text }) => `${key}: ${text}`), signals: game.roomSignals!().shown };
    }
    return null;
  }, null, { timeout: 5000 });
  const shown = (await frame.jsonValue())!;
  expect(shown.signs).toEqual(expect.arrayContaining([
    'door-0: ✕ Черга повна',
    'guest-g1-6: ✕ Довга черга',
  ]));
  expect(shown.signals).toContain('tag-lost');
  await page.screenshot({ path: test.info().outputPath('departures.png') });
});
