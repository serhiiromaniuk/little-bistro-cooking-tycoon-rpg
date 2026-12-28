import { items, type Item } from '../content/items.ts';
import { allDishes, dishes, findDish } from '../content/dishes.ts';
import { dishOf } from './lab.ts';
import { gainXp, type GrowthEvent } from './growth.ts';
import { CHOP_ID } from './recipes.ts';
import { workOf } from './tasks.ts';
import { post } from './ledger.ts';
import { emptyDishwasher } from './wares.ts';
import { CONTAINERS_ID, EMERGENCY_DISHES, holdsSupplies } from './stock.ts';
import type { GameState } from './state.ts';

/**
 * The recipes Lev knows: his own, each from the night before its day (TR §3.3 «T22 recipes»), and
 * those of the books that are owned, and the family book's, which stay when the base book is sold.
 */
export function knownDishes({ day, phase, items: owned, lab }: Pick<GameState, 'day' | 'phase' | 'items' | 'lab'>) {
  return allDishes.filter(({ id, base, book, fromDay }) => base ? lab.book.some(entry => entry.variantId === id)
    : book ? owned.includes(book) : fromDay <= (phase === 'night' ? day + 1 : day))
    .map(dish => dishOf(lab.book, dish.id)!);
}

export type ItemRejection = 'wrong-phase' | 'skill-locked' | 'unknown-item' | 'already-owned' | 'not-owned' | 'item-busy' | 'fitted' | 'not-enough-money' | 'empty-menu' | 'emergency-menu' | 'unknown-dish' | 'duplicate-dish' | 'invalid-price';
export type ItemEvent = GrowthEvent | { type: 'ITEM_BOUGHT' | 'ITEM_SOLD'; itemId: string; priceMinor: number } | { type: 'MENU_SET'; dishIds: string[] } | { type: 'PRICE_SET'; dishId: string; priceMinor: number };

/** A chop left half done keeps its share of the work when a knife makes it more or less. */
function changeEquipment(state: GameState, owned: string[]): void {
  const chopWork = workOf(CHOP_ID, state.items);
  state.items = owned;
  for (const { task } of state.characters) {
    if (task?.operationId !== CHOP_ID) continue;
    const share = (done: number) => Math.floor(done * workOf(CHOP_ID, owned) / chopWork);
    task.progress = share(task.progress);
    task.boosted = share(task.boosted);
  }
}

/** What the shop gives back for equipment (GDD §7, TUNE). */
export const resalePrice = ({ priceMinor }: Item) => Math.floor(priceMinor / 2);

/** Why this equipment cannot go just now; null when it can. */
export function saleBlock({ items: owned, menu, dishwasher, preps, fitted }: Pick<GameState, 'items' | 'menu' | 'dishwasher' | 'preps'> & Partial<Pick<GameState, 'fitted'>>, itemId: string): 'not-owned' | 'item-busy' | 'fitted' | 'empty-menu' | null {
  if (!owned.includes(itemId)) return 'not-owned';
  if ((itemId === 'dishwasher' && dishwasher?.remaining) || (itemId === CONTAINERS_ID && preps.length)) return 'item-busy';
  // What is screwed onto it has to come off first.
  if ((itemId === 'dishwasher' && fitted?.dishwasher) || (itemId === 'second-burner' && fitted?.stove2)) return 'fitted';
  // A book takes its recipes with it, and the menu cannot be left empty.
  return menu.every(id => findDish(id)!.book === itemId) ? 'empty-menu' : null;
}

export function sellItem(state: GameState, itemId: string): ItemEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const item = items.find(item => item.id === itemId);
  if (!item) return 'unknown-item';
  const blocked = saleBlock(state, itemId) ?? (itemId === 'second-burner' && state.stations.stove2 ? 'item-busy' : null);
  if (blocked) return blocked;
  const priceMinor = resalePrice(item);
  post(state, 'resale', priceMinor, itemId);
  if (itemId === 'dishwasher') emptyDishwasher(state);
  changeEquipment(state, state.items.filter(id => id !== itemId));
  if (!state.soldItems.includes(itemId)) state.soldItems.push(itemId);
  // Its recipes have had their card, whether or not it was answered: buying it back brings none.
  for (const { id, book } of dishes) {
    if (book !== itemId) continue;
    for (const list of [state.newRecipes.announced, state.newRecipes.seen]) if (!list.includes(id)) list.push(id);
  }
  state.menu = state.menu.filter(id => findDish(id)!.book !== itemId);
  if (itemId === 'chalkboard') state.stopList = [];
  state.stopList = state.stopList.filter(id => state.menu.includes(id));
  return [{ type: 'ITEM_SOLD', itemId, priceMinor }];
}

export function buyItem(state: GameState, itemId: string): ItemEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const item = items.find(item => item.id === itemId);
  if (!item) return 'unknown-item';
  if (item.requires && !state.skills.includes(item.requires)) return 'skill-locked';
  if (state.items.includes(itemId)) return 'already-owned';
  if (state.cashMinor < item.priceMinor) return 'not-enough-money';
  if (!post(state, 'equipment', item.priceMinor, itemId)) return 'not-enough-money';
  changeEquipment(state, [...state.items, itemId]);
  // A book teaches its recipes the first time; buying it back teaches nothing new.
  const taught = state.soldItems.includes(itemId) ? 0 : dishes.filter(dish => dish.book === itemId).length;
  const growth = taught ? gainXp(state, 'hero-1', 25 * taught) : [];
  return [{ type: 'ITEM_BOUGHT', itemId, priceMinor: item.priceMinor }, ...growth];
}

export function setMenu(state: GameState, dishIds: string[]): ItemEvent[] | ItemRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!dishIds.length) return 'empty-menu';
  if (dishIds.some(id => !knownDishes(state).some(dish => dish.id === id))) return 'unknown-dish';
  if (new Set(dishIds).size !== dishIds.length) return 'duplicate-dish';
  // Free supplies are only good for what they were given for.
  if (holdsSupplies(state.batches) && EMERGENCY_DISHES.some(id => !dishIds.includes(id))) return 'emergency-menu';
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
