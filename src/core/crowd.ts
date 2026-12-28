// Keeps routes round the people who stand about (docs/Playtest2.md §5).
import type { Cell } from '../content/layout.ts';
import { guestWay } from './guests.ts';
import { recheckRoute, routeRound, standingCells, standingPeople, zoneOf } from './movement.ts';
import type { GameState } from './state.ts';

/** Where each person stands, or -1 on the way: cheap enough to ask twice in every tick. */
function footing(state: GameState): number[] {
  const at: number[] = [];
  const note = ({ x, y }: Cell, path?: readonly Cell[]) => at.push(path?.length ? -1 : x * 100 + y);
  for (const { cell, walk } of state.characters) note(cell, walk?.path);
  for (const { cell, walk } of state.staff) note(cell, walk?.path);
  for (const { cell, path } of state.guests) note(cell, path);
  return at;
}

/** Runs a tick or a command. If it left a place taken or free, everybody on the way looks at their route again. */
export function withRoutes<T>(state: GameState, act: () => T): T {
  const before = footing(state);
  const result = act();
  const after = footing(state);
  if (after.length === before.length && after.every((at, i) => at === before[i])) return result;
  const standing = standingCells(state);
  for (const person of [...state.characters, ...state.staff]) {
    const { cell, walk } = person;
    if (walk) walk.path = recheckRoute({ cell, ...walk }, standing, (from, to) => routeRound(state, from, to, zoneOf(person), standing));
  }
  const people = standingPeople(state);
  for (const guest of state.guests) guest.path = recheckRoute(guest, standing, (from, to) => guestWay(state, guest, from, to, standing), people);
  return result;
}
