import { STOVE_SLOTS } from '../content/layout.ts';
import { findDish } from '../content/dishes.ts';
import { workingStoves } from './breakdowns.ts';
import type { Food, GameState } from './state.ts';

/** A kettle returns only when its tea is poured, regardless of where it waits. */
function kettlesAway(state: GameState): number {
  const foods: (Food | null | undefined)[] = [state.aside,
    ...STOVE_SLOTS.map(slot => state.stations[slot]?.food),
    ...[...state.characters, ...state.staff].map(holder => holder.carrying)];
  return foods.filter(food => food?.dishId === 'tea' && food.stepsDone < findDish('tea')!.steps.length).length;
}

export const kettleAvailable = (state: GameState): boolean => kettlesAway(state) < workingStoves(state).length;

/** The kettles standing in the tea corner: one comes with each burner. */
export const kettlesAtHome = (state: GameState): number =>
  Math.max(0, (state.items.includes('second-burner') ? 2 : 1) - kettlesAway(state));
