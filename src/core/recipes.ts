// Recipes (TR §3.3 «T14 recipes»): where a food stands on its way, the counter's work, what a guest
// picks and how good the served dish is.
import { allDishes, findDish, type Dish, type Step } from '../content/dishes.ts';
import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import { openOrders, uncoveredOrders } from './orders.ts';
import { consumeIngredients, CONTAINERS_ID, PREP_PLACES, prepDays, preparedPortions, type Batch } from './stock.ts';
import { lossOf, SUBSTITUTES_SKILL, swapsOf, takeRecipe, unitsOf, type SubstitutedRecipe, type Units } from './substitutes.ts';
import type { IngredientId } from '../content/ingredients.ts';
import { drawInt } from './rng.ts';
import { isSpent } from './shift.ts';
import { wareOf } from './wares.ts';
import type { CharacterState, Food, GameState, HeroId, TaskState, WorkerState } from './state.ts';

/** The counter's operation: it assembles a dish and plates it. */
export const ASSEMBLE_ID = 'assemble';
export const MIX_ID = 'mix';
/** The board's operation. Without a dish it is a practice chop that makes no food. */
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
  const swaps = swapsOf(food.swapped);
  const ingredients = findDish(food.dishId)!.ingredients.map(id => swaps.find(s => s.ingredient === id)?.replacement ?? id);
  return pickupStops(food.dishId, ingredients);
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

/** `spent`: Lev's budget is used up, and only what is begun can go on. */
export type StartRejection = 'nothing-to-cook' | 'no-stock' | 'no-ware' | 'spent';

export type AssembleRejection = StartRejection | 'needs-heat' | 'hands-full';

export type PrepRejection = 'unknown-dish' | 'bad-count' | 'no-containers' | 'containers-full' | 'hands-full' | 'no-ware' | 'no-stock' | 'spent';

/** The step this food needs next, or null once it is plated. */
export function nextStep({ dishId, stepsDone }: Food): Step | null {
  return findDish(dishId)!.steps[stepsDone] ?? null;
}

export function isPlated(food: Food): boolean {
  return nextStep(food) === null;
}

/** Whether this food still has to go on the stove, so it may be set aside (Playtest1 (a) 6). */
export const heatAhead = ({ dishId, stepsDone }: Food): boolean => findDish(dishId)!.steps.indexOf('heat') >= stepsDone;

