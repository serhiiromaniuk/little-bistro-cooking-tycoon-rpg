import { substitutes, type Substitute } from '../content/substitutes.ts';
import type { Dish } from '../content/dishes.ts';
import type { IngredientId } from '../content/ingredients.ts';
import type { Batch } from './stock.ts';

export interface SubstitutedRecipe {
  /** One entry per unit, suitable for consumeIngredients. */
  ingredients: IngredientId[];
  swaps: Substitute[];
  /** Total quality points lost across all swapped units. */
  loss: number;
}

/** Quote one portion from usable, unreserved batches without changing either input. */
export function recipeFor(dish: Pick<Dish, 'ingredients'>, batches: readonly Batch[]): SubstitutedRecipe | null {
  const left = new Map<IngredientId, number>();
  for (const { ingredientId, count } of batches) left.set(ingredientId, (left.get(ingredientId) ?? 0) + count);
  const taken: IngredientId[] = [];
  const missing: IngredientId[] = [];
  // Reserve all original ingredients first, including those later in the recipe.
  for (const id of dish.ingredients) {
    if ((left.get(id) ?? 0) > 0) {
      left.set(id, left.get(id)! - 1);
      taken.push(id);
    } else missing.push(id);
  }
  const swaps: Substitute[] = [];
  const fill = (index: number): boolean => {
    if (index === missing.length) return true;
    for (const swap of substitutes) {
      if (swap.ingredient !== missing[index] || (left.get(swap.replacement) ?? 0) < 1) continue;
      left.set(swap.replacement, left.get(swap.replacement)! - 1);
      swaps.push(swap);
      if (fill(index + 1)) return true;
      swaps.pop();
      left.set(swap.replacement, left.get(swap.replacement)! + 1);
    }
    return false;
  };
  if (!fill(0)) return null;
  return { ingredients: [...taken, ...swaps.map(swap => swap.replacement)], swaps, loss: swaps.reduce((sum, swap) => sum + swap.loss, 0) };
}
