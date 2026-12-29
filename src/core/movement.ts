// Walks and standing places (TR §3.3). A walk is plain saved data that ticks advance.
// The last cell of a walk is the reservation: it belongs to that person from the moment they set out,
// so no two people ever stand in one cell. People on the way never block each other.
import { heroRoles, isShared, RACK_ENTRY_ID } from '../content/heroes.ts';
import { inArea, startLayout, type Cell, type ZoneId } from '../content/layout.ts';
import { findWorker } from '../content/staff.ts';
import { cellKey } from './paths.ts';
import { isTable, roomOf } from './room.ts';
import { isInstalled, worksAt, type CharacterState, type GameState, type Walk, type WorkerState } from './state.ts';

/** TUNE: one cell in 0.3 s. */
export const TICKS_PER_CELL = 3;

export type WalkRejection = 'unknown-target' | 'other-hero' | 'target-reserved' | 'already-walking' | 'unreachable';

/** Who walks by targets: a hero or somebody of the staff. Guests have routes of their own. */
type Person = CharacterState | WorkerState;

/**
 * The hero or worker whose walk or task holds the target. Nobody holds the pass or the rack: only
 * the cells before them are taken, one by one.
 */
export function ownerOf(state: GameState, targetId: string): Person | undefined {
  if (isShared(targetId)) return undefined;
  return [...state.characters, ...state.staff].find(({ walk, task }) => walk?.targetId === targetId || task?.targetId === targetId);
}

/** Heroes and the staff on the shift; whoever is off it is not in the room. */
const peopleIn = (state: GameState): Person[] => [...state.characters, ...state.staff.filter(({ works }) => works)];
/** Whoever is leaving only passes through the door, so they stand nowhere. */
const guestsIn = (state: GameState) => state.guests.filter(({ phase }) => phase !== 'leaving');

/** The cell a person stands in, or will. */
export const spotOf = ({ cell, path }: { cell: Cell; path: readonly Cell[] }): Cell => path.at(-1) ?? cell;
const placeOf = ({ cell, walk }: Person): Cell => spotOf({ cell, path: walk?.path ?? [] });
export const zoneOf = (person: Person): ZoneId | undefined => 'xp' in person ? findWorker(person.id)!.zone : heroRoles[person.id].zone;

const isWaiting = ({ walk }: Person) => walk?.since !== undefined;
/** Standing at the target for what has not come yet: the walk stays, and holds the place (TR §3.3). */
export const isAwaiting = ({ path, since }: Walk) => !path.length && since === undefined;
/** Somebody with nothing to do here, or who is only waiting for another place, makes room. */
const makesRoom = (person: Person) => isWaiting(person) || (!person.task && !person.walk?.targetId);

export const HATCH_CELL: Cell = startLayout.entries.find(({ id }) => id === RACK_ENTRY_ID)!.anchors.find(cell => inArea(startLayout, 'dining', cell))!;
const holdsRack = (guest: GameState['guests'][number]) => guest.phase === 'to-desk' && guest.ware !== null;

/** The cells that somebody other than `person` stands in or is heading for. */
export function takenSpots(state: GameState, person?: object): Set<string> {
  return new Set([
    ...peopleIn(state).filter(other => other !== person).map(other => cellKey(placeOf(other))),
    ...guestsIn(state).filter(other => other !== person).map(other => cellKey(spotOf(other))),
    ...guestsIn(state).filter(other => other !== person && holdsRack(other)).map(() => cellKey(HATCH_CELL)),
  ]);
}

/** Whether everybody has a cell of their own to stand in, which holds after every tick and command. */
export const standApart = (state: GameState): boolean => {
  const spots = [...peopleIn(state).map(person => [cellKey(placeOf(person))]),
    ...guestsIn(state).map(guest => [...new Set([cellKey(spotOf(guest)), ...(holdsRack(guest) ? [cellKey(HATCH_CELL)] : [])])])].flat();
  return new Set(spots).size === spots.length;
};

/** The cells heroes and staff stand in right now. */
export const standingPeople = (state: GameState): Set<string> =>
  new Set(peopleIn(state).filter(({ walk }) => !walk?.path.length).map(({ cell }) => cellKey(cell)));

/** The cells anybody stands in right now, guests too. */
export function standingCells(state: GameState): Set<string> {
  return new Set([
    ...standingPeople(state),
    ...guestsIn(state).filter(({ path }) => !path.length).map(({ cell }) => cellKey(cell)),
  ]);
}

/** How many of the people standing about a route passes through; its end is the walker's own. */
const crossings = (path: readonly Cell[], standing: ReadonlySet<string>) =>
  path.slice(0, -1).filter(cell => standing.has(cellKey(cell))).length;

/**
 * The shortest route round everybody who stands, or through them when there is no other. Both ends are
 * included. Whoever is in `firm` is gone round even where others have to be passed.
 */
