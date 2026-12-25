// Recipes (TR §3.3 «T14 recipes»): where a food stands on its way, the counter's work, what a guest
// picks and how good the served dish is.
import { dishes, findDish, type Dish, type Step } from '../content/dishes.ts';
import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import { uncoveredOrders } from './orders.ts';
import { drawInt } from './rng.ts';
import { wareOf } from './wares.ts';
import type { CharacterState, Food, GameState, HeroId, TaskState } from './state.ts';

/** The counter's operation: it assembles a dish and plates it. */
export const ASSEMBLE_ID = 'assemble';

/** TUNE: a tag the guest likes makes a dish this many times as likely. */
const LIKED_WEIGHT = 3;
/** TUNE: ticks a plated dish stays fresh, then loses 2 points per `STALE_TICKS`, down to the floor. */
const FRESH_TICKS = 150;
const STALE_TICKS = 10;
const FRESHNESS_FLOOR = 40;

export type RecipeEvent = { type: 'DISH_ASSEMBLED' | 'DISH_PLATED'; characterId: HeroId; dishId: string };

export type AssembleRejection = 'nothing-to-cook' | 'needs-heat' | 'hands-full' | 'no-ware';

/** The step this food needs next, or null once it is plated. */
export function nextStep({ dishId, stepsDone }: Food): Step | null {
  return findDish(dishId)!.steps[stepsDone] ?? null;
}

export function isPlated(food: Food): boolean {
  return nextStep(food) === null;
}

export function newFood(dishId: string): Food {
  return { dishId, stepsDone: 0, boosted: 0, worked: 0, doneness: null, platedTick: null };
}

/** The dish of the first uncovered order whose recipe begins with this step. */
export function firstWanted(state: GameState, step: Step): string | undefined {
  return uncoveredOrders(state).find(({ dishId }) => findDish(dishId)!.steps[0] === step)?.dishId;
}

/** Why the counter has nothing for this hero to do, or null. */
export function assembleRejection(state: GameState, hero: CharacterState): AssembleRejection | null {
  if (!hero.carrying) return firstWanted(state, 'assemble') ? null : 'nothing-to-cook';
  const step = nextStep(hero.carrying);
  if (step === 'heat') return 'needs-heat';
  if (step === 'plate' && !state.wares[wareOf(hero.carrying.dishId)].clean) return 'no-ware';
  return step === null ? 'hands-full' : null;
}

/** What the counter would work on for this hero. Call only when `assembleRejection` is null. */
export function assembleDish(state: GameState, hero: CharacterState): string {
  return hero.carrying?.dishId ?? firstWanted(state, 'assemble')!;
}

/** The finished work: the food in hands gets its next step, or a new one lands there. */
export function finishAssemble(state: GameState, hero: CharacterState, task: TaskState, work: number): RecipeEvent {
  const food = hero.carrying ??= newFood(task.dishId!);
  food.stepsDone += 1;
  food.worked += work;
  food.boosted += task.boosted;
  const done = isPlated(food);
  if (done) {
    food.platedTick = state.tick;
    // Taken only now, so cancelled plating moves no ware.
    state.wares[wareOf(food.dishId)].clean -= 1;
  }
  return { type: done ? 'DISH_PLATED' : 'DISH_ASSEMBLED', characterId: hero.id, dishId: food.dishId };
}

/** One dish the guest can afford, a liked one more likely. */
export function chooseDish(state: GameState, guest: { type: GuestTypeId; budgetMinor: number }): Dish {
  const likes: readonly string[] = guestTypes.find(({ id }) => id === guest.type)!.likes;
  const menu = dishes.filter(({ priceMinor }) => priceMinor <= guest.budgetMinor)
    .map(dish => ({ dish, weight: dish.tags.some(tag => likes.includes(tag)) ? LIKED_WEIGHT : 1 }));
  let roll = drawInt(state, menu.reduce((sum, { weight }) => sum + weight, 0));
  return menu.find(({ weight }) => (roll -= weight) < 0)!.dish;
}

/**
 * GDD §5 without mastery, rounded down: 45% technique, 35% doneness, 20% freshness. Technique runs
 * from 55 for passive work to 100 for work boosted by hand. Whole numbers keep the rounding exact.
 */
export function qualityOf({ boosted, worked, doneness, platedTick }: Food, tick: number): number {
  const stale = Math.max(0, tick - platedTick! - FRESH_TICKS);
  const freshness = Math.max(FRESHNESS_FLOOR, 100 - 2 * Math.floor(stale / STALE_TICKS));
  const technique = 55 * worked + 45 * boosted;
  return Math.floor((45 * technique + (35 * doneness! + 20 * freshness) * worked) / (100 * worked));
}
