import { ASSEMBLE_ID, isPlated } from './recipes.ts';
import { STOVE_SLOTS } from '../content/layout.ts';
import { wareOf } from './wares.ts';
import type { Food, GameState } from './state.ts';

/** What one open day costs (GDD §10, TUNE). */
export const UPKEEP_MINOR = 10_000;

export type LedgerKind = 'sale' | 'resale' | 'purchase' | 'equipment' | 'upkeep' | 'cogs' | 'waste';
export interface LedgerEntry { id: string; day: number; kind: LedgerKind; amountMinor: number; entityId: string }
export interface Ledger { openingMinor: number; entries: LedgerEntry[] }
export interface BooksEvent { type: 'BOOKS_CLOSED'; day: number; wasteMinor: number; upkeepMinor: number }
/** What a day's entries add up to, by kind. */
export interface DaySums { revenueMinor: number; cogsMinor: number; wasteMinor: number; upkeepMinor: number; purchasesMinor: number; equipmentMinor: number; resaleMinor: number }

/** How a kind of entry moves the till: in, out, or not at all. */
export function cashDirection(kind: LedgerKind): 1 | -1 | 0 {
  return kind === 'sale' || kind === 'resale' ? 1 : kind === 'purchase' || kind === 'equipment' || kind === 'upkeep' ? -1 : 0;
}

/** Whether an entity can have only one entry of this kind. */
export function isOnce(kind: LedgerKind): boolean {
  return kind === 'sale' || kind === 'cogs' || kind === 'upkeep';
}

export function daySums({ entries }: Ledger): DaySums {
  const total = (kind: LedgerKind) => entries.reduce((sum, entry) => entry.kind === kind ? sum + entry.amountMinor : sum, 0);
  return { revenueMinor: total('sale'), cogsMinor: total('cogs'), wasteMinor: total('waste'), upkeepMinor: total('upkeep'), purchasesMinor: total('purchase'), equipmentMinor: total('equipment'), resaleMinor: total('resale') };
}

/**
 * How many more paid orders, each bringing the day's average revenue less COGS, would cover the
 * equipment bought that day (D06). `null` when nothing was sold or selling did not pay.
 */
export function salesToCover({ revenueMinor, cogsMinor, equipmentMinor }: DaySums, paid: number): number | null {
  if (!equipmentMinor) return 0;
  const contributionMinor = revenueMinor - cogsMinor;
  return paid > 0 && contributionMinor > 0 ? Math.ceil(equipmentMinor * paid / contributionMinor) : null;
}

/** Post once-only order/day entries atomically; costs do not move cash. */
export function post(state: GameState, kind: LedgerKind, amountMinor: number, entityId: string): boolean {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0 || !entityId) return false;
  if (isOnce(kind) && state.ledger.entries.some(e => e.kind === kind && e.entityId === entityId)) return false;
  const cash = state.cashMinor + cashDirection(kind) * amountMinor;
  if (!Number.isSafeInteger(cash) || cash < 0) return false;
  state.ledger.entries.push({ id: `${state.day}-${state.ledger.entries.length + 1}`, day: state.day, kind, amountMinor, entityId });
  state.cashMinor = cash;
  return true;
}

/** Books food nobody will get as waste; the ware under it becomes dirty. The caller removes it. */
export function writeOff(state: GameState, food: Food): void {
  if (food.costMinor) post(state, 'waste', food.costMinor, food.dishId);
  if (isPlated(food)) state.wares[wareOf(food.dishId)].dirty += 1;
}

/**
 * The end of a day (TR §3.3 «T15 ledger»): the food left on the stove, in hands and on the pass is
 * thrown away and the upkeep is paid, as far as the till goes. A second call for a day does nothing.
 */
export function closeBooks(state: GameState): BooksEvent[] {
  const { day } = state;
  if (state.ledger.entries.some(e => e.kind === 'upkeep' && e.entityId === String(day))) return [];
  const first = state.ledger.entries.length;
  for (const slot of STOVE_SLOTS) {
    const pan = state.stations[slot];
    if (pan) writeOff(state, pan.food);
    state.stations[slot] = null;
  }
  for (const hero of state.characters) {
    if (!hero.carrying) continue;
    writeOff(state, hero.carrying);
    hero.carrying = null;
    // There is nothing left to plate.
    if (hero.task?.operationId === ASSEMBLE_ID) hero.task = null;
  }
  for (const food of state.pass) writeOff(state, food);
  state.pass = [];
  const wasteMinor = state.ledger.entries.slice(first).reduce((sum, entry) => sum + entry.amountMinor, 0);
  const upkeepMinor = Math.min(state.cashMinor, UPKEEP_MINOR);
  post(state, 'upkeep', upkeepMinor, String(day));
  return [{ type: 'BOOKS_CLOSED', day, wasteMinor, upkeepMinor }];
}
