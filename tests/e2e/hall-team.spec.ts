// Sofiia and Mira share the pass (T58): Mira takes over the table Sofiia is heading to, and Sofiia
// goes on to the other one with her own dish.
import type { Page } from '@playwright/test';
import { advanceUntil, expect, seedSave, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitEggs, plated, takeWares } from '../unit/waiting';

const says = (page: Page) => page.evaluate(() => window.__bistro!.staff?.().find(({ id }) => id === 'waiter-1')?.says ?? '');
const dishOfMira = (page: Page) => page.evaluate(() => window.__bistro!.heroes!()[1]!.carrying?.dishId ?? null);
async function tap(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

test('Mira takes Sofiia’s table by taps and Sofiia serves the other', async ({ page }) => {
  const state = awaitEggs(createGameState(1), 2);
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, activeCharacterId: 'hero-2', skills: ['D03', 'D11'], story: { learned: [], opened: [], hints: false } });
  state.staff = [{ id: 'waiter-1', works: true, xp: 0, level: 1, jobs: ['deliver', 'order'], cell: { x: 7, y: 7 }, walk: null, task: null, carrying: null }];
  state.pass = [plated(), plated()];
  state.characters[1]!.cell = { x: 6, y: 2 };
  takeWares(state);
  // Somebody is due much later, so the shift does not close over the service.
  state.arrivals = [{ id: 'g1-8', tick: state.tick + 2000, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2700 }];
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();

  await expect.poll(() => says(page), { intervals: [20] }).toContain('несе гостю');
  await tap(page, 'pass');
  await expect.poll(() => dishOfMira(page), { intervals: [20] }).toBe('fried-eggs');
  // The first order is the one she set off with.
  await tap(page, 'table-1');
  await advanceUntil(page, () => dishOfMira(page)).toBeNull();
  await page.screenshot({ path: test.info().outputPath('handoff.png') });
  await advanceUntil(page, () => says(page)).toBe('Софія');
  await expect(page.getByText('Гість їсть')).toHaveCount(2);
});
