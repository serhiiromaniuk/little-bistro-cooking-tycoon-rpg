// Plates and cups (TR §3.3 «T14 wares», «T55 ware»). Each piece is in exactly one place, and
// `wareCount` knows them all.
import { findDish, type WareKind } from '../content/dishes.ts';
import { heroRoles } from '../content/heroes.ts';
import { dishwasherBatch } from './modifications.ts';
import { isOut } from './breakdowns.ts';
import { ownerOf } from './movement.ts';
import { isPlated } from './recipes.ts';
import { isSpent } from './shift.ts';
import { HANDS_LOAD, WARE_SUPPLY, type CharacterState, type Food, type GameState } from './state.ts';

export const DISHWASHER_TICKS = 120;
/** Wares of one batch, before fittings. */
export const DISHWASHER_LOAD = 6;
export const WARE_KINDS: readonly WareKind[] = ['plate', 'cup'];

/** Loads the machine while Lev is working at the sink. */
export function startDishwasher(state: GameState): boolean {
  const cook = state.characters.find(hero => hero.id === 'hero-1')!;
  if (cook.task?.operationId !== 'wash' || cook.task.stage !== 'working' || !loadDishwasher(state)) return false;
  cook.task = null;
  return true;
}

/** Fills the dishwasher, if it is there, sound, free and there is something to wash. Whoever does it must be at the sink. */
export function loadDishwasher(state: GameState): boolean {
  // A batch already running finishes even if the machine then breaks.
  if (!state.items.includes('dishwasher') || isOut(state, 'dishwasher') || state.dishwasher || !nextAtSink(state)) return false;
  const { load, ticks } = dishwasherBatch(state.fitted, state.skills);
  const plate = Math.min(load, state.wares.plate.dirty);
  const cup = Math.min(load - plate, state.wares.cup.dirty);
  state.wares.plate.dirty -= plate;
  state.wares.cup.dirty -= cup;
  state.dishwasher = { plate, cup, remaining: ticks };
  return true;
}

export function advanceDishwasher(state: GameState): void {
  const batch = state.dishwasher;
  if (batch && batch.remaining > 0) batch.remaining--;
}

/** The dirty pieces of a kind that still need washing, at the sink or waiting on the rack. */
export const toWash = ({ wares, rack }: GameState, kind: WareKind): number => wares[kind].dirty + rack[kind];

/** Dirty pieces left at closing, including a batch that has not finished washing. */
export function dirtyWareCount(state: GameState): number {
  const batch = state.dishwasher;
  return WARE_KINDS.reduce((sum, kind) => sum + state.wares[kind].dirty + state.rack[kind]
    + (batch && batch.remaining > 0 ? batch[kind] : 0), 0)
    + Object.values(state.tableWares).filter(Boolean).length;
}

/** What is washed next, of what has been brought to the sink: plates first, unless the last clean cup is in use. */
export function nextAtSink({ wares }: GameState): WareKind | null {
  if (wares.cup.dirty && (!wares.cup.clean || !wares.plate.dirty)) return 'cup';
  return wares.plate.dirty ? 'plate' : null;
}

/** Lev washes one piece at the sink and stands it on the drainer. */
export function washAtSink(state: GameState): void {
  const kind = nextAtSink(state);
  if (!kind) return;
  state.wares[kind].dirty -= 1;
  state.drainer[kind] += 1;
}

export const hasWashedWare = ({ drainer }: GameState): boolean => drainer.plate + drainer.cup > 0;

/** Puts what stands on the drainer on the clean stacks. */
export function stackWare(state: GameState): void {
  for (const kind of WARE_KINDS) {
    state.wares[kind].clean += state.drainer[kind];
    state.drainer[kind] = 0;
  }
}

/**
 * Takes a finished batch out of the machine onto the drainer, where it waits to be stacked: the
 * machine can then be sold or refitted.
 */
export function emptyDishwasher(state: GameState): void {
  const batch = state.dishwasher;
  if (!batch || batch.remaining > 0) return;
  for (const kind of WARE_KINDS) state.drainer[kind] += batch[kind];
  state.dishwasher = null;
}

/** Puts a clean batch from the machine on the stacks. */
export function unloadDishwasher(state: GameState): void {
  const batch = state.dishwasher;
  if (!batch || batch.remaining > 0) return;
  state.wares.plate.clean += batch.plate;
  state.wares.cup.clean += batch.cup;
  state.dishwasher = null;
}

/** What is left of Lev's job at the sink: washing, which his full hands begin, then stacking, or nothing. */
export function sinkJob(state: GameState, hero: CharacterState): 'wash' | 'stack' | null {
  if (!hero.load && isSpent(state) && (hasWashedWare(state) || state.dishwasher?.remaining === 0)) return 'stack';
  if (hero.load || nextAtSink(state)) return 'wash';
  return hasWashedWare(state) || state.dishwasher?.remaining === 0 ? 'stack' : null;
}

export function wareOf(dishId: string): WareKind {
  return findDish(dishId)!.ware;
}

