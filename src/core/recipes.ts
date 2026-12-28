// Recipes (TR §3.3 «T14 recipes»): where a food stands on its way, the counter's work, what a guest
// picks and how good the served dish is.
import { allDishes, findDish, type Dish, type Step } from '../content/dishes.ts';
import { burnerOf, heatOf } from './heat.ts';
import { STOVE_SLOTS } from '../content/layout.ts';
import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import { uncoveredOrders } from './orders.ts';
import { consumeIngredients, CONTAINERS_ID, PREP_PLACES, prepDays, preparedPortions, type Batch } from './stock.ts';
import { lossOf, SUBSTITUTES_SKILL, swapsOf, takeRecipe, unitsOf, type SubstitutedRecipe, type Units } from './substitutes.ts';
import type { IngredientId } from '../content/ingredients.ts';
import { drawInt } from './rng.ts';
import { isSpent } from './shift.ts';
import { wareOf } from './wares.ts';
import type { CharacterState, Food, GameState, HeroId, TaskState } from './state.ts';

/** The counter's operation: it assembles a dish and plates it. */
export const ASSEMBLE_ID = 'assemble';
export const MIX_ID = 'mix';
/** The board cuts ingredients already in hand. */
export const CHOP_ID = 'chop';
export const TAKE_ID = 'take';

/** The dry shelf and the fridge share a tap. A substitute may change the route. */
const dry = new Set<IngredientId>(['bread', 'pasta', 'flour', 'potato', 'oil', 'water']);
export function pickupStops(dishId: string, ingredients: readonly IngredientId[]): string[] {
  if (dishId === 'tea') return ['tea-corner'];
  const stops: string[] = [];
  if (ingredients.some(id => dry.has(id))) stops.push('dry-shelf');
  if (ingredients.some(id => !dry.has(id))) stops.push('fridge');
  return stops;
}

/** Once paid for, the route follows the food, even if the stock or orders change. */
export function paidStops(food: Food): string[] {
  return prepStops(food.dishId, food.prep?.swapped ?? [food.swapped ?? []]);
}

export function prepStops(dishId: string, portions: IngredientId[][]): string[] {
  const ingredients = findDish(dishId)!.ingredients;
  return pickupStops(dishId, portions.flatMap(list => {
    const swaps = swapsOf(list);
    return ingredients.map(id => swaps.find(s => s.ingredient === id)?.replacement ?? id);
  }));
}

/** TUNE: a tag the guest likes makes a dish this many times as likely. */
const LIKED_WEIGHT = 3;
/** TUNE: ticks a plated dish stays fresh, then loses 2 points per `STALE_TICKS`, down to the floor. */
const FRESH_TICKS = 150;
const STALE_TICKS = 10;
const FRESHNESS_FLOOR = 40;

export type RecipeEvent =
  | { type: 'DISH_CHOPPED' | 'DISH_MIXED' | 'DISH_ASSEMBLED' | 'DISH_PLATED'; characterId: HeroId; dishId: string }
  /** Portions cut into the containers. */
  | { type: 'DISH_PREPPED'; characterId: HeroId; dishId: string; portions: number };

/** No clean cup or plate is free for the dish (rule 4). */
export type NoWare = 'no-cup' | 'no-plate';
export const noWare = (dishId: string): NoWare => wareOf(dishId) === 'cup' ? 'no-cup' : 'no-plate';

/** `spent`: Lev's budget is used up, and only what is begun can go on. */
export type StartRejection = 'nothing-to-cook' | 'no-stock' | NoWare | 'spent' | 'kettle-busy';

export type AssembleRejection = 'take-first' | NoWare | 'needs-heat' | 'hands-full';

export type PrepRejection = 'unknown-dish' | 'bad-count' | 'no-containers' | 'containers-full' | 'hands-full' | NoWare | 'no-stock' | 'spent';

/** The step this food needs next, or null once it is plated. */
export function nextStep({ dishId, stepsDone }: Food): Step | null {
  return findDish(dishId)!.steps[stepsDone] ?? null;
}

export function isPlated(food: Food): boolean {
  return nextStep(food) === null;
}

