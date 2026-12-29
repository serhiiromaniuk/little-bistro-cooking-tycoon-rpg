// One food, one picture (Playtest2 §3): dishes are followed by their sprites from the source to
// the pass or the table. Every drawn frame is sampled and holds exactly one picture of each food.
import type { Page } from '@playwright/test';
import { advanceUntil, apart, cameraSettled, expect, resumeAfterGap, resumeWithLooks, seedSave, targetPoint, test } from './fixtures';
import { lookOf } from '../../src/content/looks';
import { createGameState, type GameState } from '../../src/core/state';
import { dispatch } from '../../src/core/commands';
import { findDish, labDishes } from '../../src/content/dishes';
import { ingredients } from '../../src/content/ingredients';
import { pickupStops } from '../../src/core/recipes';
import { expiryOf } from '../../src/core/stock';
import { createPauseController } from '../../src/core/pause';
import { awaitEggs, plated, raw, takeWares } from '../unit/waiting';

type Picture = { at: string; frame: string };
type Box = { left: number; top: number; right: number; bottom: number };
/** One drawn frame: the food, the vessel poured from, the kettles at home, the frame of the cook and, at work, how he and the dish lie. */
type Sample = {
  tick: number; food: Picture[]; clip: string | null; at: string | null; pours: Record<string, string>; kettles: number;
  dish: Box | null; face: Box | null; ware: Box[]; laid: Box | null;
};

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

/** Loads the game and records the pictures of food, and this cook, at every frame drawn from then on. */
async function load(page: Page, state: GameState, cook = 'hero-1') {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
  const note = page.locator('.fullscreen-note button');
  if (await note.isVisible()) await note.tap();
  await page.addStyleTag({ content: '.dev-panel { display: none; }' });
  await page.waitForFunction(() => window.__bistro?.food);
  await page.evaluate(cook => {
    const samples: unknown[] = [];
    Object.assign(window, { samples });
    const look = () => {
      const game = window.__bistro!, state = game.state!(), { shown } = game.ware!();
      const { task } = [...state.characters, ...state.staff].find(({ id }) => id === cook)!;
      // Only at the counter, or measuring slows every frame.
      const counter = game.decorProp!(`work-${cook}`) && task?.targetId === 'counter' ? game.roomSignals!().clear : null;
      samples.push({
        tick: game.session!().tick, food: game.food!(), clip: game.spriteClip!(cook), at: task?.stage === 'working' ? task.targetId : null,
        pours: Object.fromEntries(Object.entries(shown).filter(([key]) => key.startsWith('pour-'))),
        kettles: ['kettle-0', 'kettle-1'].filter(id => game.decorProp!(id)).length,
        dish: counter?.[`held-work-${cook}`] ?? null, face: counter?.[`face-${cook}`] ?? null,
        laid: counter ? game.decorProp!(`work-${cook}`)!.box : null,
        ware: counter ? ['clean-plate', 'clean-cup'].flatMap(id => game.decorProp!(id)?.box ?? []) : [],
      });
      requestAnimationFrame(look);
    };
    look();
  }, cook);
}

const tap = async (page: Page, id: string) => {
  await resumeAfterGap(page);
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
    await resumeAfterGap(page);
    const value = await now(page, dishId);
    if (typeof place === 'string' ? value !== place : !place.test(value)) await page.evaluate(() => window.__bistro!.advanceFrames!(2));
    return value;
  }, { timeout: 30_000, intervals: [10] });
  if (typeof place === 'string') await there.toBe(place);
  else await there.toMatch(place);
  if (shot) await colourAndGrey(page, shot);
}

/** The screen as it is, and again with no colour to tell things apart by. */
async function colourAndGrey(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  const grey = await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
  await page.screenshot({ path: test.info().outputPath(`${name}-grey.png`) });
  await grey.evaluate(style => style.parentNode!.removeChild(style));
}