export function routeRound(state: GameState, from: Cell, to: Cell, within?: ZoneId, standing: ReadonlySet<string> = standingCells(state), firm?: ReadonlySet<string>): Cell[] | null {
  const { paths } = roomOf(state);
  const plain = paths.findPath(from, to, within);
  if (!plain || !crossings(plain.slice(1), standing)) return plain;
  return paths.findPath(from, to, within, standing) ?? (firm && paths.findPath(from, to, within, firm)) ?? plain;
}

/**
 * Looks at the rest of a route again, since a place may have been taken or left on it. A begun step is
 * always finished, and only a better route replaces the old one. `plan` includes both ends. Passing
 * one of `firm` is worse than passing any number of the others.
 */
export function recheckRoute(walker: { cell: Cell; path: Cell[]; stepTicks: number }, standing: ReadonlySet<string>, plan: (from: Cell, to: Cell) => Cell[] | null, firm?: ReadonlySet<string>): Cell[] {
  const cost = (way: readonly Cell[]) => crossings(way, standing) + (firm ? 100 * crossings(way, firm) : 0);
  const { cell, path, stepTicks } = walker;
  const begun = stepTicks > 0 ? path.slice(0, 1) : [];
  const from = begun[0] ?? cell, rest = path.slice(begun.length), to = rest.at(-1);
  if (!to) return path;
  const met = cost(rest);
  if (!met && rest.length <= Math.abs(to.x - from.x) + Math.abs(to.y - from.y)) return path;
  const next = plan(from, to)?.slice(1);
  if (!next?.length) return path;
  const meets = cost(next);
  return meets < met || (meets === met && next.length < rest.length) ? [...begun, ...next] : path;
}

/** Where a person can turn: the end of a begun step, or their cell. */
const begunStep = ({ walk }: Person): Cell[] => walk && walk.stepTicks > 0 ? [walk.path[0]!] : [];

/**
 * The way to where a person can stand and be in nobody's way: right here if the cell is nobody's, or
 * else the nearest one, away from stations if possible. Guests' cells are never used.
 */
function wayToRest(state: GameState, person: Person, forbidden?: Cell): Cell[] {
  const { layout, paths } = roomOf(state);
  const { door, queue, desk, deskNext, aisle } = layout.guestCells;
  const taken = takenSpots(state, person);
  if (forbidden) taken.add(cellKey(forbidden));
  for (const cell of [door, ...queue, desk, ...deskNext, ...aisle]) taken.add(cellKey(cell));
  const begun = begunStep(person), from = begun[0] ?? person.cell;
  if (!taken.has(cellKey(from))) return begun;
  const stations = new Set(layout.entries.flatMap(({ anchors }) => anchors.map(cellKey)));
  const nobodys = (cell: Cell) => !taken.has(cellKey(cell));
  const way = paths.pathToNearest(from, cell => nobodys(cell) && !stations.has(cellKey(cell)), zoneOf(person))
    ?? paths.pathToNearest(from, nobodys, zoneOf(person)) ?? [from];
  return [...begun, ...way.slice(1)];
}

/** Ends what a person was walking to; they stop at once if they may stand there. */
function rest(state: GameState, person: Person, forbidden?: Cell): void {
  const path = wayToRest(state, person, forbidden);
  person.walk = path.length ? { targetId: null, path, stepTicks: person.walk?.stepTicks ?? 0 } : null;
}

/** Claim the hall rack for a returning guest, moving an idle person aside if needed. */
export function freeRackForGuest(state: GameState, guest: GameState['guests'][number]): boolean {
  const key = cellKey(HATCH_CELL);
  if (!takenSpots(state, guest).has(key)) return true;
  const occupant = peopleIn(state).find(person => cellKey(placeOf(person)) === key);
  if (!occupant || !makesRoom(occupant)) return false;
  if (occupant.walk?.since !== undefined) return false;
  rest(state, occupant, HATCH_CELL);
  return !takenSpots(state, guest).has(key);
}

/**
 * Whether these cells lead from one to another past everybody who stands. Heroes and staff who only
 * stand about on the way step aside first.
 */
export function makeWay(state: GameState, from: Cell, to: Cell, over: readonly Cell[]): boolean {
  const { paths } = roomOf(state);
  const open = () => {
    const standing = standingCells(state);
    return new Set(over.map(cellKey).filter(cell => !standing.has(cell)));
  };
  if (paths.pathOver(from, to, open())) return true;
  const idle = peopleIn(state).filter(({ walk, task }) => !walk && !task);
  const without = open();
  for (const { cell } of idle) if (over.some(one => cellKey(one) === cellKey(cell))) without.add(cellKey(cell));
  const way = paths.pathOver(from, to, without);
  if (!way) return false;
  const on = new Set(way.map(cellKey));
  for (const person of idle) if (on.has(cellKey(person.cell))) rest(state, person);
  return paths.pathOver(from, to, open()) !== null;
}

