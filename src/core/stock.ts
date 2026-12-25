import { ingredients, type IngredientId } from '../content/ingredients.ts';
import { post } from './ledger.ts';
import type { GameState } from './state.ts';

/** Batches are ordered by arrival; counts and prices are integer units and minor currency. */
export interface Batch {
  id: string;
  ingredientId: IngredientId;
  count: number;
  unitCostMinor: number;
  /** The last day it can be used; null keeps forever. */
  expiresDay: number | null;
  /** Free emergency supply: it goes before paid stock and expires at closing. */
  emergency?: true;
}

/**
 * Portions cut ahead in one go at the board and kept in the containers (TR §3.3 «T25 prep»): their
 * ingredients are paid for, and only the steps after the board are left.
 */
export interface Prep {
  id: string;
  dishId: string;
  /** What each portion still there cost. */
  costsMinor: number[];
  /** The work on one portion, and how much of it was boosted by hand. */
  boosted: number;
  worked: number;
  /** The last day they can be used. */
  lastDay: number;
}

/** The shop item that keeps them. */
export const CONTAINERS_ID = 'containers';
/** How many portions the containers hold in all. TUNE. */
export const PREP_PLACES = 6;

export function preparedPortions(preps: readonly Prep[]): number {
  return preps.reduce((sum, { costsMinor }) => sum + costsMinor.length, 0);
}

/** What the emergency menu is good for (GDD §7, TUNE): this many portions of each of these dishes. */
export const EMERGENCY_DISHES: readonly string[] = ['tea', 'toast'];
export const EMERGENCY_PORTIONS = 6;
export const EMERGENCY_INGREDIENTS: readonly IngredientId[] = ['tea', 'water', 'bread', 'cheese'];

export function holdsSupplies(batches: readonly Batch[]): boolean {
  return batches.some(batch => batch.emergency);
}

/** Puts the free supplies ahead of the paid stock, so that the FIFO spends them first. */
export function addSupplies(batches: Batch[], day: number): void {
  batches.unshift(...EMERGENCY_INGREDIENTS.map(ingredientId =>
    ({ id: `aid-${day}-${ingredientId}`, ingredientId, count: EMERGENCY_PORTIONS, unitCostMinor: 0, expiresDay: null, emergency: true as const })));
}

/** The last day something bought on the night of `day` can be used (TR §3.3 «T25 expiry»). */
export function expiryOf(ingredientId: IngredientId, day: number): number | null {
  const { shelfDays } = ingredients.find(({ id }) => id === ingredientId)!;
  return shelfDays === null ? null : day + shelfDays;
}

/** The starting stock counts as bought on night 0. */
export function startingBatches(): Batch[] {
  return ingredients.filter(({ id }) => ['tea', 'water', 'bread', 'cheese', 'eggs', 'butter'].includes(id)).map(({ id, unitCostMinor }) => ({ id: `day1-${id}`, ingredientId: id, count: 6, unitCostMinor, expiresDay: expiryOf(id, 0) }));
}

/** The batches that can still be used on `day`. At night, ask for the day that comes next. */
export function goodOn(batches: readonly Batch[], day: number): Batch[] {
  return batches.filter(({ expiresDay }) => expiresDay === null || expiresDay >= day);
}

/**
 * Writes off what is past its date, batches and prepared portions alike, on the ledger of the day
 * that begins, and returns what it cost. They leave with it, so nothing is written off twice.
 */
export function removeExpired(state: GameState): number {
  const good = new Set(goodOn(state.batches, state.day));
  let wasteMinor = 0;
  const write = (costMinor: number, id: string) => { if (costMinor && post(state, 'waste', costMinor, id)) wasteMinor += costMinor; };
  for (const batch of state.batches) if (!good.has(batch)) write(batch.count * batch.unitCostMinor, batch.id);
  for (const prep of state.preps) if (prep.lastDay < state.day) write(prep.costsMinor.reduce((sum, cost) => sum + cost, 0), prep.id);
  state.batches = state.batches.filter(batch => good.has(batch));
  state.preps = state.preps.filter(prep => prep.lastDay >= state.day);
  return wasteMinor;
}

/** Whether the stock holds all of these at once; an ingredient listed twice is needed twice. */
export function hasIngredients(batches: readonly Batch[], required: readonly IngredientId[]): boolean {
  return required.every(id => batches.reduce((sum, batch) => batch.ingredientId === id ? sum + batch.count : sum, 0)
    >= required.filter(other => other === id).length);
}

