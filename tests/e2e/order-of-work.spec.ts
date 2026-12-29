// The order of work, shown in the room with hints off: «Першим» changes what the sources show, and a
// dish is followed from the pass to either table that ordered it. Only the waiting is hurried.
import type { Page } from '@playwright/test';
import { leaveShift, collect, advanceUntil, apart, cameraSettled, expect, heroes, seedSave, signals, placesClearOfTickets, targetPoint, test, oneEngine } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitEggs, plated, takeWares } from '../unit/waiting';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
/** Empty until the scene is made, so that a poll can wait for it. */
const marks = (page: Page) => page.evaluate(() => window.__bistro!.marks?.() ?? []);
const mark = async (page: Page, key: string) => {
  const found = (await marks(page)).find(item => item.key === key);
  return found ? [found.text, found.dish] : null;
};
const carried = async (page: Page, index = 0) => (await heroes(page))[index]!.carrying;

async function tap(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

test('the third order goes first, and its dish is followed from the pass to a table', oneEngine, async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  // The larger hall gives a third table; it can stand only from Day 7.
  const fresh = createGameState(1);
  fresh.day = 7;
  const service = awaitEggs(fresh, 2);
  service.built = ['larger-hall'];
  for (const table of ['table-3', 'table-4', 'table-5', 'table-6']) service.tableWares[table] = null;
  service.guests.push({ ...service.guests[1]!, id: 'g7-3', tableId: 'table-3', cell: { x: 7, y: 7 } });
  service.orders.push({ ...service.orders[1]!, id: 'g7-3', guestId: 'g7-3' });
  Object.assign(service.orders[0]!, { dishId: 'tea', priceMinor: 3000 });
  for (const guest of service.guests) guest.patience = 3600;
  Object.assign(service, { phase: 'service', phaseStartTick: service.tick, story: { learned: [], opened: [], hints: false } });

  await page.goto('/?renderer=canvas');
  await seedSave(page, service);
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await button(page, 'Зрозуміло').tap();
  await expect(page.locator('.hint-card')).toHaveCount(0);

  await expect.poll(() => mark(page, 'station-tea-corner')).toEqual(['1', 'tea']);
  await page.locator('.ticket[aria-label^="Яєчня, стіл 3"] button').tap();
  await button(page, 'Першим').tap();
  await expect.poll(() => mark(page, 'station-fridge')).toEqual(['1', 'fried-eggs']);
  await placesClearOfTickets(page);
  await page.screenshot({ path: test.info().outputPath('preview.png') });

  await collect(page);
  await tap(page, 'stove');
  await expect(page.getByRole('button', { name: /^Лев, несе яєчню до плити/ })).toBeVisible();
  await advanceUntil(page, async () => mark(page, 'pan-stove')).toEqual(['1', null]);
  expect(await page.evaluate(() => window.__bistro!.decorProp!('pan-stove')?.frame)).toBe('food-fried-eggs-heating');
  await expect(page.locator('.ticket').first().getByRole('button')).toHaveAttribute('aria-label', /На плиті/);
  expect((await mark(page, 'time-stove'))![0]).toMatch(/^\d+с$/);
  await tap(page, 'stove');
  await expect(page.getByText(/^Яєчня ще готується · ще \d+ с$/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('pan.png') });
  await page.evaluate(() => window.__bistro!.advanceFrames!(120));
  await tap(page, 'stove');
  await advanceUntil(page, async () => (await carried(page))?.stepsDone).toBe(2);
  await tap(page, 'counter');
  await advanceUntil(page, async () => (await carried(page))?.stepsDone).toBe(3);
  await tap(page, 'pass');
  await advanceUntil(page, () => carried(page)).toBeNull();

  await expect.poll(() => mark(page, 'pass')).toEqual(['→ стіл\n2, 3', null]);
  await page.screenshot({ path: test.info().outputPath('pass.png') });
  await button(page, /^Міра,/).tap();
  await tap(page, 'pass');
  await advanceUntil(page, async () => (await carried(page, 1))?.dishId).toBe('fried-eggs');
  await expect.poll(async () => (await marks(page)).filter(({ key }) => key.startsWith('table-')).map(({ key }) => key).sort()).toEqual(['table-table-2', 'table-table-3']);
  await page.screenshot({ path: test.info().outputPath('tables.png') });
  // Either will do: here the one whose guest is not first on the list.
  await tap(page, 'table-2');
  await advanceUntil(page, () => carried(page, 1)).toBeNull();
  await expect(page.locator('.ticket-eating')).toContainText('Стіл 2');
  expect((await marks(page)).filter(({ key }) => key.startsWith('table-'))).toEqual([]);
});

test('each of the three places on the pass is marked, with its tables named beside the pass', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const dishes = ['tea', 'fried-eggs', 'salad'];
  await page.goto('/?renderer=canvas');
  const picks: { x: number; y: number }[] = [];
  for (const [place, dishId] of dishes.entries()) {
    // Both guests want the dish in this place and nobody the others.
    const state = awaitEggs(createGameState(1), 2);
    for (const order of state.orders) order.dishId = dishId;
    state.pass = dishes.map(id => ({ ...plated(100, id), doneness: id === 'salad' ? null : 100 }));
    Object.assign(state, { phase: 'service', phaseStartTick: state.tick, activeCharacterId: 'hero-2', story: { learned: [], opened: [], hints: false } });
    takeWares(state);
    await seedSave(page, state);
    await page.reload();
    await button(page, 'Продовжити').tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await button(page, 'Зрозуміло').tap();
    await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
    await expect.poll(() => mark(page, 'pass')).toEqual(['→ стіл\n1, 2', null]);
    await cameraSettled(page);
    expect(await signals(page)).toEqual(expect.arrayContaining(['frame-pick', 'tag-plain']));
    const { label, pick, shelf } = await page.evaluate(() => {
      const { boxes } = window.__bistro!.roomSignals!();
      return { label: boxes.pass!, pick: boxes.pick!, shelf: window.__bistro!.targetRect!('pass')! };
    });
    // The tag goes where there is room, but never over the dish it is about.
    expect(apart(label, pick)).toBe(true);
    // The frame is on the shelf's model; a dish at its end may hang a little over the edge.
    const x = (pick.left + pick.right) / 2, y = (pick.top + pick.bottom) / 2;
    expect(x > shelf.left && x < shelf.right && y > shelf.top && y < shelf.bottom).toBe(true);
    picks.push({ x: pick.left, y: pick.top });
    await page.screenshot({ path: test.info().outputPath(`place-${place + 1}.png`) });
    await leaveShift(page);
  }
  // From the kitchen's end of the shelf to the far one, whichever dish is chosen.
  for (const [a, b] of [[0, 1], [1, 2]] as const) {
    expect(picks[b]!.x).toBeGreaterThan(picks[a]!.x + 10);
    expect(picks[b]!.y).toBeLessThan(picks[a]!.y - 5);
  }
});
