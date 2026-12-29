// Sofiia and Mira each carry a dish (T58): Mira takes over the table Sofiia is heading to, and Sofiia
// goes on to the other one with her own dish.
import type { Page } from '@playwright/test';
import { advanceUntil, expect, resumeWithLooks, seedSave, targetPoint, test } from './fixtures';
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
  // Across the hall from the table, so that a slow machine still taps before she is there.
  state.staff = [{ id: 'waiter-1', works: true, xp: 0, level: 1, jobs: ['deliver', 'order'], cell: { x: 11, y: 7 }, walk: null, task: null, carrying: plated() }];
  Object.assign(state.characters[1]!, { cell: { x: 6, y: 2 }, carrying: plated() });
  takeWares(state);
  // Somebody is due much later, so the shift does not close over the service.
  state.arrivals = [{ id: 'g1-8', tick: state.tick + 2000, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2700 }];
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  // The two seated and the one still to come.
  await resumeWithLooks(page, 3);

  await expect.poll(() => says(page), { intervals: [20] }).toContain('несе гостю');
  // The first order is the one she set off with.
  await tap(page, 'table-1');
  await advanceUntil(page, () => dishOfMira(page)).toBeNull();
  // Closed only now: the clock runs from «Продовжити», and Sofiia with it.
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.screenshot({ path: test.info().outputPath('handoff.png') });
  await advanceUntil(page, () => says(page)).toBe('Софія');
  await expect(page.locator('.ticket-eating')).toHaveCount(2);
});