export function newFood(dishId: string, costMinor: number, swapped?: readonly IngredientId[]): Food {
  return { dishId, stepsDone: 1, boosted: 0, worked: 0, doneness: null, platedTick: null, costMinor, ...(swapped?.length && { swapped: [...swapped] }) };
}

/** Whether Lev may replace what is missing (F06). */
const canSubstitute = ({ skills }: Pick<GameState, 'skills'>) => skills.includes(SUBSTITUTES_SKILL);
const swappedBy = ({ swaps }: SubstitutedRecipe) => swaps.map(swap => swap.ingredient);

/** One portion out of the free units, substitutes and all; null, with nothing taken, when it cannot be made. */
export const takePortion = (state: GameState, free: Units, dishId: string): SubstitutedRecipe | null =>
  takeRecipe(free, findDish(dishId)!.ingredients, canSubstitute(state));

/**
 * Holds back the units of an order's portion, or what there is of them when the rest is missing, and
 * names what the order asks for.
 */
export function holdFor(state: GameState, free: Units, dishId: string): readonly IngredientId[] {
  const recipe = takePortion(state, free, dishId);
  if (recipe) return recipe.ingredients;
  const { ingredients } = findDish(dishId)!;
  for (const id of ingredients) if (free.get(id)) free.set(id, free.get(id)! - 1);
  return ingredients;
}

/** Take a portion from stock at first touch. */
export function startFood(state: GameState, dishId: string): Food {
  return takeFood(state, dishId, takePortion(state, unitsOf(state.batches), dishId)!);
}

/** Charge exactly the units chosen from the free stock, including any substitutes. */
export function takeFood(state: GameState, dishId: string, recipe: SubstitutedRecipe): Food {
  return newFood(dishId, consumeIngredients(state.batches, recipe.ingredients)!, swappedBy(recipe));
}

/** The oldest prepared portion of a dish leaves the containers: the board is done with it. */
export function takePrep(state: GameState, dishId: string): Food {
  const index = state.preps.findIndex(prep => prep.dishId === dishId);
  const prep = state.preps[index]!;
  const { costsMinor, boosted, worked } = prep;
  const swapped = prep.swapped?.shift();
  if (prep.swapped && !prep.swapped.some(list => list.length)) delete prep.swapped;
  const food: Food = { ...newFood(dishId, costsMinor.shift()!, swapped), stepsDone: 2, boosted, worked, fromPrep: true };
  if (!costsMinor.length) state.preps.splice(index, 1);
  return food;
}

/**
 * Whether a clean ware is left for this dish once all food already on its way to one has its own.
 * Nothing is begun without it, or food would be left in hands that cannot go for ware. Burnt food
 * will never be plated, so it holds none. `held` more are spoken for by somebody on the way.
 */
export function wareSpare(state: GameState, dishId: string, held = 0): boolean {
  const kind = wareOf(dishId);
  const coming = [
    ...[...state.characters, ...state.staff].flatMap(({ carrying }) => carrying && !carrying.prep && !isPlated(carrying) ? [carrying.dishId] : []),
    ...STOVE_SLOTS.flatMap(slot => {
      const pan = state.stations[slot];
      return pan && heatOf(pan, state.tick, state.skills, burnerOf(state, slot)).stage !== 'burnt' ? [pan.food.dishId] : [];
    }),
    ...(state.aside && !state.aside.prep ? [state.aside.dishId] : []),
  ];
  return state.wares[kind].clean > coming.filter(id => wareOf(id) === kind).length + held;
}

/** Space reserved by trays on the way to the containers. */
export function prepRoom(state: GameState): number {
  const trays = [state.aside, ...state.characters.map(h => h.carrying), ...state.staff.map(w => w.carrying)];
  return PREP_PLACES - preparedPortions(state.preps) - trays.reduce((n, food) => n + (food?.prep?.costsMinor.length ?? 0), 0);
}

/**
 * Why Lev cannot cut this many portions ahead now, or null. Without the containers it is one, into
 * his hands. It never takes what an order for another dish is waiting on. Judged without his own task.
 */
