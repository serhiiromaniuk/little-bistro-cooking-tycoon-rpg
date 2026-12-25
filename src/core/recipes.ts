// Recipes (TR §3.3 «T14 recipes»): where a food stands on its way, the counter's work, what a guest
// picks and how good the served dish is.
import { dishes, findDish, type Dish, type Step } from '../content/dishes.ts';
import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import { uncoveredOrders } from './orders.ts';
import { consumeIngredients, hasIngredients } from './stock.ts';
import type { IngredientId } from '../content/ingredients.ts';
import { drawInt } from './rng.ts';
import { wareOf } from './wares.ts';
import type { CharacterState, Food, GameState, HeroId, TaskState } from './state.ts';

/** The counter's operation: it assembles a dish and plates it. */
export const ASSEMBLE_ID = 'assemble';
export const MIX_ID = 'mix';
/** The board's operation. Without a dish it is a practice chop that makes no food. */
export const CHOP_ID = 'chop';

/** TUNE: a tag the guest likes makes a dish this many times as likely. */
const LIKED_WEIGHT = 3;
/** TUNE: ticks a plated dish stays fresh, then loses 2 points per `STALE_TICKS`, down to the floor. */
const FRESH_TICKS = 150;
const STALE_TICKS = 10;
const FRESHNESS_FLOOR = 40;

export type RecipeEvent = { type: 'DISH_CHOPPED' | 'DISH_MIXED' | 'DISH_ASSEMBLED' | 'DISH_PLATED'; characterId: HeroId; dishId: string };

export type StartRejection = 'nothing-to-cook' | 'no-stock';

export type AssembleRejection = StartRejection | 'needs-heat' | 'hands-full' | 'no-ware';

/** The step this food needs next, or null once it is plated. */
export function nextStep({ dishId, stepsDone }: Food): Step | null {
  return findDish(dishId)!.steps[stepsDone] ?? null;
}

export function isPlated(food: Food): boolean {
  return nextStep(food) === null;
}

export function newFood(dishId: string, costMinor: number): Food {
  return { dishId, stepsDone: 0, boosted: 0, worked: 0, doneness: null, platedTick: null, costMinor };
}

/** A new portion: its ingredients leave the stock and their cost goes with it. Only when in stock. */
export function startFood(state: GameState, dishId: string): Food {
  return newFood(dishId, consumeIngredients(state.batches, findDish(dishId)!.ingredients)!);
}

/**
 * New dishes being worked on: not paid for yet, so their ingredients are still in stock but spoken
 * for, whoever waits for them. A walk there holds nothing, and dropping the task lets go.
 */
export function heldDishes(state: GameState): Dish[] {
  return state.characters.flatMap(({ carrying, task }) =>
    !carrying && task?.dishId && task.stage === 'working' ? [findDish(task.dishId)!] : []);
}

export function heldIngredients(state: GameState): IngredientId[] {
  return heldDishes(state).flatMap(({ ingredients }) => ingredients);
}

/** The dishes of the uncovered orders whose recipe begins with this step, in priority order. */
const wanted = (state: GameState, step: Step) =>
  uncoveredOrders(state).map(({ dishId }) => findDish(dishId)!).filter(({ steps }) => steps[0] === step);

/** The dish of the first such order that the stock nobody holds can still make. */
export function firstWanted(state: GameState, step: Step): string | undefined {
  const held = heldIngredients(state);
  return wanted(state, step).find(({ ingredients }) => hasIngredients(state.batches, [...held, ...ingredients]))?.id;
}

/** Why no new dish can begin with this step now, or null. */
export function startRejection(state: GameState, step: Step): StartRejection | null {
  if (firstWanted(state, step)) return null;
  return wanted(state, step).length ? 'no-stock' : 'nothing-to-cook';
}

/** Why the board has no dish for this hero to cut, or null. */
export function chopRejection(state: GameState, hero: CharacterState): StartRejection | 'hands-full' | null {
  return startRejection(state, 'chop') ?? (hero.carrying ? 'hands-full' : null);
}