/** The pieces that are neither in the clean stacks nor dirty at the sink. */
export function waresInUse(state: GameState): Record<WareKind, number> {
  const used: Record<WareKind, number> = { plate: state.rack.plate + state.drainer.plate, cup: state.rack.cup + state.drainer.cup };
  const food: (Food | null)[] = [...state.pass, ...[...state.characters, ...state.staff].map(({ carrying }) => carrying)];
  for (const item of food) if (item && isPlated(item)) used[wareOf(item.dishId)] += 1;
  const pieces = [...state.guests.map(guest => guest.ware), ...Object.values(state.tableWares), ...[...state.characters, ...state.staff].flatMap(({ load }) => load ?? [])];
  for (const ware of pieces) if (ware) used[ware] += 1;
  if (state.dishwasher) { used.plate += state.dishwasher.plate; used.cup += state.dishwasher.cup; }
  return used;
}

/** Every piece in the house, wherever it is. */
export function wareCount(state: GameState): Record<WareKind, number> {
  const count = waresInUse(state);
  for (const kind of WARE_KINDS) count[kind] += state.wares[kind].clean + state.wares[kind].dirty;
  return count;
}

/** Whether no piece is lost, doubled or owed, which holds after every tick and command. */
export function waresWhole(state: GameState): boolean {
  const count = wareCount(state);
  return WARE_KINDS.every(kind => count[kind] === WARE_SUPPLY[kind] && state.wares[kind].clean >= 0 && state.wares[kind].dirty >= 0 && state.rack[kind] >= 0 && state.drainer[kind] >= 0);
}

/** A dirty piece put on the rack: a guest's, a carried one, or from food thrown away. */
export function putOnRack(state: GameState, kind: WareKind): void {
  state.rack[kind] += 1;
}

export type WareEvent = { type: 'WARE_TAKEN' | 'WARE_PUT'; characterId: CharacterState['id']; count: number };

/** Whether a hired hand holds the sink, so that nothing Lev brought there could be put down. */
export function sinkHeld(state: GameState, hero: CharacterState): boolean {
  const owner = ownerOf(state, 'sink');
  return !!owner && owner.id !== hero.id;
}

/**
 * Whether a tap on the rack has this hero take pieces off it, which only the kitchen side does, and
 * not while another holds the sink. Once spent, Lev with ware in his hands only puts it down: he can
 * start no washing.
 */
export const takesFromRack = (state: GameState, hero: CharacterState): boolean =>
  heroRoles[hero.id].zone === 'kitchen' && state.rack.plate + state.rack.cup > 0 && (hero.load?.length ?? 0) < HANDS_LOAD
  && !(hero.load && isSpent(state)) && !sinkHeld(state, hero);

/** Where Lev can next lay hands on a dirty or unstacked piece of this kind, or null. */
export function dirtyAt(state: GameState, kind: WareKind): 'sink' | 'rack' | null {
  const hero = state.characters.find(({ id }) => id === 'hero-1')!;
  const batch = state.dishwasher;
  if (hero.load?.includes(kind) || state.wares[kind].dirty || state.drainer[kind] || (batch?.remaining === 0 && batch[kind])) return 'sink';
  return state.rack[kind] ? 'rack' : null;
}

/**
 * What a hero does on arriving at the rack. Lev takes as many pieces as his hands still hold, cups
 * first when none is clean. With no more to take he puts his load back, and Mira always puts hers down.
 */
export function useRack(state: GameState, hero: CharacterState): WareEvent[] {
  const characterId = hero.id;
  if (!takesFromRack(state, hero)) {
    const count = returnLoad(state, hero);
    return count ? [{ type: 'WARE_PUT', characterId, count }] : [];
  }
  return [{ type: 'WARE_TAKEN', characterId, count: takeFromRack(state, hero) }];
}

/** Whoever can have dirty ware in their hands: a hero, or the helper. */
type Hands = { load?: WareKind[] };

/** Takes as many pieces off the rack as the hands still hold, cups first when none is clean, and tells how many. */
export function takeFromRack(state: GameState, holder: Hands): number {
  const load = holder.load ?? [];
  const before = load.length;
  const order: WareKind[] = state.wares.cup.clean ? ['plate', 'cup'] : ['cup', 'plate'];
  for (const kind of order) while (state.rack[kind] && load.length < HANDS_LOAD) {
    state.rack[kind] -= 1;
    load.push(kind);
  }
  if (load.length) holder.load = load;
  return load.length - before;
}

/** Empties the hands piece by piece and tells how many there were. */
function putLoad(holder: Hands, put: (kind: WareKind) => void): number {
  const { load = [] } = holder;
  load.forEach(put);
  delete holder.load;
  return load.length;
}

/** Puts what has been brought down at the sink, where it waits to be washed. */
export const unloadAtSink = (state: GameState, holder: Hands): number => putLoad(holder, kind => { state.wares[kind].dirty += 1; });

/** What is in the hands goes on the rack, also at closing time. */
export const returnLoad = (state: GameState, holder: Hands): number => putLoad(holder, kind => putOnRack(state, kind));

/** Whether Mira has ware in her hands, so that only more of it or the rack will do. */
export const handsHoldWare = (hero: CharacterState): boolean => heroRoles[hero.id].zone === 'dining' && !!hero.load;

/** The pieces Mira's round brings to the rack: in her hands, being cleared and still to clear. */
export const roundSize = ({ load, task, stops }: CharacterState): number =>
  (load?.length ?? 0) + (task?.operationId === 'clear' ? 1 : 0) + (stops?.length ?? 0);

/** Takes the dirty dish off the table into Mira's or the helper's hands. */
export function pickUpFromTable(state: GameState, holder: Hands, tableId: string): void {
  const ware = state.tableWares[tableId];
  if (!ware) return;
  (holder.load ??= []).push(ware);
  state.tableWares[tableId] = null;
}