export function newFood(dishId: string, costMinor: number, swapped?: readonly IngredientId[]): Food {
  return { dishId, stepsDone: 0, boosted: 0, worked: 0, doneness: null, platedTick: null, costMinor, ...(swapped?.length && { swapped: [...swapped] }) };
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

type Holder = CharacterState | WorkerState;

/**
 * New dishes being worked on by one holder: not paid for yet, so their ingredients are still in stock
 * but spoken for, whoever waits for them. A walk there holds nothing, and dropping the task lets go. A
 * prepared portion on the counter is paid for and counts in its container.
 */
function beingMade(holder: Holder): Dish[] {
  const { carrying, task } = holder;
  if (holder.id === 'assistant-1' && task?.operationId === CHOP_ID) return [];
  if (carrying || !task?.dishId || task.stage !== 'working') return [];
  const dish = findDish(task.dishId)!;
  if (task.operationId !== CHOP_ID && dish.steps[0] === 'chop') return [];
  return Array<Dish>('portions' in task ? task.portions ?? 1 : 1).fill(dish);
}

export interface HeldPortion { holderId: string; dish: Dish; units: readonly IngredientId[]; swapped: IngredientId[] }

/**
 * Gives every portion being made its units, holder by holder, heroes first: the order in which they
 * take them when done. Returns them and what is left of the stock; with `before`, only of the holders
 * ahead of that one.
 */
export function workInProgress(state: GameState, before?: Holder): { held: HeldPortion[]; free: Units } {
  const all: Holder[] = [...state.characters, ...state.staff];
  const free = unitsOf(state.batches);
  const held = (before ? all.slice(0, all.indexOf(before)) : all).flatMap(holder => beingMade(holder).map(dish => {
    const recipe = takePortion(state, free, dish.id);
    return { holderId: holder.id, dish, units: recipe?.ingredients ?? dish.ingredients, swapped: recipe ? swappedBy(recipe) : [] };
  }));
  return { held, free };
}

export function heldDishes(state: GameState): Dish[] {
  return workInProgress(state).held.map(({ dish }) => dish);
}

export function heldIngredients(state: GameState): IngredientId[] {
  return workInProgress(state).held.flatMap(({ units }) => units);
}

/**
 * A new portion: its units leave the stock and their cost and swaps go with it. Only when in stock.
 * `maker` has just finished it as a task, so only the holders ahead of them have a claim before it.
 */
export function startFood(state: GameState, dishId: string, maker?: Holder): Food {
  const recipe = takePortion(state, workInProgress(state, maker).free, dishId)!;
  return takeFood(state, dishId, recipe);
}

/** Charge exactly the units chosen from the free stock, including any substitutes. */
export function takeFood(state: GameState, dishId: string, recipe: SubstitutedRecipe): Food {
  return newFood(dishId, consumeIngredients(state.batches, recipe.ingredients)!, swappedBy(recipe));
}

/** The oldest prepared portion of a dish leaves the containers: the board is done with it. */
function takePrep(state: GameState, dishId: string): Food {
  const index = state.preps.findIndex(prep => prep.dishId === dishId);
  const prep = state.preps[index]!;
  const { costsMinor, boosted, worked } = prep;
  const swapped = prep.swapped?.shift();
  if (prep.swapped && !prep.swapped.some(list => list.length)) delete prep.swapped;
  const food: Food = { ...newFood(dishId, costsMinor.shift()!, swapped), stepsDone: 1, boosted, worked, fromPrep: true };
  if (!costsMinor.length) state.preps.splice(index, 1);
  return food;
}

/**
 * The food a station begins. Away from the board, a dish that starts there comes from the
 * containers; anything else is a new portion from the stock.
 */
export function beginFood(state: GameState, dishId: string, atBoard = false, maker?: Holder): Food {
  return !atBoard && findDish(dishId)!.steps[0] === 'chop' ? takePrep(state, dishId) : startFood(state, dishId, maker);
}

/**
 * Whether a clean ware is left for this dish once all food already on its way to one has its own.
 * Nothing is begun without it, or food would be left in hands that cannot go for ware.
 */
export function wareSpare(state: GameState, dishId: string): boolean {
  const kind = wareOf(dishId);
  // What is cut into the containers is promised a ware only when it is taken from them.
  const stored = ({ id, task }: Holder) => task?.operationId === CHOP_ID
    && (id === 'assistant-1' || ('portions' in task && !!task.portions && state.items.includes(CONTAINERS_ID)));
  const coming = [
    ...[...state.characters, ...state.staff].flatMap(holder => holder.carrying ? (isPlated(holder.carrying) ? [] : [holder.carrying.dishId])
      : holder.task?.dishId && holder.task.operationId !== TAKE_ID && !stored(holder) ? [holder.task.dishId] : []),
    ...Object.values(state.stations).flatMap(pan => pan ? [pan.food.dishId] : []),
    ...(state.aside ? [state.aside.dishId] : []),
  ];
  return state.wares[kind].clean > coming.filter(id => wareOf(id) === kind).length;
}

/**
 * The dishes a station can begin with this step for the orders, in priority order: a new one for an
 * order with no food, or the next step of a prepared portion.
 */
const wanted = (state: GameState, step: Step) => openOrders(state).flatMap(({ orderId, dishId, prepared }) => {
  const dish = findDish(dishId)!;
  return dish.steps[prepared ? 1 : 0] === step ? [{ orderId, dishId, dish, prepared }] : [];
});

/**
 * The first such order whose dish can be begun: from the stock nobody holds, or prepared.
 * Past Lev's budget only a prepared portion counts as begun.
 */
export function firstWantedOrder(state: GameState, step: Step) {
  const { free } = workInProgress(state);
  const spent = isSpent(state);
  return wanted(state, step).find(({ dish, prepared }) => wareSpare(state, dish.id)
    && (prepared || (!spent && takePortion(state, new Map(free), dish.id) !== null)));
}

export const firstWanted = (state: GameState, step: Step): string | undefined => firstWantedOrder(state, step)?.dishId;

/** Why no dish can begin with this step now, or null. */
export function startRejection(state: GameState, step: Step): StartRejection | null {
  if (firstWanted(state, step)) return null;
  const found = wanted(state, step);
  if (!found.length) return 'nothing-to-cook';
  if (!found.some(({ dishId }) => wareSpare(state, dishId))) return 'no-ware';
  return found.some(({ prepared }) => prepared) ? 'no-ware' : isSpent(state) ? 'spent' : 'no-stock';
}

/**
 * Why Lev cannot cut this many portions ahead now, or null. Without the containers it is one, into
 * his hands. It never takes what an order for another dish is waiting on. Judged without his own task.
 */
export function prepRejection(state: GameState, hero: CharacterState, dishId: string, portions: number): PrepRejection | null {
  const dish = findDish(dishId);
  if (!dish || dish.steps[0] !== 'chop' || !state.menu.includes(dishId)) return 'unknown-dish';
  if (!Number.isInteger(portions) || portions < 1) return 'bad-count';
  if (!state.items.includes(CONTAINERS_ID)) {
    if (portions > 1) return 'no-containers';
    // Without the containers the portion stays in his hands, so it needs its ware at once.
    if (!hero.carrying && !wareSpare(state, dishId)) return 'no-ware';
  } else if (preparedPortions(state.preps) + portions > PREP_PLACES) return 'containers-full';
  if (hero.carrying || hero.load) return 'hands-full';
  if (isSpent(state)) return 'spent';
  // The new portions cover that many orders of their own dish.
  let covered = 0;
  const others = uncoveredOrders(state).filter(order => order.dishId !== dishId || ++covered > portions);
  const { free } = workInProgress(state);
  for (const order of others) holdFor(state, free, order.dishId);
  for (let i = 0; i < portions; i += 1) if (!takePortion(state, free, dishId)) return 'no-stock';
  return null;
}

/** The dishes on the menu that can be cut ahead: those that begin at the board. */
export function prepDishes({ menu }: Pick<GameState, 'menu'>): string[] {
  return menu.filter(id => findDish(id)?.steps[0] === 'chop');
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
 * what would be swapped and how long the containers would keep the portions. Judged without the task
 * he has now.
 */
export function prepQuote(state: GameState, hero: CharacterState, dishId: string, portions: number): PrepQuote {
  const judged = { ...hero, task: null };
  const without = { ...state, characters: state.characters.map(other => other === hero ? judged : other) };
  const rejection = prepRejection(without, judged, dishId, portions);
  // The units are those he would take on finishing, after the holders ahead of him.
  const cut = cutPortions(structuredClone(state.batches), workInProgress(without, judged).free, dishId, portions, state.day, state.skills);
  if (!cut) return { rejection, costMinor: null, lastDay: null, swapped: [] };
  return { rejection, costMinor: cut.costsMinor.reduce((sum, cost) => sum + cost, 0), lastDay: state.items.includes(CONTAINERS_ID) ? cut.lastDay : null, swapped: cut.swapped };
}

/** Why the board has no dish for this hero to cut, or null. */
export function chopRejection(state: GameState, hero: CharacterState): StartRejection | 'hands-full' | null {
  return startRejection(state, 'chop') ?? (hero.carrying || hero.load ? 'hands-full' : null);
}

/** What empty hands can begin at the counter; only a prepared portion starts with plating. */
const COUNTER_STARTS: readonly Step[] = ['assemble', 'mix', 'plate'];

/** Why the counter has nothing for this hero to do, or null. */
export function assembleRejection(state: GameState, hero: CharacterState): AssembleRejection | null {
  if (hero.load) return 'hands-full';
  if (!hero.carrying) {
    const reasons = COUNTER_STARTS.map(step => startRejection(state, step));
    return reasons.includes(null) ? null : reasons.find(reason => reason !== 'nothing-to-cook') ?? 'nothing-to-cook';
  }
  const step = nextStep(hero.carrying);
  if (step === 'heat') return 'needs-heat';
  if (step === 'plate' && !state.wares[wareOf(hero.carrying.dishId)].clean) return 'no-ware';
  return step === null ? 'hands-full' : null;
}

/** What the counter would work on for this hero. Call only when `assembleRejection` is null. */
export function assembleDish(state: GameState, hero: CharacterState): string {
  return hero.carrying?.dishId ?? counterOrder(state)!.dishId;
}

/** The first order empty hands can begin at the counter. */
export function counterOrder(state: GameState) {
  const ready = COUNTER_STARTS.map(step => firstWanted(state, step));
  return openOrders(state).find(({ dishId }) => ready.includes(dishId));
}

export function counterOperation(state: GameState, hero: CharacterState): string {
  const dishId = assembleDish(state, hero);
  return (hero.carrying ? nextStep(hero.carrying) : findDish(dishId)?.steps[0]) === 'mix' ? MIX_ID : ASSEMBLE_ID;
}

/** The finished work on a dish: the food in hands gets its next step, or a new one lands there. */
export function finishStep(state: GameState, hero: CharacterState, task: TaskState, work: number): RecipeEvent {
  const food = hero.carrying ??= beginFood(state, task.dishId!, task.operationId === CHOP_ID, hero);
  advanceFood(state, food, work, task.boosted);
  const done = isPlated(food);
  return { type: done ? 'DISH_PLATED' : task.operationId === CHOP_ID ? 'DISH_CHOPPED' : task.operationId === MIX_ID ? 'DISH_MIXED' : 'DISH_ASSEMBLED', characterId: hero.id, dishId: food.dishId };
}

/** One more step of counter or board work on a food, whoever did it; the last takes its ware. */
export function advanceFood(state: GameState, food: Food, work: number, boosted = 0): void {
  delete food.picked;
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

/**
 * The finished work of a prep, with `work` and the task's boost counted for one portion: the portions
 * go into the containers, or without them the one into his hands. The ingredients leave the stock
 * here and only here. They keep through the next day, with F08 one more, and no longer than what went
 * into them.
 */
export function finishPrep(state: GameState, hero: CharacterState, task: TaskState, work: number): RecipeEvent {
  if (!state.items.includes(CONTAINERS_ID)) return finishStep(state, hero, task, work);
  const cut = cutPortions(state.batches, workInProgress(state, hero).free, task.dishId!, task.portions!, state.day, state.skills)!;
  storePrep(state, task.dishId!, cut, task.boosted, work);
  return { type: 'DISH_PREPPED', characterId: hero.id, dishId: task.dishId!, portions: task.portions! };
}
