import { STOVE_SLOTS } from '../content/layout.ts';
import { findDish } from '../content/dishes.ts';
import { isOut, workingStoves } from './breakdowns.ts';
import type { Food, GameState } from './state.ts';

/** A kettle returns only when its tea is poured, regardless of where it waits. */
function kettlesAway(state: GameState): number {
  const foods: (Food | null | undefined)[] = [state.aside,
    ...STOVE_SLOTS.map(slot => state.stations[slot]?.food),
    ...[...state.characters, ...state.staff].map(holder => holder.carrying)];
  return foods.filter(food => food?.dishId === 'tea' && food.stepsDone < findDish('tea')!.steps.length).length;
}

/** One comes with each burner. */
const kettlesOwned = (state: GameState): number => state.items.includes('second-burner') ? 2 : 1;

/** A kettle and a working burner for it: one left on a dead burner takes none of the working ones. */
export function kettleAvailable(state: GameState): boolean {
  const away = kettlesAway(state);
  const stuck = STOVE_SLOTS.filter(slot => state.stations[slot]?.food.dishId === 'tea' && isOut(state, slot)).length;
  return away < kettlesOwned(state) && away - stuck < workingStoves(state).length;
}

/** The kettles standing in the tea corner. */
export const kettlesAtHome = (state: GameState): number => Math.max(0, kettlesOwned(state) - kettlesAway(state));
