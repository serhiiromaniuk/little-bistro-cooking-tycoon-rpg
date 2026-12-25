import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import type { Order } from './orders.ts';
import type { Guest } from './guests.ts';
import type { GameState } from './state.ts';
import { gainXp, type GrowthEvent } from './growth.ts';

export interface BookVisit { id: string; type: GuestTypeId; day: number; dishId: string; priceMinor: number; budgetMinor: number; orderedTick: number; servedTick: number | null }
export interface Book { visits: Partial<Record<GuestTypeId, number>>; facts: Record<string, { count: number; day: number }>; orders: BookVisit[] }
export const startBook = (): Book => ({ visits: {}, facts: {}, orders: [] });
export const factIds = guestTypes.flatMap(type => [`${type.id}:returns`, `${type.id}:leaves`, ...type.likes.map(tag => `${type.id}:${tag}`)]);
export function observe(state: GameState, id: string): GrowthEvent[] {
  if (!state.skills.includes('D01') || !factIds.includes(id)) return [];
  const fact = state.book.facts[id];
  if (fact) { fact.count++; return []; }
  state.book.facts[id] = { count: 1, day: state.day };
  return gainXp(state, 'hero-2', 10);
}
export function typical(book: Book, id: string): boolean {
  const fact = book.facts[id];
  if (!fact || fact.count < 3) return false;
  const [type, kind] = id.split(':');
  return kind !== 'returns' && kind !== 'leaves' || fact.count > (book.facts[`${type}:${kind === 'returns' ? 'leaves' : 'returns'}`]?.count ?? 0);
}

/** The book records orders at the time they are taken; only delivery can mark one fast. */
export function recordOrder(state: GameState, guest: Guest, order: Order): void {
  if (!state.skills.includes('D01') || state.book.orders.some(visit => visit.id === order.id)) return;
  state.book.orders.push({ id: order.id, type: guest.type, day: state.day, dishId: order.dishId, priceMinor: order.priceMinor, budgetMinor: guest.budgetMinor, orderedTick: state.tick, servedTick: null });
}
export function recordDelivery(state: GameState, order: Order): void {
  const visit = state.book.orders.find(item => item.id === order.id);
  if (visit && visit.servedTick === null) visit.servedTick = state.tick;
}

export const isCheapVisit = (visit: BookVisit): boolean => visit.priceMinor * 2 <= visit.budgetMinor;
export const isFastVisit = (visit: BookVisit): boolean => visit.servedTick !== null && visit.servedTick - visit.orderedTick <= 300;