export function prepRejection(state: GameState, hero: CharacterState, dishId: string, portions: number): PrepRejection | null {
  const dish = findDish(dishId);
  if (!dish || dish.steps[1] !== 'chop' || !state.menu.includes(dishId)) return 'unknown-dish';
  if (!Number.isInteger(portions) || portions < 1) return 'bad-count';
  if (!state.items.includes(CONTAINERS_ID)) {
    if (portions > 1) return 'no-containers';
    // Without the containers the portion stays in his hands, so it needs its ware at once.
    if (!hero.carrying && !wareSpare(state, dishId)) return noWare(dishId);
  } else if (portions > prepRoom(state)) return 'containers-full';
  if (hero.carrying || hero.load) return 'hands-full';
  if (isSpent(state)) return 'spent';
  // The new portions cover that many orders of their own dish.
  let covered = 0;
  const others = uncoveredOrders(state).filter(order => order.dishId !== dishId || ++covered > portions);
  const free = unitsOf(state.batches);
  for (const order of others) holdFor(state, free, order.dishId);
  for (let i = 0; i < portions; i += 1) if (!takePortion(state, free, dishId)) return 'no-stock';
  return null;
}

/** The dishes on the menu that go to the board after pickup. */
export function prepDishes({ menu }: Pick<GameState, 'menu'>): string[] {
  return menu.filter(id => findDish(id)?.steps[1] === 'chop');
}

export interface CutPortions {
  costsMinor: number[];
  /** By portion, what a substitute stood in for. */
  swapped: IngredientId[][];
  lastDay: number;
}

/**
 * Takes the portions' units out of these batches, choosing from `free`, which leaves out what others
 * hold: what each cost and swapped, and the last day they keep, `prepDays` after this one and no
 * longer than what went into them. Null, with the batches untouched, when they cannot all be made.
 */
export function cutPortions(batches: Batch[], free: Units, dishId: string, portions: number, day: number, skills: readonly string[], substitute = canSubstitute({ skills: [...skills] })): CutPortions | null {
  const { ingredients } = findDish(dishId)!;
  const recipes: SubstitutedRecipe[] = [];
  for (let i = 0; i < portions; i += 1) {
    const recipe = takeRecipe(free, ingredients, substitute);
    if (!recipe) return null;
    recipes.push(recipe);
  }
  const before = batches.map(({ count }) => count);
  const costsMinor = recipes.map(recipe => consumeIngredients(batches, recipe.ingredients)!);
  const used = batches.filter(({ count }, index) => count < before[index]!);
  return { costsMinor, swapped: recipes.map(swappedBy), lastDay: Math.min(day + prepDays(skills), ...used.flatMap(({ expiresDay }) => expiresDay ?? [])) };
}

/** Puts cut portions into the containers, with the work done on one of them. */
export function storePrep(state: GameState, dishId: string, { costsMinor, swapped, lastDay }: CutPortions, boosted: number, worked: number): void {
  state.preps.push({ id: `prep-${state.tick}`, dishId, costsMinor, ...(swapped.some(list => list.length) && { swapped }), boosted, worked, lastDay });
}

export interface PrepQuote {
  rejection: PrepRejection | null;
  costMinor: number | null;
  lastDay: number | null;
  /** By portion, what a substitute would stand in for. */
  swapped: IngredientId[][];
}

/**
 * What the board can tell before Lev starts, changing nothing: why not, what the ingredients cost,
 * what would be swapped and how long the containers would keep the portions.
 */
export function prepQuote(state: GameState, hero: CharacterState, dishId: string, portions: number): PrepQuote {
  const rejection = prepRejection(state, hero, dishId, portions);
  const cut = cutPortions(structuredClone(state.batches), unitsOf(state.batches), dishId, portions, state.day, state.skills);
  if (!cut) return { rejection, costMinor: null, lastDay: null, swapped: [] };
  return { rejection, costMinor: cut.costsMinor.reduce((sum, cost) => sum + cost, 0), lastDay: state.items.includes(CONTAINERS_ID) ? cut.lastDay : null, swapped: cut.swapped };
}

export function chopRejection(hero: CharacterState) {
  if (hero.load) return 'hands-full' as const;
  if (!hero.carrying) return 'take-first' as const;
  return nextStep(hero.carrying) === CHOP_ID ? null : 'hands-full' as const;
}