/**
 * Sends a person to a target, reserving the nearest cell it is used from. A cell held by somebody idle
 * is freed for them. If all are held, they wait where they are and try again on every tick, and whoever
 * has waited longest goes first. A begun step is finished first, so nobody jumps. Without a walk
 * afterwards they stand there already. Returns false, changing nothing, when there is no way.
 */
export function setOut(state: GameState, person: Person, targetId: string): boolean {
  const { paths } = roomOf(state);
  const zone = zoneOf(person);
  const begun = begunStep(person), from = begun[0] ?? person.cell;
  const standing = standingCells(state);
  const ways = paths.anchorsOf(targetId, from, zone).flatMap(cell => {
    const route = routeRound(state, from, cell, zone, standing);
    return route ? [{ key: cellKey(cell), route }] : [];
  }).sort((a, b) => a.route.length - b.route.length);
  if (!ways.length) return false;

  const again = person.walk?.targetId === targetId ? person.walk : null;
  const people = peopleIn(state), since = again?.since ?? Infinity;
  /** Cells somebody else has waited for longer. */
  const promised = new Set(people.flatMap(other => {
    const theirs = other.walk?.since;
    if (other === person || theirs === undefined || theirs > since || (theirs === since && people.indexOf(other) > people.indexOf(person))) return [];
    return paths.anchorsOf(other.walk!.targetId!, other.cell, zoneOf(other)).map(cellKey);
  }));
  const taken = takenSpots(state, person);
  const holder = (key: string) => people.find(other => other !== person && cellKey(placeOf(other)) === key);
  const open = ways.filter(({ key }) => !promised.has(key));
  const way = open.find(({ key }) => !taken.has(key)) ?? open.find(({ key }) => { const other = holder(key); return other && makesRoom(other); });

  const stepTicks = person.walk?.stepTicks ?? 0;
  const kept = { ...(again?.back && { back: again.back }), ...(again?.bin && { bin: again.bin }) };
  if (!way) {
    person.walk = { targetId, path: wayToRest(state, person), stepTicks, ...kept, since: again?.since ?? state.tick };
    return true;
  }
  const other = holder(way.key);
  const path = [...begun, ...way.route.slice(1)];
  person.walk = path.length ? { targetId, path, stepTicks, ...kept } : null;
  // Somebody waiting may want the very place that has just been left. Whoever has a cell to go to is
  // asked no more, so this ends.
  if (other) {
    if (isWaiting(other)) setOut(state, other, other.walk!.targetId!);
    else rest(state, other);
  }
  return true;
}

/**
 * Sends a hero to a target, replacing any current walk in one change. Returns whether anything
 * changed, or why nothing did.
 */
export function orderWalk(state: GameState, character: CharacterState, targetId: string): boolean | WalkRejection {
  if (!isInstalled(state, targetId)) return 'unknown-target';
  if (!worksAt(character.id, targetId)) return 'other-hero';
  const owner = ownerOf(state, targetId);
  if (owner && owner !== character && !isTable(targetId)) return 'target-reserved';
  // Another tap on what is being awaited changes nothing.
  if (character.walk?.targetId === targetId) return isAwaiting(character.walk) ? false : 'already-walking';
  // A hero who has the target for a task without walking there is already at work on it.
  if (character.task?.targetId === targetId) return false;
  const walked = character.walk !== null;
  if (!setOut(state, character, targetId)) return 'unreachable';
  // Already standing where the target is used: there was nothing to walk or reserve.
  return walked || character.walk !== null;
}

/** Releases the reserved cell and target and returns the target's ID, or null if there was none. */
export function cancelWalk(state: GameState, person: Person): string | null {
  const targetId = person.walk?.targetId ?? null;
  if (targetId !== null) rest(state, person);
  return targetId;
}

/** Puts everybody straight where they were going to stand, for a room whose time has stopped. */
export function endWalks(state: GameState): void {
  for (const person of [...state.characters, ...state.staff]) {
    person.cell = placeOf(person);
    person.walk = null;
  }
}

/** Lets those who wait try again, and moves everyone who is walking by one tick. */
export function advanceWalks(state: GameState): void {
  const people = [...state.characters, ...state.staff];
  const waiting = people.filter(isWaiting);
  if (waiting.length > 1) waiting.sort((a, b) => a.walk!.since! - b.walk!.since!);
  // One of them may have been let through by another's turn.
  for (const person of waiting) if (isWaiting(person)) setOut(state, person, person.walk!.targetId!);
  for (const person of people) {
    const { walk } = person;
    if (!walk?.path.length) continue;
    walk.stepTicks += 1;
    if (walk.stepTicks < TICKS_PER_CELL) continue;
    person.cell = walk.path.shift()!;
    walk.stepTicks = 0;
    if (walk.path.length === 0 && walk.since === undefined) person.walk = null;
  }
}
