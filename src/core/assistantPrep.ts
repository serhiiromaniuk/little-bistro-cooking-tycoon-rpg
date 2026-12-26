// Planning for the kitchen assistant; the caller must recheck when work begins.
import { findDish } from '../content/dishes.ts';
import { freeUnits } from './orders.ts';
import { CONTAINERS_ID, PREP_PLACES, preparedPortions } from './stock.ts';
import { takeRecipe } from './substitutes.ts';
import type { GameState } from './state.ts';

/** Portions that can be cut without taking stock promised to any waiting order or task. */
export function assistantPrepCount(state: GameState, dishId: string, target: number): number {
  const dish = findDish(dishId);
  if (!dish || dish.steps[0] !== 'chop' || !state.menu.includes(dishId)
    || !state.items.includes(CONTAINERS_ID) || !Number.isInteger(target) || target < 1) return 0;
  const present = state.preps.filter(prep => prep.dishId === dishId)
    .reduce((sum, prep) => sum + prep.costsMinor.length, 0);
  const limit = Math.max(0, Math.min(target - present, PREP_PLACES - preparedPortions(state.preps)));
  const free = freeUnits(state);
  let count = 0;
  // Nobody waits for these yet, so they are cut from originals and never from substitutes.
  while (count < limit && takeRecipe(free, dish.ingredients, false)) count += 1;
  return count;
}
