import { dishes } from '../content/dishes.ts';
import { canOrder } from './orders.ts';
import type { GameState } from './state.ts';

/** A snapshot, deliberately unchanged until the board is written again. */
export function writeBoard(state: GameState): void {
  state.stopList = dishes.filter(dish => state.menu.includes(dish.id) && !canOrder(state, dish)).map(dish => dish.id);
}