/** Why the counter has nothing for this hero to do, or null. */
export function assembleRejection(state: GameState, hero: CharacterState): AssembleRejection | null {
  if (!hero.carrying) return firstWanted(state, 'assemble') || firstWanted(state, 'mix') ? null : (startRejection(state, 'assemble') === 'no-stock' || startRejection(state, 'mix') === 'no-stock' ? 'no-stock' : 'nothing-to-cook');
  const step = nextStep(hero.carrying);
  if (step === 'heat') return 'needs-heat';
  if (step === 'plate' && !state.wares[wareOf(hero.carrying.dishId)].clean) return 'no-ware';
  return step === null ? 'hands-full' : null;
}

/** What the counter would work on for this hero. Call only when `assembleRejection` is null. */
export function assembleDish(state: GameState, hero: CharacterState): string {
  return hero.carrying?.dishId ?? uncoveredOrders(state).map(order => order.dishId).find(id => id === firstWanted(state, 'assemble') || id === firstWanted(state, 'mix'))!;
}

export function counterOperation(state: GameState, hero: CharacterState): string {
  const dishId = assembleDish(state, hero);
  return (hero.carrying ? nextStep(hero.carrying) : findDish(dishId)?.steps[0]) === 'mix' ? MIX_ID : ASSEMBLE_ID;
}

/** The finished work on a dish: the food in hands gets its next step, or a new one lands there. */
export function finishStep(state: GameState, hero: CharacterState, task: TaskState, work: number): RecipeEvent {
  const food = hero.carrying ??= startFood(state, task.dishId!);
  food.stepsDone += 1;
  food.worked += work;
  food.boosted += task.boosted;
  const done = isPlated(food);
  if (done) {
    food.platedTick = state.tick;
    // Taken only now, so cancelled plating moves no ware.
    state.wares[wareOf(food.dishId)].clean -= 1;
  }
  return { type: done ? 'DISH_PLATED' : task.operationId === CHOP_ID ? 'DISH_CHOPPED' : task.operationId === MIX_ID ? 'DISH_MIXED' : 'DISH_ASSEMBLED', characterId: hero.id, dishId: food.dishId };
}

/** One dish the guest can afford and the kitchen can make, a liked one more likely; none if there is none. */
export function chooseDish(state: GameState, guest: { type: GuestTypeId; budgetMinor: number }, canMake: (dish: Dish) => boolean = () => true): Dish | undefined {
  const likes: readonly string[] = guestTypes.find(({ id }) => id === guest.type)!.likes;
  const menu = dishes.filter(dish => state.menu.includes(dish.id) && state.prices[dish.id]! <= guest.budgetMinor && canMake(dish))
    .map(dish => ({ dish, weight: dish.tags.some(tag => likes.includes(tag)) ? LIKED_WEIGHT : 1 }));
  if (!menu.length) return undefined;
  let roll = drawInt(state, menu.reduce((sum, { weight }) => sum + weight, 0));
  return menu.find(({ weight }) => (roll -= weight) < 0)!.dish;
}

/**
 * GDD §5, rounded down: 45% technique, 35% doneness, 20% freshness, and for a cold dish technique
 * and freshness alone as 45:20, then the bonus of mastery, up to 100. Technique runs
 * from 55 for passive work to 100 for work boosted by hand. Whole numbers keep the rounding exact.
 */
export function qualityOf({ boosted, worked, doneness, platedTick }: Food, tick: number, bonus = 0): number {
  const stale = Math.max(0, tick - platedTick! - FRESH_TICKS);
  const freshness = Math.max(FRESHNESS_FLOOR, 100 - 2 * Math.floor(stale / STALE_TICKS));
  const technique = 55 * worked + 45 * boosted;
  const base = doneness === null ? (45 * technique + 20 * freshness * worked) / (65 * worked)
    : (45 * technique + (35 * doneness + 20 * freshness) * worked) / (100 * worked);
  return Math.min(100, Math.floor(base) + bonus);
}