/** The most portions of these recipes the stock makes at once, no unit used twice, counted up to `limit`. */
export function coveredPortions(batches: readonly Batch[], recipes: readonly (readonly IngredientId[])[], limit: number): number {
  const left = new Map<IngredientId, number>();
  for (const { ingredientId, count } of batches) left.set(ingredientId, (left.get(ingredientId) ?? 0) + count);
  const use = (recipe: readonly IngredientId[], by: number) => {
    for (const id of recipe) left.set(id, (left.get(id) ?? 0) - by);
  };
  // Every mix is tried once, its recipes in list order. Taking the first that fits would miss that
  // one dish can use up what two others need.
  const most = (from: number, room: number): number => {
    let best = 0;
    for (let i = from; i < recipes.length && best < room; i += 1) {
      const recipe = recipes[i]!;
      use(recipe, 1);
      if (recipe.every(id => left.get(id)! >= 0)) best = Math.max(best, 1 + most(i, room - 1));
      use(recipe, -1);
    }
    return best;
  };
  return most(0, limit);
}

/** Consume a recipe atomically in FIFO order, returning its exact cost, or null if unavailable. */
export function consumeIngredients(batches: Batch[], required: readonly IngredientId[]): number | null {
  if (!hasIngredients(batches, required)) return null;
  const needed = new Map<IngredientId, number>();
  for (const id of required) needed.set(id, (needed.get(id) ?? 0) + 1);
  let cost = 0;
  for (const batch of batches) {
    const count = Math.min(batch.count, needed.get(batch.ingredientId) ?? 0);
    batch.count -= count;
    needed.set(batch.ingredientId, (needed.get(batch.ingredientId) ?? 0) - count);
    cost += count * batch.unitCostMinor;
  }
  return cost;
}

/** One ingredient of the night's basket. */
export interface BasketLine { ingredientId: IngredientId; count: number }
export type PurchaseRejection = 'wrong-phase' | 'empty-basket' | 'bad-basket' | 'not-enough-money';
export interface PurchaseEvent { type: 'STOCK_BOUGHT'; totalMinor: number }

export const MAX_LINE_COUNT = 99;
/** From this many units on one line D07 takes 5% off each (TR §3.3 «D06 and D07»). */
export const BULK_COUNT = 10;

/** What one unit costs on a line of this many. Every list cost stays whole after the discount. */
export function unitPrice(ingredientId: IngredientId, count: number, skills: readonly string[]): number {
  const listMinor = ingredients.find(({ id }) => id === ingredientId)!.unitCostMinor;
  return bulkPrice(listMinor, count, skills);
}

/** A list price after D07, in whole kopiykas. */
export function bulkPrice(listMinor: number, count: number, skills: readonly string[]): number {
  return skills.includes('D07') && count >= BULK_COUNT ? Math.round(listMinor * 95 / 100) : listMinor;
}

/** Known ingredients, each once, in whole counts a line may have. */
export function isBasket(lines: readonly BasketLine[]): boolean {
  return new Set(lines.map(line => line.ingredientId)).size === lines.length &&
    lines.every(({ ingredientId, count }) => ingredients.some(({ id }) => id === ingredientId) && Number.isInteger(count) && count >= 1 && count <= MAX_LINE_COUNT);
}

/** Buys the whole basket or nothing: a new batch at the end of the FIFO and a ledger entry per line. */
export function buyStock(state: GameState, lines: readonly BasketLine[]): PurchaseEvent[] | PurchaseRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!lines.length) return 'empty-basket';
  if (!isBasket(lines)) return 'bad-basket';
  const priced = lines.map(({ ingredientId, count }) => ({ ingredientId, count, unitCostMinor: unitPrice(ingredientId, count, state.skills) }));
  const totalMinor = priced.reduce((sum, { count, unitCostMinor }) => sum + count * unitCostMinor, 0);
  if (totalMinor > state.cashMinor) return 'not-enough-money';
  for (const { ingredientId, count, unitCostMinor } of priced) {
    // The ledger entry's number makes the ID unique: days never repeat.
    const id = `buy-${state.day}-${state.ledger.entries.length + 1}`;
    state.batches.push({ id, ingredientId, count, unitCostMinor, expiresDay: expiryOf(ingredientId, state.day) });
    post(state, 'purchase', count * unitCostMinor, id);
  }
  return [{ type: 'STOCK_BOUGHT', totalMinor }];
}
