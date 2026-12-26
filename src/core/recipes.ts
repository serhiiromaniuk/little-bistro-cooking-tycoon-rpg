// Recipes (TR §3.3 «T14 recipes»): where a food stands on its way, the counter's work, what a guest
// picks and how good the served dish is.
import { dishes, findDish, type Dish, type Step } from '../content/dishes.ts';
import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import { openOrders, uncoveredOrders } from './orders.ts';
import { consumeIngredients, CONTAINERS_ID, hasIngredients, PREP_PLACES, prepDays, preparedPortions, type Batch } from './stock.ts';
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

/** `spent`: Лев's budget is used up, and only what is begun can go on. */
export type StartRejection = 'nothing-to-cook' | 'no-stock' | 'no-ware' | 'spent';

export type AssembleRejection = StartRejection | 'needs-heat' | 'hands-full';

export type PrepRejection = 'unknown-dish' | 'bad-count' | 'no-containers' | 'containers-full' | 'hands-full' | 'no-stock' | 'spent';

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

/** The oldest prepared portion of a dish leaves the containers: the board is done with it. */
function takePrep(state: GameState, dishId: string): Food {
  const index = state.preps.findIndex(prep => prep.dishId === dishId);
  const { costsMinor, boosted, worked } = state.preps[index]!;
  const food: Food = { ...newFood(dishId, costsMinor.shift()!), stepsDone: 1, boosted, worked, fromPrep: true };
  if (!costsMinor.length) state.preps.splice(index, 1);
  return food;
}

/**
 * The food a station begins. Away from the board, a dish that starts there comes from the
 * containers; anything else is a new portion from the stock.
 */
export function beginFood(state: GameState, dishId: string, atBoard = false): Food {
  return !atBoard && findDish(dishId)!.steps[0] === 'chop' ? takePrep(state, dishId) : startFood(state, dishId);
}

/**
 * New dishes being worked on: not paid for yet, so their ingredients are still in stock but spoken
 * for, whoever waits for them. A walk there holds nothing, and dropping the task lets go. A prepared
 * portion on the counter is paid for and counts in its container.
 */
export function heldDishes(state: GameState, holders: readonly (CharacterState | WorkerState)[] = [...state.characters, ...state.staff]): Dish[] {
  return holders.flatMap(holder => {
    const { carrying, task } = holder;
    if (holder.id === 'assistant-1' && task?.operationId === CHOP_ID) return [];
    if (carrying || !task?.dishId || task.stage !== 'working') return [];
    const dish = findDish(task.dishId)!;
    if (task.operationId !== CHOP_ID && dish.steps[0] === 'chop') return [];
    return Array<Dish>('portions' in task ? task.portions ?? 1 : 1).fill(dish);
  });
}

export function heldIngredients(state: GameState): IngredientId[] {
  return heldDishes(state).flatMap(({ ingredients }) => ingredients);
}

/**
 * The dishes a station can begin with this step for the orders, in priority order: a new one for an
 * order with no food, or the next step of a prepared portion.
 */
const wanted = (state: GameState, step: Step) => openOrders(state).flatMap(({ dishId, prepared }) => {
  const dish = findDish(dishId)!;
  return dish.steps[prepared ? 1 : 0] === step ? [{ dish, prepared }] : [];
});

/**
 * The dish of the first such order that can be begun: from the stock nobody holds, or prepared.
 * Past Лев's budget only a prepared portion counts as begun.
 */
export function firstWanted(state: GameState, step: Step): string | undefined {
  const held = heldIngredients(state);
  const spent = isSpent(state);
  return wanted(state, step).find(({ dish, prepared }) => prepared
    ? step !== 'plate' || state.wares[dish.ware].clean > 0
    : !spent && hasIngredients(state.batches, [...held, ...dish.ingredients]))?.dish.id;
}

/** Why no dish can begin with this step now, or null. */
export function startRejection(state: GameState, step: Step): StartRejection | null {
  if (firstWanted(state, step)) return null;
  const found = wanted(state, step);
  if (!found.length) return 'nothing-to-cook';
  return found.some(({ prepared }) => prepared) ? 'no-ware' : isSpent(state) ? 'spent' : 'no-stock';
}

/**
 * Why Лев cannot cut this many portions ahead now, or null. Without the containers it is one, into
 * his hands. It never takes what an order for another dish is waiting on. Judged without his own task.
 */
