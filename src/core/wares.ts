// Plates and cups (TR §3.3 «T14 wares», «T55 ware»). Each piece is in exactly one place, and
// `wareCount` knows them all.
import { findDish, type WareKind } from '../content/dishes.ts';
import { heroRoles } from '../content/heroes.ts';
import { dishwasherBatch } from './modifications.ts';
import { isOut } from './breakdowns.ts';
import { isPlated } from './recipes.ts';
import { HANDS_LOAD, WARE_SUPPLY, type CharacterState, type Food, type GameState } from './state.ts';

export const DISHWASHER_TICKS = 120;
/** Wares of one batch. */
export const DISHWASHER_LOAD = 6;
export const WARE_KINDS: readonly WareKind[] = ['plate', 'cup'];

/** Load up to six wares while Lev is working at the sink. */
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
  takeDirty(state, 'plate', plate);
  takeDirty(state, 'cup', cup);
  state.dishwasher = { plate, cup, remaining: ticks };
  return true;
}

export function advanceDishwasher(state: GameState): void {
  const batch = state.dishwasher;
  if (batch && batch.remaining > 0) batch.remaining--;
}

/**
 * The dirty pieces of a kind that can be washed now: at the sink, and on the rack. Until T55 has Lev
 * and the staff fetch every piece, whoever washes also reaches those on the rack.
 */
export const toWash = ({ wares, rack }: GameState, kind: WareKind): number => wares[kind].dirty + rack[kind];

/** Takes that many pieces to wash, those at the sink first. */
function takeDirty(state: GameState, kind: WareKind, count: number): void {
  const atSink = Math.min(count, state.wares[kind].dirty);
  state.wares[kind].dirty -= atSink;
  state.rack[kind] -= count - atSink;
}

/** Plates first, unless the last clean cup is already in use. */
function firstOf(state: GameState, dirty: (kind: WareKind) => number): WareKind | null {
  if (dirty('cup') && (!state.wares.cup.clean || !dirty('plate'))) return 'cup';
  return dirty('plate') ? 'plate' : null;
}

/** What a hired washer or the dishwasher takes next, from the sink or the rack. */
export const nextToWash = (state: GameState): WareKind | null => firstOf(state, kind => toWash(state, kind));

/** What Lev washes next: only what has been brought to the sink. */
export const nextAtSink = (state: GameState): WareKind | null => firstOf(state, kind => state.wares[kind].dirty);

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

/** What is left of Lev's job at the sink: washing, which his full hands begin, then stacking, or nothing. */
export function unloadDishwasher(state: GameState): void {
  const batch = state.dishwasher;
  if (!batch || batch.remaining > 0) return;
  state.wares.plate.clean += batch.plate;
  state.wares.cup.clean += batch.cup;
  state.dishwasher = null;
}

export function sinkJob(state: GameState, hero: CharacterState): 'wash' | 'stack' | null {
  if (hero.load || nextAtSink(state)) return 'wash';
  return hasWashedWare(state) || state.dishwasher?.remaining === 0 ? 'stack' : null;
}

/** A hired washer's one piece, stacked at once; until T55 has the staff use the drainer. */
export function washWare(state: GameState): boolean {
  const kind = nextToWash(state);
  if (!kind) return false;
  takeDirty(state, kind, 1);
  state.wares[kind].clean++;
  return true;
}

export function wareOf(dishId: string): WareKind {
  return findDish(dishId)!.ware;
}

/** The pieces that are neither in the clean stacks nor dirty at the sink. */
export function waresInUse(state: GameState): Record<WareKind, number> {
  const used: Record<WareKind, number> = { plate: state.rack.plate + state.drainer.plate, cup: state.rack.cup + state.drainer.cup };
  const food: (Food | null)[] = [...state.pass, ...[...state.characters, ...state.staff].map(({ carrying }) => carrying)];
  for (const item of food) if (item && isPlated(item)) used[wareOf(item.dishId)] += 1;
  const pieces = [...state.guests.map(guest => guest.ware), ...Object.values(state.tableWares), ...state.characters.flatMap(({ load }) => load ?? [])];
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

/** A dirty piece put on the rack, by a guest or by whoever cleared it away. */
export function putOnRack(state: GameState, kind: WareKind): void {
  state.rack[kind] += 1;
}

export type WareEvent = { type: 'WARE_TAKEN' | 'WARE_PUT'; characterId: CharacterState['id']; count: number };

/** Whether a tap on the rack has this hero take pieces off it, which only the kitchen side does. */
export const takesFromRack = ({ rack }: GameState, hero: CharacterState): boolean =>
  heroRoles[hero.id].zone === 'kitchen' && rack.plate + rack.cup > 0 && (hero.load?.length ?? 0) < HANDS_LOAD;

/**
 * What a hero does on arriving at the rack. Lev takes as many pieces as his hands still hold, cups
 * first when none is clean. With no more to take he puts his load back, and Mira always puts hers down.
 */
export function useRack(state: GameState, hero: CharacterState): WareEvent[] {
  const characterId = hero.id;
  if (!takesFromRack(state, hero)) {
    const count = putLoad(hero, kind => putOnRack(state, kind));
    return count ? [{ type: 'WARE_PUT', characterId, count }] : [];
  }
  const load = hero.load ??= [];
  const before = load.length;
  const order: WareKind[] = state.wares.cup.clean ? ['plate', 'cup'] : ['cup', 'plate'];
  for (const kind of order) while (state.rack[kind] && load.length < HANDS_LOAD) {
    state.rack[kind] -= 1;
    load.push(kind);
  }
  return [{ type: 'WARE_TAKEN', characterId, count: load.length - before }];
}

/** Empties the hero's hands piece by piece and tells how many there were. */
function putLoad(hero: CharacterState, put: (kind: WareKind) => void): number {
  const { load = [] } = hero;
  load.forEach(put);
  delete hero.load;
  return load.length;
}

/** Puts what the hero has brought down at the sink, where it waits to be washed. */
export function unloadAtSink(state: GameState, hero: CharacterState): void {
  putLoad(hero, kind => { state.wares[kind].dirty += 1; });
}

/** Closing time: what is still in a hero's hands goes back on the rack. */
export function returnLoad(state: GameState, hero: CharacterState): void {
  putLoad(hero, kind => putOnRack(state, kind));
}

/** Whether Mira has ware in her hands, so that only more of it or the rack will do. */
export const handsHoldWare = (hero: CharacterState): boolean => heroRoles[hero.id].zone === 'dining' && !!hero.load;

/** The pieces Mira's round brings to the rack: in her hands, being cleared and still to clear. */
export const roundSize = ({ load, task, stops }: CharacterState): number =>
  (load?.length ?? 0) + (task?.operationId === 'clear' ? 1 : 0) + (stops?.length ?? 0);

/** Mira takes the dirty dish off the table into her hands. */
export function pickUpFromTable(state: GameState, hero: CharacterState, tableId: string): void {
  const ware = state.tableWares[tableId];
  if (!ware) return;
  (hero.load ??= []).push(ware);
  state.tableWares[tableId] = null;
}

/** Takes the dirty dish off the table, if there is one, and puts it on the rack. Until T55 has Taras carry it. */
export function clearTable(state: GameState, tableId: string): void {
  const ware = state.tableWares[tableId];
  if (!ware) return;
  putOnRack(state, ware);
  state.tableWares[tableId] = null;
}

export function hasDirtyWare(state: GameState): boolean {
  return nextToWash(state) !== null;
}