/** Waits for Lev to finish taking, two ticks at a time, so that no stop on the way falls between two samples. */
async function taken(page: Page) {
  await expect.poll(async () => {
    await resumeAfterGap(page);
    const task = await page.evaluate(() => window.__bistro!.heroes!()[0]!.task);
    if (task) await page.evaluate(() => window.__bistro!.advanceFrames!(2));
    return task;
  }, { timeout: 30_000, intervals: [10] }).toBeNull();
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

/** The products are gathered at these places in turn, the load in one hand all the while. */
async function gathered(page: Page, person: string, cook: string, dishId: string, sources: string[]) {
  const samples = await page.evaluate(() => (window as unknown as { samples: Sample[] }).samples);
  const gathering = samples.filter(({ clip }) => clip?.startsWith(`${person}-gather-`));
  const at = gathering.filter(({ food }) => pictures(food, dishId).some(({ at }) => at === cook)).flatMap(({ at }) => at ?? []);
  expect(at.filter((id, i) => id !== at[i - 1]), dishId).toEqual(sources);
}

/**
 * Whatever is made at the counter is clear of the cook's head and of the clean stacks, and he pours from
 * the one vessel there is, or from none.
 */
async function atCounter(page: Page, person: string, cook: string, dishId: string, vessel: string | null) {
  const samples = await page.evaluate(() => (window as unknown as { samples: Sample[] }).samples);
  const made = samples.filter(({ dish, food }) => dish && pictures(food, dishId).some(({ at }) => at === `work-${cook}`));
  expect(made.length).toBeGreaterThan(0);
  const share = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
    / ((a.right - a.left) * (a.bottom - a.top));
  for (const { tick, dish, face, ware, laid } of made) {
    expect(apart(dish!, face!), `${dishId} and his face at tick ${tick}`).toBe(true);
    // The boxes of round things may meet at a corner where the pictures do not.
    for (const stack of ware) expect(share(laid!, stack), `${dishId} and the stacks at tick ${tick}`).toBeLessThan(0.05);
  }
  const poured = samples.filter(({ pours }) => Object.keys(pours).length);
  if (!vessel) return;
  expect(poured.length).toBeGreaterThan(0);
  for (const { tick, clip, pours, food, kettles } of poured) {
    expect(pours, `tick ${tick}`).toEqual({ [`pour-${cook}`]: vessel });
    expect(clip).toMatch(new RegExp(`^${person}-pour-`));
    expect(pictures(food, dishId).map(({ at }) => at)).toEqual([`work-${cook}`]);
    // The kettle in his hand has left the tea corner.
    expect(kettles).toBe(vessel === 'pour-tea' ? 0 : 1);
  }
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
  await seen(page, 'fried-eggs', 'pan-stove -heating', 'eggs-raw');
  await seen(page, 'fried-eggs', 'pan-stove -1', 'eggs-ready');
  await tap(page, 'stove');
  await seen(page, 'fried-eggs', 'hero-1 -1', 'eggs-iron');
  await tap(page, 'counter');
  await seen(page, 'fried-eggs', 'work-hero-1', 'eggs-counter');
  await passive();
  await seen(page, 'fried-eggs', 'hero-1', 'eggs-plated');
  await tap(page, 'pass');
  await seen(page, 'fried-eggs', 'pass-0', 'eggs-pass');

  await tap(page, 'tea-corner');
  await seen(page, 'tea', 'hero-1 -0', 'tea-kettle');
  await advanceUntil(page, () => page.evaluate(() => window.__bistro!.heroes!()[0]!.task)).toBeNull();
  await tap(page, 'stove');
  await seen(page, 'tea', 'pan-stove -0', 'tea-still');
  await seen(page, 'tea', 'pan-stove -1', 'tea-steaming');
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

  await followed(page, 'fried-eggs', ['hero-1 -0', 'aside -0', 'hero-1 -0', 'pan-stove -heating', 'pan-stove -1', 'hero-1 -1', 'work-hero-1', 'hero-1', 'pass-0', 'hero-2', 'meal-table-1']);
  await gathered(page, 'lev', 'hero-1', 'fried-eggs', ['fridge']);
  await gathered(page, 'lev', 'hero-1', 'tea', ['tea-corner']);
  await atCounter(page, 'lev', 'hero-1', 'fried-eggs', null);
  await atCounter(page, 'lev', 'hero-1', 'tea', 'pour-tea');
  // Tea moves up the pass when the eggs leave it.
  await followed(page, 'tea', ['hero-1 -0', 'pan-stove -0', 'pan-stove -1', 'hero-1 -1', 'work-hero-1', 'hero-1', 'pass-1', 'pass-0', 'hero-2', 'meal-table-2']);
});

test('Ostap takes eggs and tea to the pass, and each is drawn once', async ({ page }) => {
  test.setTimeout(120_000);
  const state = waiting();
  Object.assign(state, { skills: ['F01', 'F07', 'F09', 'F10'], wroteOff: true, phase: 'night' });
  expect(dispatch(state, createPauseController(), { type: 'HIRE_WORKER', workerId: 'cook-1' }).accepted).toBe(true);
  await load(page, serving(state), 'cook-1');

  for (const [dishId, heating] of [['fried-eggs', '-heating'], ['tea', '-0']] as const) {
    await seen(page, dishId, 'cook-1 -0', `ostap-${dishId}-taken`);
    await seen(page, dishId, `pan-stove ${heating}`, `ostap-${dishId}-pan`);
    await seen(page, dishId, 'cook-1 -1');
    await seen(page, dishId, 'work-cook-1', `ostap-${dishId}-counter`);
    await seen(page, dishId, passPlace, `ostap-${dishId}-pass`);
  }

  // He stands by and lifts it on the tick it is ready.
  await followed(page, 'fried-eggs', ['cook-1 -0', 'pan-stove -heating', 'cook-1 -1', 'work-cook-1', 'cook-1', 'pass-0']);
  await followed(page, 'tea', ['cook-1 -0', 'pan-stove -0', 'cook-1 -1', 'work-cook-1', 'cook-1', 'pass-1']);
  await gathered(page, 'cook', 'cook-1', 'fried-eggs', ['fridge']);
  await gathered(page, 'cook', 'cook-1', 'tea', ['tea-corner']);
  await atCounter(page, 'cook', 'cook-1', 'fried-eggs', null);
  await atCounter(page, 'cook', 'cook-1', 'tea', 'pour-tea');
});

