import type { GuestTypeId } from './guests';

/** Resident guest atlases. The largest six plus two loads leave room for the lane and its moving sheet. */
export const LOOK_LIMIT = 6;

// The ordinary types have four looks each; a named person has one face. The position offsets the first visit of each type.
const varied: readonly GuestTypeId[] = ['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer'];

export function firstLook(type: GuestTypeId) {
  return varied.includes(type) ? `${type}-1` : type;
}

/** Guest IDs start at g1-1. The day and type rotate the four looks without consuming a draw. */
export function lookOf(type: GuestTypeId, id: string) {
  const offset = varied.indexOf(type);
  if (offset < 0) return type;
  const [day, visit] = id.slice(1).split('-').map(Number);
  return `${type}-${1 + (visit - 1 + day - 1 + offset) % 4}`;
}
