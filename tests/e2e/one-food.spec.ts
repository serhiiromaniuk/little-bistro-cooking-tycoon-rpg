// One food, one picture (Playtest2 §3): dishes are followed by their sprites from the source to
// the pass or the table. Every drawn frame is sampled and holds exactly one picture of each food.
import type { Page } from '@playwright/test';
import { advanceUntil, expect, resumeWithLooks, seedSave, targetPoint, test } from './fixtures';
import { lookOf } from '../../src/content/looks';
import { createGameState, type GameState } from '../../src/core/state';
import { dispatch } from '../../src/core/commands';
import { findDish } from '../../src/content/dishes';
import { ingredients } from '../../src/content/ingredients';
import { expiryOf } from '../../src/core/stock';
import { createPauseController } from '../../src/core/pause';
import { awaitEggs } from '../unit/waiting';

type Picture = { at: string; frame: string };
type Sample = { tick: number; food: Picture[] };

/** Two guests wait: eggs for table 1, tea for table 2. */
function waiting(): GameState {
  const state = awaitEggs(createGameState(1), 2);
  Object.assign(state.orders[1]!, { dishId: 'tea', priceMinor: findDish('tea')!.priceMinor });
  for (const guest of state.guests) guest.patience = 3600;
  Object.assign(state, { story: { learned: [], opened: [], hints: false } });
  return state;
}

function serving(state: GameState): GameState {
  return Object.assign(state, { phase: 'service', tick: 1000, phaseStartTick: 1000 });
}

/** Loads the game and records the pictures of food at every frame drawn from then on. */
async function load(page: Page, state: GameState) {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
  const note = page.locator('.fullscreen-note button');
  if (await note.isVisible()) await note.tap();
  await page.addStyleTag({ content: '.dev-panel { display: none; }' });
  await page.waitForFunction(() => window.__bistro?.food);
  await page.evaluate(() => {
    const samples: unknown[] = [];
    Object.assign(window, { samples });
    const look = () => {
      samples.push({ tick: window.__bistro!.session!().tick, food: window.__bistro!.food!() });
      requestAnimationFrame(look);
    };
    look();
  });
}

const tap = async (page: Page, id: string) => {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
};

/**
 * The pictures of this dish now. A tag over a guest, a place or a table names an order, and is no
 * picture of the food itself; a pan and the shelf have their food, so their tags must have none.
 */
const pictures = (food: Picture[], dishId: string) => food.filter(({ at, frame }) =>
  (frame === `food-${dishId}` || frame.startsWith(`food-${dishId}-`)) && !/^tag-(guest|station|table)-/.test(at));
const now = async (page: Page, dishId: string) =>
  pictures(await page.evaluate(() => window.__bistro!.food!()), dishId).map(({ at, frame }) => `${at} ${frame.replace(`food-${dishId}`, '')}`.trim()).join(' & ');

/**
 * Waits until the one picture of the dish is at such a place, then takes its screenshot. The clock is
 * hurried two ticks at a time, so that the samples are close and the picture is of that moment.
 */
async function seen(page: Page, dishId: string, place: string | RegExp, shot?: string) {
  const there = expect.poll(async () => {
    const value = await now(page, dishId);
    if (typeof place === 'string' ? value !== place : !place.test(value)) await page.evaluate(() => window.__bistro!.advanceFrames!(2));
    return value;
  }, { timeout: 30_000, intervals: [10] });
  if (typeof place === 'string') await there.toBe(place);
  else await there.toMatch(place);
  if (shot) await page.screenshot({ path: test.info().outputPath(`${shot}.png`) });
}

/**
 * Over all recorded frames: from its first picture the dish has exactly one, and it went through these
 * places in this order.
 */
async function followed(page: Page, dishId: string, path: string[]) {
  const samples = await page.evaluate(() => (window as unknown as { samples: Sample[] }).samples);
  const first = samples.findIndex(({ food }) => pictures(food, dishId).length);
  expect(first).toBeGreaterThanOrEqual(0);
  const moves: string[] = [];
  for (const { tick, food } of samples.slice(first)) {
    const found = pictures(food, dishId);
    expect(found, `${dishId} at tick ${tick}`).toHaveLength(1);
    const place = `${found[0]!.at} ${found[0]!.frame.replace(`food-${dishId}`, '')}`.trim();
    if (place !== moves.at(-1)) moves.push(place);
  }
  expect(moves).toEqual(path);
  expect(samples.length - first).toBeGreaterThan(path.length);
}

const passPlace = /^pass-\d/;

