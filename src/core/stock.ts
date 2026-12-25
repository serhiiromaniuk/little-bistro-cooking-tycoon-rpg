import { ingredients, type IngredientId } from '../content/ingredients.ts';

/** Batches are ordered by arrival; counts and prices are integer units and minor currency. */
export interface Batch {
  id: string;
  ingredientId: IngredientId;
  count: number;
  unitCostMinor: number;
}

export function startingBatches(): Batch[] {
  return ingredients.map(({ id, unitCostMinor }) => ({ id: `day1-${id}`, ingredientId: id, count: 6, unitCostMinor }));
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
