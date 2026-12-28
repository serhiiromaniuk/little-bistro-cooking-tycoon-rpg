// Next place (Playtest2 §3 rules 3 and 5), on the smallest screen: with a load in Lev's hands the places
// where it can go are outlined and on the screen, and the first ticket and his portrait say the step.
import type { Page } from '@playwright/test';
import { advanceUntil, cameraSettled, collect, expect, seedSave, signals, targetPoint, test } from './fixtures';
import { createGameState, type GameState } from '../../src/core/state';
import { findDish } from '../../src/content/dishes';
import { awaitEggs } from '../unit/waiting';

/** Table 1 waits for a toast and table 2 for eggs; `change` hands Lev something. */
function waiting(change: (state: GameState) => void = () => {}): GameState {
  const state = awaitEggs(createGameState(1), 2);
  Object.assign(state.orders[0]!, { dishId: 'toast', priceMinor: findDish('toast')!.priceMinor });
  for (const guest of state.guests) guest.patience = 3600;
  Object.assign(state, { phase: 'service', tick: 1000, phaseStartTick: 1000, story: { learned: [], opened: [], hints: false } });
  change(state);
  return state;
}

async function load(page: Page, state: GameState) {
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.addStyleTag({ content: '.dev-panel { display: none; }' });
}

const outlined = (page: Page) => page.evaluate(() => [...window.__bistro?.roomSignals?.().outlined ?? []].sort());

/** These places and no others have an outline, whole on the screen, and each can be tapped. */
async function outlines(page: Page, places: string[]) {
  await expect.poll(() => outlined(page)).toEqual(places);
  await cameraSettled(page);
  expect(await signals(page)).toContain('frame-work');
  for (const id of places) {
    const box = await page.evaluate(place => window.__bistro!.targetRect!(place)!, id);
    expect(box.left >= 0 && box.top >= 0 && box.right <= 667 && box.bottom <= 320, `${id} ${JSON.stringify(box)}`).toBe(true);
    await targetPoint(page, id);
  }
}

const firstStep = (page: Page) => page.locator('.ticket').first().locator('.ticket-next strong');

test('at 667×320 the places for the load in Lev’s hands are outlined, and the first ticket names the step', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await load(page, waiting());
  await expect(firstStep(page)).toHaveText('Візьми хліб · стіл 1');
  await expect(firstStep(page)).toBeInViewport();
  await expect(page.getByRole('button', { name: /^Лев, Візьми хліб/ })).toBeVisible();

  await collect(page);
  await outlines(page, ['counter', 'shelf']);
  // No frame of the tap stays behind to pass for a third place.
  await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBeNull();
  await expect(firstStep(page)).toHaveText('Збери на стільниці · стіл 1');
  await expect(firstStep(page)).toBeInViewport();
  await expect(page.getByRole('button', { name: /^Лев, Збери на стільниці/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('toast-tray.png') });

  // A tap on an outlined place takes the load there.
  const shelf = await targetPoint(page, 'shelf');
  await page.touchscreen.tap(shelf.x, shelf.y);
  await advanceUntil(page, () => page.evaluate(() => window.__bistro!.heroes!()[0]!.carrying)).toBeNull();
  await expect(firstStep(page)).toHaveText('Забери з полиці · стіл 1');

  await load(page, waiting(state => {
    state.characters[0]!.load = ['plate', 'plate'];
    state.wares.plate.clean -= 2;
  }));
  await outlines(page, ['rack', 'sink']);
  await expect(firstStep(page)).toHaveText('Руки зайняті');
  await expect(page.getByRole('button', { name: /^Лев, Віднеси посуд до мийки/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('dirty-ware.png') });
});