test('Lev takes eggs and tea through every step, and each is drawn once', async ({ page }) => {
  test.setTimeout(120_000);
  await load(page, serving(waiting()));
  const passive = async () => {
    await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  };

  await tap(page, 'fridge');
  await seen(page, 'fried-eggs', 'hero-1 -0', 'eggs-tray');
  // The shelf takes the raw tray and gives it back.
  await advanceUntil(page, () => page.evaluate(() => window.__bistro!.heroes!()[0]!.task)).toBeNull();
  await tap(page, 'shelf');
  await seen(page, 'fried-eggs', 'aside -0', 'eggs-shelf');
  await tap(page, 'shelf');
  await seen(page, 'fried-eggs', 'hero-1 -0');
  await tap(page, 'stove');
  await seen(page, 'fried-eggs', 'pan-stove -1', 'eggs-pan');
  await page.evaluate(() => window.__bistro!.advanceFrames!(125));
  await tap(page, 'stove');
  await seen(page, 'fried-eggs', 'hero-1 -1', 'eggs-iron');
  await tap(page, 'counter');
  await seen(page, 'fried-eggs', 'work-hero-1', 'eggs-counter');
  await passive();
  await seen(page, 'fried-eggs', 'hero-1', 'eggs-plated');
  await tap(page, 'pass');
  await seen(page, 'fried-eggs', 'pass-0', 'eggs-pass');

  await tap(page, 'tea-corner');
  await seen(page, 'tea', 'hero-1 -1', 'tea-kettle');
  await advanceUntil(page, () => page.evaluate(() => window.__bistro!.heroes!()[0]!.task)).toBeNull();
  await tap(page, 'stove');
  await seen(page, 'tea', 'pan-stove -1', 'tea-pan');
  await page.evaluate(() => window.__bistro!.advanceFrames!(85));
  await tap(page, 'stove');
  await seen(page, 'tea', 'hero-1 -1');
  await tap(page, 'counter');
  await seen(page, 'tea', 'work-hero-1', 'tea-counter');
  await passive();
  await seen(page, 'tea', 'hero-1', 'tea-cup');
  await tap(page, 'pass');
  await seen(page, 'tea', 'pass-1', 'tea-pass');

  await page.getByRole('button', { name: /^Міра,/ }).tap();
  for (const [dishId, table] of [['fried-eggs', 'table-1'], ['tea', 'table-2']] as const) {
    await tap(page, 'pass');
    await seen(page, dishId, 'hero-2', `${dishId}-mira`);
    await tap(page, table);
    await seen(page, dishId, `meal-${table}`, `${dishId}-table`);
  }

  await followed(page, 'fried-eggs', ['hero-1 -0', 'aside -0', 'hero-1 -0', 'pan-stove -1', 'hero-1 -1', 'work-hero-1', 'hero-1', 'pass-0', 'hero-2', 'meal-table-1']);
  // Tea moves up the pass when the eggs leave it.
  await followed(page, 'tea', ['hero-1 -1', 'pan-stove -1', 'hero-1 -1', 'work-hero-1', 'hero-1', 'pass-1', 'pass-0', 'hero-2', 'meal-table-2']);
});

test('Ostap takes eggs and tea to the pass, and each is drawn once', async ({ page }) => {
  test.setTimeout(120_000);
  const state = waiting();
  Object.assign(state, { skills: ['F01', 'F07', 'F09', 'F10'], wroteOff: true, phase: 'night' });
  expect(dispatch(state, createPauseController(), { type: 'HIRE_WORKER', workerId: 'cook-1' }).accepted).toBe(true);
  await load(page, serving(state));

  for (const [dishId, raw] of [['fried-eggs', '-0'], ['tea', '-1']] as const) {
    await seen(page, dishId, `cook-1 ${raw}`, `ostap-${dishId}-taken`);
    await seen(page, dishId, 'pan-stove -1', `ostap-${dishId}-pan`);
    await seen(page, dishId, 'cook-1 -1');
    await seen(page, dishId, 'work-cook-1', `ostap-${dishId}-counter`);
    await seen(page, dishId, passPlace, `ostap-${dishId}-pass`);
  }

  await followed(page, 'fried-eggs', ['cook-1 -0', 'pan-stove -1', 'cook-1 -1', 'work-cook-1', 'cook-1', 'pass-0']);
  await followed(page, 'tea', ['cook-1 -1', 'pan-stove -1', 'cook-1 -1', 'work-cook-1', 'cook-1', 'pass-1']);
});

function waitingForDish(dishId: string, day: number): GameState {
  const state = createGameState(1);
  state.day = day;
  awaitEggs(state);
  state.menu = ['tea', dishId];
  state.items.push('italian-book');
  const dish = findDish(dishId)!;
  Object.assign(state.orders[0]!, { dishId, priceMinor: dish.priceMinor });
  state.guests[0]!.patience = 3600;
  state.story = { learned: [], opened: [], hints: false };
  for (const ingredientId of dish.ingredients) state.batches.push({ id: `test-${ingredientId}`, ingredientId, count: 3, unitCostMinor: ingredients.find(item => item.id === ingredientId)!.unitCostMinor, expiresDay: expiryOf(ingredientId, day - 1) });
  return serving(state);
}

