// The dishes and their recipes (TR §3.3, T14; windows and prices from GDD §5). All numbers are TUNE.
// Node runs this file directly for validate:content, so keep it free of runtime imports.

/** `chop` is done at the board, `assemble` and `plate` at the counter, `heat` on the stove. */
export type Step = 'chop' | 'assemble' | 'heat' | 'plate';
export type Tag = 'light' | 'traditional' | 'hearty' | 'homely';
export type WareKind = 'plate' | 'cup';

import type { IngredientId } from './ingredients.ts';

export interface Dish {
  id: string;
  /** Shown to the player. */
  name: string;
  /** Grammatical gender of the name, for «готова» or «готовий». */
  gender: 'f' | 'm';
  /** In the order they are done. */
  steps: readonly Step[];
  priceMinor: number;
  ingredients: readonly IngredientId[];
  /** What it is served in. */
  ware: WareKind;
  tags: readonly Tag[];
  /** The first day it can be on the menu; it is offered the night before. */
  fromDay: number;
  /** Ticks on the stove before it is ready. */
  heatingTicks: number;
  /** Ticks it then stays at full doneness. */
  readyTicks: number;
  /** Ticks it then loses doneness. */
  overcookingTicks: number;
  /** Whether it is lost after that; otherwise it stays at the lowest doneness. A cold dish has no
   * heat step, and all of these are zero. */
  burns: boolean;
}

export const dishes: readonly Dish[] = [
  { id: 'tea', name: 'Чай', gender: 'm', steps: ['heat', 'plate'], priceMinor: 3000, ingredients: ['tea', 'water'], ware: 'cup', tags: ['light', 'traditional'], heatingTicks: 80, readyTicks: 200, overcookingTicks: 200, burns: false, fromDay: 1 },
  { id: 'toast', name: 'Тост із сиром', gender: 'm', steps: ['assemble', 'heat', 'plate'], priceMinor: 5500, ingredients: ['bread', 'cheese'], ware: 'plate', tags: ['hearty'], heatingTicks: 100, readyTicks: 80, overcookingTicks: 80, burns: true, fromDay: 1 },
  { id: 'fried-eggs', name: 'Яєчня', gender: 'f', steps: ['heat', 'plate'], priceMinor: 7000, ingredients: ['eggs', 'butter'], ware: 'plate', tags: ['homely', 'hearty'], heatingTicks: 120, readyTicks: 80, overcookingTicks: 80, burns: true, fromDay: 1 },
  { id: 'salad', name: 'Овочевий салат', gender: 'm', steps: ['chop', 'plate'], priceMinor: 7500, ingredients: ['tomato', 'cucumber', 'oil'], ware: 'plate', tags: ['light'], heatingTicks: 0, readyTicks: 0, overcookingTicks: 0, burns: false, fromDay: 2 },
];

export function findDish(id: string): Dish | undefined {
  return dishes.find((dish) => dish.id === id);
}

/** The word that agrees with the gender of a dish or a hero. */
export function agree(named: Pick<Dish, 'gender'>, feminine: string, masculine: string): string {
  return named.gender === 'f' ? feminine : masculine;
}
