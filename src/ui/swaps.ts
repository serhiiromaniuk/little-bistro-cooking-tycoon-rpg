// How a substitute (F06) is shown in a ticket and in the prep quote.
import { ingredients, type IngredientId } from '../content/ingredients';
import { lossOf, swapsOf } from '../core/substitutes';

const nameOf = (id: IngredientId) => ingredients.find(item => item.id === id)!.name.toLocaleLowerCase('uk-UA');
const arrow = (id: IngredientId) => `${nameOf(id)} → ${nameOf(swapsOf([id])[0]!.replacement)}`;

/** One dish: what is replaced by what, and the quality it loses in all. */
export function swapText(swapped: readonly IngredientId[]): string {
  return `${swapped.map(arrow).join(', ')} · якість −${lossOf(swapped)}`;
}

/** Portions cut together: each swap once, with how many portions it is in and what each of those loses. */
export function portionSwapTexts(portions: readonly (readonly IngredientId[])[]): string[] {
  const all = portions.flat();
  return [...new Set(all)].map(id => `${arrow(id)}: порцій ${all.filter(other => other === id).length}, якість −${lossOf([id])}`);
}
