// Plates and cups (TR §3.3 «T14 wares»). Clean and dirty ones are counted; one in use is wherever
// it is: under plated food, with a guest or on a table.
import { findDish, type WareKind } from '../content/dishes.ts';
import { dishwasherBatch } from './modifications.ts';
import { isOut } from './breakdowns.ts';
import { isPlated } from './recipes.ts';
import type { Food, GameState } from './state.ts';

export const DISHWASHER_TICKS = 120;
/** Wares of one batch. */
export const DISHWASHER_LOAD = 6;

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
  if (!state.items.includes('dishwasher') || isOut(state, 'dishwasher') || state.dishwasher || !hasDirtyWare(state)) return false;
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
  if (!batch || --batch.remaining > 0) return;
  state.wares.plate.clean += batch.plate;
  state.wares.cup.clean += batch.cup;
  state.dishwasher = null;
}

/** What is washed next: plates first, unless the last clean cup is already in use. */
export function nextToWash({ wares: { plate, cup } }: GameState): WareKind | null {
  if (cup.dirty && (!cup.clean || !plate.dirty)) return 'cup';
  return plate.dirty ? 'plate' : null;
}

export function washWare(state: GameState): boolean {
  const kind = nextToWash(state);
  if (!kind) return false;
  const ware = state.wares[kind];
  ware.dirty--;
  ware.clean++;
  return true;
}

export function wareOf(dishId: string): WareKind {
  return findDish(dishId)!.ware;
}

export function waresInUse(state: GameState): Record<WareKind, number> {
  const used: Record<WareKind, number> = { plate: 0, cup: 0 };
  const food: (Food | null)[] = [...state.pass, ...[...state.characters, ...state.staff].map(({ carrying }) => carrying)];
  for (const item of food) if (item && isPlated(item)) used[wareOf(item.dishId)] += 1;
  for (const ware of [...state.guests.map(guest => guest.ware), ...Object.values(state.tableWares)]) if (ware) used[ware] += 1;
  if (state.dishwasher) { used.plate += state.dishwasher.plate; used.cup += state.dishwasher.cup; }
  return used;
}

/** Takes the dirty dish off the table, if there is one. */
export function clearTable(state: GameState, tableId: string): void {
  const ware = state.tableWares[tableId];
  if (!ware) return;
  state.wares[ware].dirty++;
  state.tableWares[tableId] = null;
}

export function hasDirtyWare(state: GameState): boolean {
  return state.wares.plate.dirty + state.wares.cup.dirty > 0;
}
