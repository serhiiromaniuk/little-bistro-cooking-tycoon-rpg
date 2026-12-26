// F06 (TR §3.3 «T29 substitutes»): which units a portion takes, its originals first. Every reader and
// consumer of stock goes through here, so a reservation, a quote and the pot name the same units.
import { substitutes, type Substitute } from '../content/substitutes.ts';
import type { Dish } from '../content/dishes.ts';
import type { IngredientId } from '../content/ingredients.ts';
import type { Batch } from './stock.ts';

export const SUBSTITUTES_SKILL = 'F06';

export interface SubstitutedRecipe {
  /** One entry per unit, suitable for consumeIngredients. */
  ingredients: IngredientId[];
  swaps: Substitute[];
  /** Total quality points lost across all swapped units. */
  loss: number;
}

export type Units = Map<IngredientId, number>;

export function unitsOf(batches: readonly Batch[]): Units {
  const units: Units = new Map();
  for (const { ingredientId, count } of batches) units.set(ingredientId, (units.get(ingredientId) ?? 0) + count);
  return units;
}

/** What a portion with these swapped ingredients lost. One swap per ingredient is in the content. */
export const swapsOf = (swapped: readonly IngredientId[] = []): Substitute[] =>
  swapped.map(id => substitutes.find(swap => swap.ingredient === id)!);
export const lossOf = (swapped?: readonly IngredientId[]): number => swapsOf(swapped).reduce((sum, { loss }) => sum + loss, 0);

/**
 * Takes one portion out of the free units: every original first, then with F06 a substitute for each
 * one missing. Null, with nothing taken, when it cannot be made.
 */
export function takeRecipe(left: Units, ingredients: readonly IngredientId[], substitute: boolean): SubstitutedRecipe | null {
  const taken: IngredientId[] = [];
  const missing: IngredientId[] = [];
  const move = (id: IngredientId, by: number) => left.set(id, (left.get(id) ?? 0) + by);
  // Reserve all original ingredients first, including those later in the recipe.
  for (const id of ingredients) {
    if ((left.get(id) ?? 0) > 0) {
      move(id, -1);
      taken.push(id);
    } else missing.push(id);
  }
  const swaps: Substitute[] = [];
  const fill = (index: number): boolean => {
    if (index === missing.length) return true;
    if (!substitute) return false;
    for (const swap of substitutes) {
      if (swap.ingredient !== missing[index] || (left.get(swap.replacement) ?? 0) < 1) continue;
      move(swap.replacement, -1);
      swaps.push(swap);
      if (fill(index + 1)) return true;
      swaps.pop();
      move(swap.replacement, 1);
    }
    return false;
  };
  if (!fill(0)) {
    for (const id of taken) move(id, 1);
    return null;
  }
  return { ingredients: [...taken, ...swaps.map(swap => swap.replacement)], swaps, loss: swaps.reduce((sum, swap) => sum + swap.loss, 0) };
}

/** Quote one portion from usable, unreserved batches without changing either input. */
export function recipeFor(dish: Pick<Dish, 'ingredients'>, batches: readonly Batch[]): SubstitutedRecipe | null {
  return takeRecipe(unitsOf(batches), dish.ingredients, true);
}
