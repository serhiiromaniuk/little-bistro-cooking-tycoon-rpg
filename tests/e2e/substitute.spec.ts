// F06 on a small phone (TR §3.3 «T29 substitutes»): an order with no butter is cooked with oil, and
// the ticket says what that costs.
import { collect, expect, savedSlots, seedSave, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { expiryOf } from '../../src/core/stock';
import { awaitEggs } from '../unit/waiting';

test.use({ viewport: { width: 667, height: 320 } });

test('an order without butter is made with oil and shows the quality it costs', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(0));
  Object.assign(state, { phase: 'service', skills: ['F05', 'F06'], story: { learned: ['intro'], opened: [], hints: false },
    batches: ([['eggs', 1, 1800], ['oil', 1, 500]] as const).map(([ingredientId, count, unitCostMinor]) => ({ id: ingredientId, ingredientId, count, unitCostMinor, expiresDay: expiryOf(ingredientId, 0) })) });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.locator('.fullscreen-note button').tap();

  await page.locator('.ticket button').tap();
  const swap = page.locator('.ticket-swap');
  await expect(swap).toHaveText('Заміна: масло → олія · якість −5');
  // The line is whole on the small screen.
  expect(await swap.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('substitute-ticket.png') });
  await page.getByRole('button', { name: 'Закрити' }).tap();

  await collect(page);
  const stove = await targetPoint(page, 'stove');
  await page.touchscreen.tap(stove.x, stove.y);
  await expect.poll(async () => (await savedSlots(page)).primary!.state.stations.stove?.food, { timeout: 15_000 })
    .toMatchObject({ costMinor: 2300, swapped: ['butter'] });
  expect((await savedSlots(page)).primary!.state.batches.map(({ count }) => count)).toEqual([0, 0]);
  await page.locator('.ticket button').tap();
  await expect(swap).toHaveText('Заміна: масло → олія · якість −5');
});
