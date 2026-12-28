import { createGameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, seedSave, test } from './fixtures';

test('three payers have separate figures and the till remains tappable', async ({ page }, info) => {
  const state = awaitEggs(createGameState(1), 2);
  const third = { ...state.guests[0]!, id: 'g1-3' };
  state.guests.push(third);
  state.orders.push({ ...state.orders[0]!, id: third.id, guestId: third.id });
  const places = [{ x: 9, y: 6 }, { x: 9, y: 7 }, { x: 8, y: 7 }];
  state.guests.forEach((guest, i) => Object.assign(guest, { phase: i ? 'to-desk' : 'paying', sinceTick: i ? 0 : 100, quality: 80, tableId: null, cell: places[i], path: [], ware: null }));
  Object.assign(state, { tick: 100, phase: 'service', phaseStartTick: 100, activeCharacterId: 'hero-2' });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await cameraSettled(page);
  await expect.poll(() => page.evaluate(ids => ids.map(id => window.__bistro!.spritePosition!(id)), state.guests.map(g => g.id))).not.toContain(null);
  const positions = await page.evaluate(ids => ids.map(id => window.__bistro!.spritePosition!(id)), state.guests.map(g => g.id));
  expect(new Set(positions.map(p => `${p!.x},${p!.y}`)).size).toBe(3);
  expect(await page.evaluate(() => window.__bistro!.targetPoint!('cash-desk'))).not.toBeNull();
  await page.screenshot({ path: info.outputPath('till.png') });
});