/** Both recipe books bought, and every good family variation written down. */
function withBooks(state: GameState) {
  state.items.push('breakfast-book', 'italian-book');
  // The family book is opened by the joint skill, which comes after a dish is learned well.
  state.mastery = { toast: 8 };
  state.skills = ['F05', 'F06', 'D01', 'D02', 'J01'];
  state.lab.book = labDishes.map(({ id }, i) => ({ variantId: id, name: `Домашня ${'абвг'[i]}` }));
  for (const { id, priceMinor } of labDishes) state.prices[id] = priceMinor;
  // Naming a dish brings a comic, which is read here.
  state.story = { learned: ['first-dish'], opened: [], hints: false };
}

function waitingForDish(dishId: string, day: number): GameState {
  const state = createGameState(1);
  state.day = day;
  awaitEggs(state);
  state.menu = ['tea', dishId];
  withBooks(state);
  const dish = findDish(dishId)!;
  Object.assign(state.orders[0]!, { dishId, priceMinor: dish.priceMinor });
  state.guests[0]!.patience = 3600;
  for (const ingredientId of dish.ingredients) state.batches.push({ id: `test-${ingredientId}`, ingredientId, count: 3, unitCostMinor: ingredients.find(item => item.id === ingredientId)!.unitCostMinor, expiresDay: expiryOf(ingredientId, day - 1) });
  return serving(state);
}

/** Where each step of work is done, and what its pad asks of the hand. */
const work: Record<string, [place: string, pad: RegExp]> = {
  chop: ['cutting-board', /щоб різати/], mix: ['counter', /щоб перемішувати/], assemble: ['counter', /щоб збирати/], plate: ['counter', /щоб викласти/],
};

