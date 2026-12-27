import type { GuestTypeId } from './guests';

// The position in this list offsets the first visit of each type.
const varied: readonly GuestTypeId[] = ['student', 'grandma', 'office'];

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
