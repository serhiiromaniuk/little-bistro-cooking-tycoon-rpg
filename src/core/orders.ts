import { startLayout } from '../content/layout.ts';
import { leave, type GuestEvent } from './guests.ts';
import type { CharacterState, GameState } from './state.ts';

export interface Order { id: string; guestId: string; dishId: string; priceMinor: number }
export type OrderEvent =
  | { type: 'ORDER_TAKEN'; orderId: string; guestId: string; characterId: CharacterState['id'] }
  | { type: 'ACTION_SKIPPED'; characterId: CharacterState['id']; targetId: string; reason: 'nothing-to-serve' };

export function isTable(targetId: string): boolean { return Object.hasOwn(startLayout.guestCells.seats, targetId); }
export function useTable(state: GameState, hero: CharacterState, targetId: string): OrderEvent[] {
  const guest = state.guests.find(g => g.tableId === targetId && g.phase === 'ordering');
  if (!guest) return [{ type: 'ACTION_SKIPPED', characterId: hero.id, targetId, reason: 'nothing-to-serve' }];
  const order: Order = { id: guest.id, guestId: guest.id, dishId: 'fried-eggs', priceMinor: 7000 };
  state.orders.push(order);
  guest.phase = 'waiting-food';
  return [{ type: 'ORDER_TAKEN', orderId: order.id, guestId: guest.id, characterId: hero.id }];
}
export function refuseOrder(state: GameState, orderId: string): GuestEvent[] | 'unknown-order' {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return 'unknown-order';
  const guest = state.guests.find(g => g.id === order.guestId && g.phase === 'waiting-food');
  if (!guest) return 'unknown-order';
  state.orders = state.orders.filter(o => o !== order);
  const events: GuestEvent[] = [{ type: 'ORDER_DROPPED', orderId: order.id, guestId: guest.id }];
  leave(guest, 'refused', events);
  return events;
}
