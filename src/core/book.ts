import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import type { Order } from './orders.ts';
import type { Guest } from './guests.ts';
import type { GameState } from './state.ts';
import { DISTRICT_FROM_DAY } from './district.ts';
import { gainXp, type GrowthEvent } from './growth.ts';

export interface BookVisit { id: string; type: GuestTypeId; day: number; dishId: string; priceMinor: number; budgetMinor: number; orderedTick: number; servedTick: number | null }
/** All the orders ever recorded for one guest type: how many of each dish, and how many were cheap or fast. */
export interface OrderTotals { dishes: Record<string, number>; cheap: number; fast: number }
export interface Book {
  visits: Partial<Record<GuestTypeId, number>>;
  facts: Record<string, { count: number; day: number }>;
  /** Individual orders of the current day and the 29 before it. */
  orders: BookVisit[];
  totals: Partial<Record<GuestTypeId, OrderTotals>>;
}
export const BOOK_DAYS = 30;
export const startBook = (): Book => ({ visits: {}, facts: {}, orders: [], totals: {} });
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
  const visit: BookVisit = { id: order.id, type: guest.type, day: state.day, dishId: order.dishId, priceMinor: order.priceMinor, budgetMinor: guest.budgetMinor, orderedTick: state.tick, servedTick: null };
  state.book.orders.push(visit);
  countOrder(state.book, visit);
}
export function recordDelivery(state: GameState, order: Order): void {
  const visit = state.book.orders.find(item => item.id === order.id);
  if (!visit || visit.servedTick !== null) return;
  visit.servedTick = state.tick;
  if (isFastVisit(visit)) state.book.totals[visit.type]!.fast++;
}

/** Adds one order to the lifetime totals, as far as it has come. */
export function countOrder(book: Book, visit: BookVisit): void {
  const totals = book.totals[visit.type] ??= { dishes: {}, cheap: 0, fast: 0 };
  totals.dishes[visit.dishId] = (totals.dishes[visit.dishId] ?? 0) + 1;
  if (isCheapVisit(visit)) totals.cheap++;
  if (isFastVisit(visit)) totals.fast++;
}

/** Drops the detail that is too old on `day`. The totals keep it. */
export function trimOrders(book: Book, day: number): void {
  book.orders = book.orders.filter(visit => visit.day > day - BOOK_DAYS);
}

export const isCheapVisit = (visit: BookVisit): boolean => visit.priceMinor * 2 <= visit.budgetMinor;
export const isFastVisit = (visit: BookVisit): boolean => visit.servedTick !== null && visit.servedTick - visit.orderedTick <= 300;

/** What Міра remembers of the regular (GDD §6), with or without the book: the usual dish, how loyal they are and the day they last came. */
export interface Regular { loyalty: number; favorite: string | null; lastDay: number | null }
export const MAX_LOYALTY = 5;
export const startRegular = (): Regular => ({ loyalty: 3, favorite: null, lastDay: null });
/** Days from one visit to the next. TUNE. */
const visitGap = (loyalty: number) => loyalty >= 3 ? 1 : loyalty >= 1 ? 2 : 4;
/** The first day, `from` or later, the regular comes. */
export const nextVisitDay = ({ loyalty, lastDay }: Regular, from: number): number =>
  Math.max(from, DISTRICT_FROM_DAY, lastDay === null ? from : lastDay + visitGap(loyalty));
/** A visit is judged by its review score. TUNE. */
export const loyaltyAfter = (loyalty: number, score: number): number =>
  Math.max(0, Math.min(MAX_LOYALTY, loyalty + (score >= 75 ? 1 : score < 55 ? -1 : 0)));
/** The usual is the first dish served, and gives way only once it has left the menu. */
export function keepUsual(state: GameState, dishId: string): void {
  const { favorite } = state.regular;
  if (favorite === null || !state.menu.includes(favorite)) state.regular.favorite = dishId;
}
