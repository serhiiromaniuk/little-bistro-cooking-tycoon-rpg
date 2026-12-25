import { ingredients, type IngredientId } from '../content/ingredients.ts';
import { post } from './ledger.ts';
import type { GameState } from './state.ts';

/** Batches are ordered by arrival; counts and prices are integer units and minor currency. */
export interface Batch {
  id: string;
  ingredientId: IngredientId;
  count: number;
  unitCostMinor: number;
}

export function startingBatches(): Batch[] {
  return ingredients.filter(({ id }) => ['tea', 'water', 'bread', 'cheese', 'eggs', 'butter'].includes(id)).map(({ id, unitCostMinor }) => ({ id: `day1-${id}`, ingredientId: id, count: 6, unitCostMinor }));
}

/** Whether the stock holds all of these at once; an ingredient listed twice is needed twice. */
export function hasIngredients(batches: readonly Batch[], required: readonly IngredientId[]): boolean {
  return required.every(id => batches.reduce((sum, batch) => batch.ingredientId === id ? sum + batch.count : sum, 0)
    >= required.filter(other => other === id).length);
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

/** Buys the whole basket or nothing: a new batch at the end of the FIFO and a ledger entry per line. */
export function buyStock(state: GameState, lines: readonly BasketLine[]): PurchaseEvent[] | PurchaseRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!lines.length) return 'empty-basket';
  const priced = lines.map(({ ingredientId, count }) => ({ ingredientId, count, unitCostMinor: ingredients.find(({ id }) => id === ingredientId)?.unitCostMinor }));
  if (new Set(lines.map(line => line.ingredientId)).size !== lines.length ||
      priced.some(({ count, unitCostMinor }) => unitCostMinor === undefined || !Number.isInteger(count) || count < 1 || count > MAX_LINE_COUNT)) return 'bad-basket';
  const totalMinor = priced.reduce((sum, { count, unitCostMinor }) => sum + count * unitCostMinor!, 0);
  if (totalMinor > state.cashMinor) return 'not-enough-money';
  for (const { ingredientId, count, unitCostMinor } of priced) {
    // The ledger entry's number makes the ID unique: days never repeat.
    const id = `buy-${state.day}-${state.ledger.entries.length + 1}`;
    state.batches.push({ id, ingredientId, count, unitCostMinor: unitCostMinor! });
    post(state, 'purchase', count * unitCostMinor!, id);
  }
  return [{ type: 'STOCK_BOUGHT', totalMinor }];
}
