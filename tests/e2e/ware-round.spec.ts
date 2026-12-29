// Ware is followed by its sprites alone (T55, T60): from a guest's hand or a table over the rack, the tub in
// somebody's hands, the sink and the drainer, and through the hands again to the stacks, on the small phone and
// in grey. Each piece is in one place only.
import type { Page } from '@playwright/test';
import { cameraSettled, expect, seedSave, targetPoint, test } from './fixtures';
import { createGameState, type GameState } from '../../src/core/state';
import { awaitEggs, plated, takeWares } from '../unit/waiting';

test.use({ viewport: { width: 667, height: 320 }, deviceScaleFactor: 2 });

/** The ware pictures in the room, each by its place. */
const shown = (page: Page) => page.evaluate(() => window.__bistro!.ware?.().shown ?? {});
const at = async (page: Page, place: string) => (await shown(page))[place] ?? null;
/** Every place with something on it but the two clean stacks. */
const elsewhere = async (page: Page) => Object.keys(await shown(page)).filter(place => !place.startsWith('clean-')).sort();
const clip = (page: Page, id: string) => page.evaluate(id => window.__bistro!.spriteClip!(id), id);
/** Runs the game a tick at a time until this is on that place, and tells what else was in the room then. */
async function follow(page: Page, place: string, frame: string) {
  let room: Record<string, string> = {};
  await expect.poll(async () => {
    room = await shown(page);
    if (room[place] !== frame) await page.evaluate(() => window.__bistro!.advanceFrames!(1));
    return room[place] ?? null;
  }, { timeout: 30_000, intervals: [10] }).toBe(frame);
  return { room, elsewhere: Object.keys(room).filter(key => !key.startsWith('clean-')).sort() };
}
async function tap(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}
async function shot(page: Page, name: string) {
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}
async function start(page: Page, state: GameState) {
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, story: { learned: [], opened: [], hints: false } });
  takeWares(state);
  // Somebody is still due much later, so the shift does not close over the round.
  state.arrivals = [{ id: 'g1-8', tick: state.tick + 2000, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2700 }];
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
}

