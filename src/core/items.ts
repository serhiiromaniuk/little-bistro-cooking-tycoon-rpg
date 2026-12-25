import { items } from '../content/items.ts';
import { dishes } from '../content/dishes.ts';
import { gainXp, type GrowthEvent } from './growth.ts';
import { CHOP_ID } from './recipes.ts';
import { workOf } from './tasks.ts';
import { post } from './ledger.ts';
import type { GameState } from './state.ts';

/** The recipes in the book: each comes on the night before its day (TR §3.3 «T22 recipes»). */
export function knownDishes({ day, phase, items: owned }: Pick<GameState, 'day' | 'phase' | 'items'>) {
  return dishes.filter(({ id, fromDay }) => id === 'pancakes' ? owned.includes('breakfast-book') : fromDay <= (phase === 'night' ? day + 1 : day));
}

export type ItemRejection = 'wrong-phase' | 'skill-locked' | 'unknown-item' | 'already-owned' | 'not-enough-money' | 'empty-menu' | 'unknown-dish' | 'duplicate-dish' | 'invalid-price';
export type ItemEvent = GrowthEvent | { type: 'ITEM_BOUGHT'; itemId: string; priceMinor: number } | { type: 'MENU_SET'; dishIds: string[] } | { type: 'PRICE_SET'; dishId: string; priceMinor: number };

export function buyItem(state: GameState, itemId: string): ItemEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const item = items.find(item => item.id === itemId);
  if (!item) return 'unknown-item';
  if (item.requires && !state.skills.includes(item.requires)) return 'skill-locked';
  if (state.items.includes(itemId)) return 'already-owned';
  if (state.cashMinor < item.priceMinor) return 'not-enough-money';
  if (!post(state, 'equipment', item.priceMinor, itemId)) return 'not-enough-money';
  const chopWork = workOf(CHOP_ID, state.items);
  state.items.push(itemId);
  // A chop left half done keeps its share of the work, now that there is less of it.
  for (const { task } of state.characters) {
    if (task?.operationId !== CHOP_ID) continue;
    const share = (done: number) => Math.floor(done * workOf(CHOP_ID, state.items) / chopWork);
    task.progress = share(task.progress);
    task.boosted = share(task.boosted);
  }
  const growth = itemId === 'breakfast-book' ? gainXp(state, 'hero-1', 25) : [];
  return [{ type: 'ITEM_BOUGHT', itemId, priceMinor: item.priceMinor }, ...growth];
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

/** Whole hryvnias within 80–150% of the recommended price. */
export function validPrice(recommended: number, price: unknown): price is number {
  return typeof price === 'number' && Number.isSafeInteger(price) && price % 100 === 0 && price * 100 >= recommended * 80 && price * 100 <= recommended * 150;
}

export function setPrice(state: GameState, dishId: string, priceMinor: number): ItemEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const dish = knownDishes(state).find(dish => dish.id === dishId);
  if (!dish) return 'unknown-dish';
  if (!validPrice(dish.priceMinor, priceMinor)) return 'invalid-price';
  state.prices[dishId] = priceMinor;
  return [{ type: 'PRICE_SET', dishId, priceMinor }];
}
