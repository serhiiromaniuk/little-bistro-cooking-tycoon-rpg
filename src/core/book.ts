import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import type { GameState } from './state.ts';
import { gainXp, type GrowthEvent } from './growth.ts';

export interface Book { visits: Partial<Record<GuestTypeId, number>>; facts: Record<string, { count: number; day: number }> }
export const startBook = (): Book => ({ visits: {}, facts: {} });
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