test('the first grandma’s cup and a plate left on a table go all the way back to the stacks', async ({ page }) => {
  test.setTimeout(120_000);
  const state = awaitEggs(createGameState(1), 2);
  const [grandma, student] = state.guests;
  Object.assign(grandma!, { type: 'grandma', phase: 'eating', ware: 'cup', quality: 100 });
  Object.assign(student!, { phase: 'eating', ware: 'plate', quality: 100, returnsDishes: false });
  Object.assign(state.orders[0]!, { dishId: 'tea', priceMinor: 3000 });
  await start(page, state);
  await expect.poll(() => at(page, 'clean-plate')).toBe('clean-plates-5');
  expect(await at(page, 'clean-cup')).toBe('clean-cups-1');

  // In her hand, then on the rack, where it waits: nobody has taken it yet.
  await follow(page, 'return-g1-1', 'dirty-cup');
  await shot(page, 'in-her-hand');
  await follow(page, 'rack-cup-0', 'dirty-cups-1');
  expect((await follow(page, 'dirty-table-2', 'dirty-plate')).elsewhere).toEqual(['dirty-table-2', 'rack-cup-0']);

  // Mira carries the plate off the table to the rack.
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  await tap(page, 'table-2');
  expect((await follow(page, 'load-hero-2', 'tub-1-0')).elsewhere).toEqual(['load-hero-2', 'rack-cup-0']);
  // Both her hands are under the tub.
  await expect.poll(() => clip(page, 'hero-2')).toContain('mira-haul-');
  await shot(page, 'mira-carries');
  expect((await follow(page, 'rack-plate-0', 'dirty-plates-1')).elsewhere).toEqual(['rack-cup-0', 'rack-plate-0']);
  await shot(page, 'on-the-rack');

  // Lev takes both, and only now the cup is in his hands.
  await page.getByRole('button', { name: /^Лев,/ }).tap();
  await tap(page, 'rack');
  expect((await follow(page, 'load-hero-1', 'tub-1-1')).elsewhere).toEqual(['load-hero-1']);
  // Both hands are under the tub, not the one that holds a dish.
  await expect.poll(() => clip(page, 'hero-1')).toContain('lev-haul-');
  await shot(page, 'lev-carries');

  // He puts them down at the sink and washes the plate first: it is in the basin and no longer in the stack.
  expect((await follow(page, 'work-hero-1', 'work-wash-plate')).elsewhere).toEqual(['dirty-cup', 'work-hero-1']);
  await shot(page, 'washing');
  // Stopped in the middle, he leaves it with the other one, and takes it up again when sent back.
  await page.getByRole('button', { name: 'Скасувати' }).tap();
  await expect.poll(() => elsewhere(page)).toEqual(['dirty-cup', 'dirty-plate']);
  await tap(page, 'sink');
  expect((await follow(page, 'work-hero-1', 'work-wash-plate')).elsewhere).toEqual(['dirty-cup', 'work-hero-1']);
  // Then the cup, each onto the drainer.
  const { elsewhere: between } = await follow(page, 'work-hero-1', 'work-wash-cup');
  expect(between).toEqual(['drainer-plate-0', 'work-hero-1']);
  await shot(page, 'on-the-drainer');

  // From the drainer through his hands to the counter, one after the other.
  const first = await follow(page, 'stack-hero-1', 'clean-plates-1');
  expect([first.elsewhere, first.room['clean-plate']]).toEqual([['drainer-cup-0', 'stack-hero-1'], 'clean-plates-5']);
  await shot(page, 'stacking');
  const second = await follow(page, 'stack-hero-1', 'clean-cups-1');
  expect([second.elsewhere, second.room['clean-plate'], second.room['clean-cup']]).toEqual([['stack-hero-1'], 'clean-plates-6', 'clean-cups-1']);
  const stacked = await follow(page, 'clean-cup', 'clean-cups-2');
  expect([stacked.room['clean-plate'], stacked.elsewhere]).toEqual(['clean-plates-6', []]);
  await shot(page, 'stacked');
});

test('the whole supply shows between a full pass, the rack and the drainer, with Mira at the rack', async ({ page }) => {
  const state = awaitEggs(createGameState(1));
  state.pass = [plated(100, 'fried-eggs'), plated(100, 'fried-eggs'), plated(100, 'toast')];
  state.rack = { plate: 1, cup: 1 };
  state.drainer = { plate: 1, cup: 1 };
  // Mira stands on her side of the rack, as close to it as anybody gets, with a plate still to put down.
  Object.assign(state.characters[1]!, { cell: { x: 6, y: 4 }, load: ['plate'] });
  await start(page, state);
  await expect.poll(() => elsewhere(page)).toEqual(['drainer-cup-0', 'drainer-plate-0', 'load-hero-2', 'rack-cup-0', 'rack-plate-0']);
  await expect.poll(() => clip(page, 'hero-2')).toBe('mira-haul-front-01');
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  await shot(page, 'mira-at-the-rack');
  await page.getByRole('button', { name: /^Лев,/ }).tap();
  await shot(page, 'kitchen');
});

test('the chosen eggs stay visible when Mira stands at the full pass', async ({ page }) => {
  const state = awaitEggs(createGameState(1), 2);
  state.pass = [plated(100, 'fried-eggs'), plated(100, 'tea'), plated(100, 'toast')];
  state.characters[0]!.cell = { x: 4, y: 3 };
  state.characters[1]!.cell = { x: 6, y: 3 };
  await start(page, state);
  await expect.poll(() => page.evaluate(() => window.__bistro!.passLayers?.() ?? null)).not.toBeNull();
  const layers = await page.evaluate(() => window.__bistro!.passLayers!());
  expect(layers!.dish).toBeGreaterThan(layers!.mira);
  expect(layers!.pick).toBeGreaterThan(layers!.dish);
  await shot(page, 'selected-eggs');
});