export function prepRejection(state: GameState, hero: CharacterState, dishId: string, portions: number): PrepRejection | null {
  const dish = findDish(dishId);
  if (!dish || dish.steps[0] !== 'chop' || !state.menu.includes(dishId)) return 'unknown-dish';
  if (!Number.isInteger(portions) || portions < 1) return 'bad-count';
  if (!state.items.includes(CONTAINERS_ID)) {
    if (portions > 1) return 'no-containers';
  } else if (preparedPortions(state.preps) + portions > PREP_PLACES) return 'containers-full';
  if (hero.carrying) return 'hands-full';
  if (isSpent(state)) return 'spent';
  // The new portions cover that many orders of their own dish.
  let covered = 0;
  const others = uncoveredOrders(state).filter(order => order.dishId !== dishId || ++covered > portions);
  const reserved = [...heldIngredients(state), ...others.flatMap(order => findDish(order.dishId)!.ingredients)]
    .filter(id => dish.ingredients.includes(id));
  return hasIngredients(state.batches, [...reserved, ...Array.from({ length: portions }, () => dish.ingredients).flat()]) ? null : 'no-stock';
}

/** The dishes on the menu that can be cut ahead: those that begin at the board. */
export function prepDishes({ menu }: Pick<GameState, 'menu'>): string[] {
  return menu.filter(id => findDish(id)?.steps[0] === 'chop');
}

/**
 * Takes the portions' ingredients out of these batches: what each cost, and the last day they keep,
 * `prepDays` after this one and no longer than what went into them.
 */
export function cutPortions(batches: Batch[], dishId: string, portions: number, day: number, skills: readonly string[]): { costsMinor: number[]; lastDay: number } {
  const { ingredients } = findDish(dishId)!;
  const before = batches.map(({ count }) => count);
  const costsMinor = Array.from({ length: portions }, () => consumeIngredients(batches, ingredients)!);
  const used = batches.filter(({ count }, index) => count < before[index]!);
  return { costsMinor, lastDay: Math.min(day + prepDays(skills), ...used.flatMap(({ expiresDay }) => expiresDay ?? [])) };
}

/**
 * What the board can tell before Лев starts, changing nothing: why not, what the ingredients cost,
 * and how long the containers would keep the portions. Judged without the task he has now.
 */
export function prepQuote(state: GameState, hero: CharacterState, dishId: string, portions: number): { rejection: PrepRejection | null; costMinor: number | null; lastDay: number | null } {
  const judged = { ...hero, task: null };
  const rejection = prepRejection({ ...state, characters: state.characters.map(other => other === hero ? judged : other) }, judged, dishId, portions);
  const needed = Array.from({ length: portions }, () => findDish(dishId)!.ingredients).flat();
  if (!hasIngredients(state.batches, needed)) return { rejection, costMinor: null, lastDay: null };
  const { costsMinor, lastDay } = cutPortions(structuredClone(state.batches), dishId, portions, state.day, state.skills);
  return { rejection, costMinor: costsMinor.reduce((sum, cost) => sum + cost, 0), lastDay: state.items.includes(CONTAINERS_ID) ? lastDay : null };
}

/** Why the board has no dish for this hero to cut, or null. */
export function chopRejection(state: GameState, hero: CharacterState): StartRejection | 'hands-full' | null {
  return startRejection(state, 'chop') ?? (hero.carrying ? 'hands-full' : null);
}

/** What empty hands can begin at the counter; only a prepared portion starts with plating. */
const COUNTER_STARTS: readonly Step[] = ['assemble', 'mix', 'plate'];

/** Why the counter has nothing for this hero to do, or null. */
export function assembleRejection(state: GameState, hero: CharacterState): AssembleRejection | null {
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
  if (hero.carrying) return hero.carrying.dishId;
  const ready = COUNTER_STARTS.map(step => firstWanted(state, step));
  return openOrders(state).find(({ dishId }) => ready.includes(dishId))!.dishId;
}

export function counterOperation(state: GameState, hero: CharacterState): string {
  const dishId = assembleDish(state, hero);
  return (hero.carrying ? nextStep(hero.carrying) : findDish(dishId)?.steps[0]) === 'mix' ? MIX_ID : ASSEMBLE_ID;
}

/** The finished work on a dish: the food in hands gets its next step, or a new one lands there. */
export function finishStep(state: GameState, hero: CharacterState, task: TaskState, work: number): RecipeEvent {
  const food = hero.carrying ??= beginFood(state, task.dishId!, task.operationId === CHOP_ID);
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

/**
 * The finished work of a prep, with `work` and the task's boost counted for one portion: the portions
 * go into the containers, or without them the one into his hands. The ingredients leave the stock
 * here and only here. They keep through the next day, with F08 one more, and no longer than what went
 * into them.
 */
export function finishPrep(state: GameState, hero: CharacterState, task: TaskState, work: number): RecipeEvent {
  if (!state.items.includes(CONTAINERS_ID)) return finishStep(state, hero, task, work);
  const { costsMinor, lastDay } = cutPortions(state.batches, task.dishId!, task.portions!, state.day, state.skills);
  state.preps.push({ id: `prep-${state.tick}`, dishId: task.dishId!, costsMinor, boosted: task.boosted, worked: work, lastDay });
  return { type: 'DISH_PREPPED', characterId: hero.id, dishId: task.dishId!, portions: task.portions! };
}
