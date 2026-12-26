import { allDishes } from '../content/dishes.ts';
import { canOrder } from './orders.ts';
import type { GameState } from './state.ts';

export const AUTO_STOP_LIST = 'auto-stop-list';
/** Derive the automatic list from current stock, reservations, and spare food. */
export function stopListOf(state: GameState): string[] {
  return state.items.includes(AUTO_STOP_LIST)
    ? allDishes.filter(dish => state.menu.includes(dish.id) && !canOrder(state, dish)).map(dish => dish.id)
    : state.stopList;
}
export const hasBoard = (state: GameState): boolean => state.items.includes('chalkboard') || state.items.includes(AUTO_STOP_LIST);

/** A snapshot, deliberately unchanged until the board is written again. */
export function writeBoard(state: GameState): void {
  state.stopList = allDishes.filter(dish => state.menu.includes(dish.id) && !canOrder(state, dish)).map(dish => dish.id);
}
