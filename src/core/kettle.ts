import { STOVE_SLOTS } from '../content/layout.ts';
import { findDish } from '../content/dishes.ts';
import { workingStoves } from './breakdowns.ts';
import type { Food, GameState } from './state.ts';

/** A kettle returns only when its tea is poured, regardless of where it waits. */
export function kettleAvailable(state: GameState): boolean {
  const foods: (Food | null | undefined)[] = [state.aside,
    ...STOVE_SLOTS.map(slot => state.stations[slot]?.food),
    ...[...state.characters, ...state.staff].map(holder => holder.carrying)];
  const busy = foods.filter(food => food?.dishId === 'tea' && food.stepsDone < findDish('tea')!.steps.length).length;
  return busy < workingStoves(state).length;
}