/** Where each step of work is done, and what its pad asks of the hand. */
const work: Record<string, [place: string, pad: RegExp]> = {
  chop: ['cutting-board', /щоб різати/], mix: ['counter', /щоб перемішувати/], assemble: ['counter', /щоб збирати/], plate: ['counter', /щоб викласти/],
};

for (const [dishId, day] of [['salad', 2], ['pasta', 3], ['soup', 4], ['hot-sandwich', 5], ['pizza', 5]] as const) {
  test(`Lev carries ${dishId} from products to the table`, async ({ page }) => {
    test.setTimeout(120_000);
    const { steps, heatingTicks, words } = findDish(dishId)!;
    /** The end of its frame's name after so many steps; none once it is plated. */
    const after = (done: number) => done < steps.length ? ` -${done - 1}` : '';
    await load(page, waitingForDish(dishId, day));
    await tap(page, 'fridge');
    await seen(page, dishId, 'hero-1 -0', `${dishId}-tray`);
    await advanceUntil(page, () => page.evaluate(() => window.__bistro!.heroes!()[0]!.task)).toBeNull();
    const path = ['hero-1 -0'];
    for (let i = 1; i < steps.length; i += 1) {
      const step = steps[i]!, frame = after(i + 1);
      if (step === 'heat') {
        await tap(page, 'stove');
        await seen(page, dishId, `pan-stove${frame}`, `${dishId}-pan`);
        await page.evaluate(ticks => window.__bistro!.advanceFrames!(ticks + 5), heatingTicks);
        await tap(page, 'stove');
        await seen(page, dishId, `hero-1${frame}`, `${dishId}-off`);
        path.push(`pan-stove${frame}`, `hero-1${frame}`);
        continue;
      }
      const [place, pad] = work[step]!;
      await tap(page, place);
      await seen(page, dishId, `work-hero-1${frame}`, `${dishId}-${step}`);
      await expect(page.getByText(step === 'plate' && words?.plate ? /щоб налити/ : pad)).toBeVisible();
      await page.getByRole('button', { name: 'Хай робить сам' }).tap();
      await seen(page, dishId, `hero-1${frame}`);
      path.push(`work-hero-1${frame}`, `hero-1${frame}`);
      // The shelf takes the half-made food and gives it back.
      if (i === 1) {
        await tap(page, 'shelf');
        await seen(page, dishId, `aside${frame}`, `${dishId}-shelf`);
        await tap(page, 'shelf');
        await seen(page, dishId, `hero-1${frame}`);
        path.push(`aside${frame}`, `hero-1${frame}`);
      }
    }
    await tap(page, 'pass');
    await seen(page, dishId, 'pass-0', `${dishId}-pass`);
    await page.getByRole('button', { name: /^Міра,/ }).tap();
    await tap(page, 'pass');
    await seen(page, dishId, 'hero-2');
    await tap(page, 'table-1');
    await seen(page, dishId, 'meal-table-1', `${dishId}-table`);
    await followed(page, dishId, [...path, 'pass-0', 'hero-2', 'meal-table-1']);
  });
}

for (const [dishId, day] of [['pasta', 3], ['soup', 4]] as const) {
  test(`${dishId} visibly burns in its pot`, async ({ page }) => {
    test.setTimeout(120_000);
    const dish = findDish(dishId)!;
    await load(page, waitingForDish(dishId, day));
    await tap(page, 'fridge');
    await seen(page, dishId, 'hero-1 -0');
    await advanceUntil(page, () => page.evaluate(() => window.__bistro!.heroes!()[0]!.task)).toBeNull();
    await tap(page, 'cutting-board');
    await seen(page, dishId, 'work-hero-1 -1');
    await page.getByRole('button', { name: 'Хай робить сам' }).tap();
    await seen(page, dishId, 'hero-1 -1');
    await tap(page, 'stove');
    await seen(page, dishId, 'pan-stove -2');
    await page.evaluate(ticks => window.__bistro!.advanceFrames!(ticks), dish.heatingTicks + dish.readyTicks + dish.overcookingTicks + 5);
    await seen(page, dishId, 'pan-stove -burnt', `${dishId}-burnt`);
    await followed(page, dishId, ['hero-1 -0', 'work-hero-1 -1', 'hero-1 -1', 'pan-stove -2', 'pan-stove -burnt']);
  });
}
