import { items } from '../content/items.ts';
import { dishes } from '../content/dishes.ts';
import { post } from './ledger.ts';
import type { GameState } from './state.ts';

/** The recipes in the book: each comes on the night before its day (TR §3.3 «T22 recipes»). */
export function knownDishes({ day, phase }: Pick<GameState, 'day' | 'phase'>) {
  return dishes.filter(({ fromDay }) => fromDay <= (phase === 'night' ? day + 1 : day));
}

export type ItemRejection = 'wrong-phase' | 'unknown-item' | 'already-owned' | 'not-enough-money' | 'empty-menu' | 'unknown-dish' | 'duplicate-dish';
export type ItemEvent = { type: 'ITEM_BOUGHT'; itemId: string; priceMinor: number } | { type: 'MENU_SET'; dishIds: string[] };

export function buyItem(state: GameState, itemId: string): ItemEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const item = items.find(item => item.id === itemId);
  if (!item) return 'unknown-item';
  if (state.items.includes(itemId)) return 'already-owned';
  if (state.cashMinor < item.priceMinor) return 'not-enough-money';
  if (!post(state, 'equipment', item.priceMinor, itemId)) return 'not-enough-money';
  state.items.push(itemId);
  return [{ type: 'ITEM_BOUGHT', itemId, priceMinor: item.priceMinor }];
}

export function setMenu(state: GameState, dishIds: string[]): ItemEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!dishIds.length) return 'empty-menu';
  if (dishIds.some(id => !knownDishes(state).some(dish => dish.id === id))) return 'unknown-dish';
  if (new Set(dishIds).size !== dishIds.length) return 'duplicate-dish';
  state.menu = [...dishIds];
  // The board hangs until the morning, but it lists only dishes on the menu.
  state.stopList = state.stopList.filter(id => dishIds.includes(id));
  return [{ type: 'MENU_SET', dishIds: [...dishIds] }];
}