// Fried eggs and tea have their journey above, so this is every other dish, the family's own among them.
for (const [dishId, day] of [['toast', 1], ['salad', 2], ['pasta', 3], ['soup', 4], ['hot-sandwich', 5], ['pizza', 5],
  ['pancakes', 5], ['caprese', 5], ['bruschetta', 5], ['mushroom-pasta', 5], ...labDishes.map(({ id }) => [id, 5] as const)] as const) {
  test(`Lev carries ${dishId} from products to the table`, async ({ page }) => {
    test.setTimeout(120_000);
    const { steps, words } = findDish(dishId)!;
    /** The end of its frame's name after so many steps; none once it is plated. */
    const after = (done: number) => done < steps.length ? ` -${done - 1}` : '';
    await load(page, waitingForDish(dishId, day));
    await tap(page, 'fridge');
    await seen(page, dishId, 'hero-1 -0', `${dishId}-tray`);
    await taken(page);
    const path = ['hero-1 -0'];
    for (let i = 1; i < steps.length; i += 1) {
      const step = steps[i]!, frame = after(i + 1);
      if (step === 'heat') {
        await tap(page, 'stove');
        await seen(page, dishId, 'pan-stove -heating', `${dishId}-raw`);
        path.push('pan-stove -heating');
        await seen(page, dishId, `pan-stove${frame}`, `${dishId}-pan`);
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
    await gathered(page, 'lev', 'hero-1', dishId, pickupStops(dishId, findDish(dishId)!.ingredients));
    await atCounter(page, 'lev', 'hero-1', dishId, words?.plate ? `pour-${dishId}` : null);
  });
}

/** Screenshots at both sizes, in colour and in grey. */
async function shoot(page: Page, name: string) {
  for (const [width, height] of [[667, 320], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    // Resizing clears the canvas until the next draw.
    const before = await page.evaluate(() => window.__bistro!.loopCounts!().draws);
    await page.waitForFunction(before => window.__bistro!.loopCounts!().draws >= before + 2, before);
    await cameraSettled(page);
    await colourAndGrey(page, `${name}-${width}`);
  }
}

// Every dish that goes on a burner, in pairs whose time at full doneness overlaps.
for (const [left, right] of [['fried-eggs', 'toast'], ['tea', 'tea'], ['pasta', 'mushroom-pasta'], ['soup', 'soup-water-milk'],
  ['pancakes', 'pancakes-milk-cream'], ['hot-sandwich', 'toast-cheese-mozzarella'], ['bruschetta', 'pizza']] as const) {
  test(`${left} and ${right} show their stages on two burners`, async ({ page }) => {
    test.setTimeout(120_000);
    const state = serving(waiting());
    withBooks(state);
    state.items.push('second-burner');
    const heat = (dishId: string) => findDish(dishId)!.steps.indexOf('heat');
    // All steps between taking and heating are work of the hands.
    const pan = (dishId: string) => ({ food: { ...raw(dishId), stepsDone: heat(dishId), worked: 180 * (heat(dishId) - 1) }, startTick: state.tick });
    state.stations = { stove: pan(left), stove2: pan(right) };
    await load(page, state);
    const pans = () => page.evaluate(() => ['pan-stove', 'pan-stove2'].map(id => window.__bistro!.decorProp!(id)!.frame));
    const tea = left === 'tea';
    const each = (frame: (dishId: string) => string) => [left, right].map(frame);
    expect(await pans()).toEqual(each(id => tea ? 'food-tea-0' : `food-${id}-heating`));
    await shoot(page, `${left}-raw`);
    await advanceUntil(page, pans).toEqual(each(id => `food-${id}-${heat(id)}`));
    await shoot(page, `${left}-ready`);
    if (!tea) {
      await advanceUntil(page, pans).toEqual(each(id => `food-${id}-burnt`));
      await shoot(page, `${left}-burnt`);
    }
    if (left !== 'fried-eggs') return;
    // Neither kettle is in use: both stand clear of each other and of all the clean ware.
    const ware = await page.evaluate(ids => ids.map(id => window.__bistro!.decorProp!(id)!), ['kettle-0', 'kettle-1', 'clean-plate', 'clean-cup']);
    expect(ware.map(({ frame }) => frame)).toEqual(['kettle', 'kettle', 'clean-plates-6', 'clean-cups-2']);
    const [far, near, plates, cups] = ware.map(({ box }) => box);
    for (const [a, b] of [[far, near], [far, plates], [far, cups], [near, plates], [near, cups]] as const) {
      expect(apart(a!, b!), JSON.stringify([a, b])).toBe(true);
    }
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
    await seen(page, dishId, 'pan-stove -heating');
    await page.evaluate(ticks => window.__bistro!.advanceFrames!(ticks), dish.heatingTicks + dish.readyTicks + dish.overcookingTicks + 5);
    await seen(page, dishId, 'pan-stove -burnt', `${dishId}-burnt`);
    await followed(page, dishId, ['hero-1 -0', 'work-hero-1 -1', 'hero-1 -1', 'pan-stove -heating', 'pan-stove -burnt']);
  });
}

// The places that hold food while nobody is at work on it, all filled at once: the shelf, the three
// places of the pass, the six containers and the tables.
test('the shelf, the full pass, the containers and the tables each show their food', async ({ page }) => {
  test.setTimeout(120_000);
  const state = serving(awaitEggs(createGameState(1), 2));
  withBooks(state);
  state.items.push('containers');
  const meals = ['pancakes-milk-cream', 'soup-water-milk'];
  meals.forEach((dishId, i) => {
    Object.assign(state.orders[i]!, { dishId, priceMinor: findDish(dishId)!.priceMinor });
    Object.assign(state.guests[i]!, { phase: 'eating', sinceTick: state.tick, quality: 80, ware: 'plate' });
  });
  const passed = ['caprese', 'salad-cucumber-basil', 'toast-cheese-mozzarella'];
  // A cold dish has never been on the stove.
  state.pass = passed.map(dishId => ({ ...plated(100, dishId), ...!findDish(dishId)!.steps.includes('heat') && { doneness: null } }));
  state.aside = { ...raw('bruschetta'), stepsDone: 3, worked: 360 };
  const kept = ['salad', 'pasta', 'soup', 'hot-sandwich', 'bruschetta', 'mushroom-pasta'];
  state.preps = kept.map(dishId => ({ id: `prep-${dishId}`, dishId, costsMinor: [1000], boosted: 0, worked: 180, lastDay: state.day + 1 }));
  takeWares(state);
  await load(page, state);
  const shown = () => page.evaluate(() => window.__bistro!.food!().filter(({ at }) => !at.startsWith('tag-')).map(({ at, frame }) => `${at} ${frame.replace('food-', '')}`).sort());
  await expect.poll(shown).toEqual([
    'aside bruschetta-2',
    ...kept.map(id => `list ${id}`),
    ...meals.map((id, i) => `meal-table-${i + 1} ${id}`),
    ...passed.map((id, i) => `pass-${i} ${id}`),
  ].sort());
  await shoot(page, 'places');
});
