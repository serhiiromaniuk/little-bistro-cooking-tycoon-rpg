// Planning for the kitchen assistant; the caller must recheck when work begins.
import { findDish } from '../content/dishes.ts';
import { reservedIngredients } from './orders.ts';
import { CONTAINERS_ID, hasIngredients, PREP_PLACES, preparedPortions } from './stock.ts';
import type { GameState } from './state.ts';

/** Portions that can be cut without taking stock promised to any waiting order or task. */
export function assistantPrepCount(state: GameState, dishId: string, target: number): number {
  const dish = findDish(dishId);
  if (!dish || dish.steps[0] !== 'chop' || !state.menu.includes(dishId)
    || !state.items.includes(CONTAINERS_ID) || !Number.isInteger(target) || target < 1) return 0;
  const present = state.preps.filter(prep => prep.dishId === dishId)
    .reduce((sum, prep) => sum + prep.costsMinor.length, 0);
  const limit = Math.max(0, Math.min(target - present, PREP_PLACES - preparedPortions(state.preps)));
  const reserved = reservedIngredients(state);
  let count = 0;
  while (count < limit && hasIngredients(state.batches, [...reserved, ...Array.from({ length: count + 1 }, () => dish.ingredients).flat()])) count += 1;
  return count;
}