export function assembleRejection(state: GameState, hero: CharacterState): AssembleRejection | null {
  if (hero.load) return 'hands-full';
  if (!hero.carrying) return 'take-first';
  const step = nextStep(hero.carrying);
  if (step === 'heat') return 'needs-heat';
  if (step === 'plate' && !state.wares[wareOf(hero.carrying.dishId)].clean) return noWare(hero.carrying.dishId);
  return step === 'chop' || step === null ? 'hands-full' : null;
}

export function counterOperation(food: Food): string {
  return nextStep(food) === 'mix' ? MIX_ID : ASSEMBLE_ID;
}

/** The finished work on a dish advances the food in hands. */
export function finishStep(state: GameState, hero: CharacterState, task: TaskState, work: number): RecipeEvent {
  const food = hero.carrying!;
  advanceFood(state, food, work, task.boosted);
  const done = isPlated(food);
  return { type: done ? 'DISH_PLATED' : task.operationId === CHOP_ID ? 'DISH_CHOPPED' : task.operationId === MIX_ID ? 'DISH_MIXED' : 'DISH_ASSEMBLED', characterId: hero.id, dishId: food.dishId };
}

/** One more step of counter or board work on a food, whoever did it; the last takes its ware. */
export function advanceFood(state: GameState, food: Food, work: number, boosted = 0): void {
  food.stepsDone += 1;
  food.worked += work;
  food.boosted += boosted;
  if (!isPlated(food)) return;
  food.platedTick = state.tick;
  // Taken only now, so cancelled plating moves no ware.
  state.wares[wareOf(food.dishId)].clean -= 1;
}

/** One dish the guest can afford and the kitchen can make, a liked one more likely; none if there is none. */
export function chooseDish(state: GameState, guest: { type: GuestTypeId; budgetMinor: number }, canMake: (dish: Dish) => boolean = () => true): Dish | undefined {
  const likes: readonly string[] = guestTypes.find(({ id }) => id === guest.type)!.likes;
  const menu = allDishes.filter(dish => state.menu.includes(dish.id) && state.prices[dish.id]! <= guest.budgetMinor && canMake(dish))
    .map(dish => ({ dish, weight: dish.tags.some(tag => likes.includes(tag)) ? LIKED_WEIGHT : 1 }));
  if (!menu.length) return undefined;
  let roll = drawInt(state, menu.reduce((sum, { weight }) => sum + weight, 0));
  return menu.find(({ weight }) => (roll -= weight) < 0)!.dish;
}

/**
 * GDD §5, rounded down: 45% technique, 35% doneness, 20% freshness, and for a cold dish technique
 * and freshness alone as 45:20, then the bonus of mastery, up to 100, less what substitutes cost.
 * Technique runs from 55 for passive work to 100 for work boosted by hand. Whole numbers keep the
 * rounding exact.
 */
export function qualityOf({ boosted, worked, doneness, platedTick, swapped }: Food, tick: number, bonus = 0): number {
  const stale = Math.max(0, tick - platedTick! - FRESH_TICKS);
  const freshness = Math.max(FRESHNESS_FLOOR, 100 - 2 * Math.floor(stale / STALE_TICKS));
  const technique = 55 * worked + 45 * boosted;
  const base = doneness === null ? (45 * technique + 20 * freshness * worked) / (65 * worked)
    : (45 * technique + (35 * doneness + 20 * freshness) * worked) / (100 * worked);
  return Math.max(0, Math.min(100, Math.floor(base) + bonus) - lossOf(swapped));
}

/** A single tray may hold several portions, paid together at the first source. */
export function takeForPrep(state: GameState, dishId: string, portions: number, assistant = false): Food {
  const cut = cutPortions(state.batches, unitsOf(state.batches), dishId, portions, state.day, state.skills, !assistant && canSubstitute(state))!;
  const food = newFood(dishId, cut.costsMinor.reduce((sum, cost) => sum + cost, 0), cut.swapped[0]);
  if (state.items.includes(CONTAINERS_ID)) food.prep = cut;
  return food;
}

export function finishPrep(state: GameState, hero: CharacterState, task: TaskState, work: number): RecipeEvent {
  const food = hero.carrying!;
  if (!food.prep) return finishStep(state, hero, task, work);
  storePrep(state, food.dishId, food.prep, task.boosted, work);
  hero.carrying = null;
  return { type: 'DISH_PREPPED', characterId: hero.id, dishId: food.dishId, portions: task.portions! };
}
