import { ASSEMBLE_ID, isPlated } from './recipes.ts';
import { STOVE_SLOTS } from '../content/layout.ts';
import { findWorker } from '../content/staff.ts';
import { projects } from '../content/projects.ts';
import { putOnRack, returnLoad, wareOf } from './wares.ts';
import { upkeepOf } from './works.ts';
import type { Food, GameState } from './state.ts';

/** What one open day costs (GDD §10, TUNE). */
export const UPKEEP_MINOR = 10_000;
/** A till that once held this opens «Будівництво»: the cheapest project (TUNE). */
export const BUILD_MARK_MINOR = Math.min(...projects.map(({ priceMinor }) => priceMinor));

/** The night loan (GDD §7, TUNE): no interest, one at a time. */
export const LOAN_MINOR = 40_000;
export const REPAYMENT_MINOR = 5_000;
/** The first payment is at the close of this open day after borrowing. */
export const REPAYMENT_FROM_DAY = 3;
/** A loan is for a till below this, and a payment never takes it lower. */
export const CASH_FLOOR_MINOR = 20_000;
/** The latest loan; `repaidDay` is the day of its last payment, null while any is owed. */
export interface Loan { borrowedDay: number; owedMinor: number; repaidDay: number | null }

export type LedgerKind = 'sale' | 'resale' | 'purchase' | 'equipment' | 'upkeep' | 'repair' | 'wages' | 'cogs' | 'waste' | 'loan' | 'repayment';
export interface LedgerEntry { id: string; day: number; kind: LedgerKind; amountMinor: number; entityId: string }
export interface Ledger { openingMinor: number; entries: LedgerEntry[] }
export interface BooksEvent { type: 'BOOKS_CLOSED'; day: number; wasteMinor: number; upkeepMinor: number }
/** What a day's entries add up to, by kind. */
export interface DaySums { revenueMinor: number; cogsMinor: number; wasteMinor: number; upkeepMinor: number; repairMinor: number; wagesMinor: number; purchasesMinor: number; equipmentMinor: number; resaleMinor: number; loanMinor: number; repaymentMinor: number }

/** How a kind of entry moves the till: in, out, or not at all. */
export function cashDirection(kind: LedgerKind): 1 | -1 | 0 {
  return kind === 'sale' || kind === 'resale' || kind === 'loan' ? 1 : kind === 'purchase' || kind === 'equipment' || kind === 'upkeep' || kind === 'repair' || kind === 'wages' || kind === 'repayment' ? -1 : 0;
}

/** Whether an entity can have only one entry of this kind. */
export function isOnce(kind: LedgerKind): boolean {
  return kind === 'sale' || kind === 'cogs' || kind === 'upkeep' || kind === 'repair' || kind === 'wages' || kind === 'loan' || kind === 'repayment';
}

export function daySums({ entries }: Ledger): DaySums {
  const total = (kind: LedgerKind) => entries.reduce((sum, entry) => entry.kind === kind ? sum + entry.amountMinor : sum, 0);
  return { revenueMinor: total('sale'), cogsMinor: total('cogs'), wasteMinor: total('waste'), upkeepMinor: total('upkeep'), repairMinor: total('repair'), wagesMinor: total('wages'), purchasesMinor: total('purchase'), equipmentMinor: total('equipment'), resaleMinor: total('resale'), loanMinor: total('loan'), repaymentMinor: total('repayment') };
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
  if (cash >= BUILD_MARK_MINOR) state.reachedBuildMoney = true;
  // Food that cost nothing is no real write-off.
  if (kind === 'waste' && amountMinor > 0) state.wroteOff = true;
  return true;
}

/** Books food nobody will get as waste; the ware under it goes dirty on the rack. The caller removes it. */
export function writeOff(state: GameState, food: Food): void {
  if (food.costMinor) post(state, 'waste', food.costMinor, food.dishId);
  if (isPlated(food)) putOnRack(state, wareOf(food.dishId));
}

/** A wage for everyone on the shift, as far as the till goes. Whoever was paid short stays off until asked back. */
function payWages(state: GameState): void {
  for (const worker of state.staff) {
    if (!worker.works) continue;
    const { wageMinor, jobs } = findWorker(worker.id)!;
    // A finished day on the shift is what teaches a cook his new dish, paid in full or not.
    const { learning, taught } = state.training;
    if (learning && jobs.includes('cook')) state.training = { taught: [...taught, learning], learning: null };
    const paidMinor = Math.min(state.cashMinor, wageMinor);
    post(state, 'wages', paidMinor, worker.id);
    if (paidMinor < wageMinor) worker.works = false;
  }
}

/** What the loan takes at the close of a day, as far as the till stays at the floor; the rest waits. */
function repayLoan(state: GameState): void {
  const { loan, day } = state;
  if (!loan?.owedMinor || day - loan.borrowedDay < REPAYMENT_FROM_DAY) return;
  const paidMinor = Math.min(REPAYMENT_MINOR, loan.owedMinor, Math.max(0, state.cashMinor - CASH_FLOOR_MINOR));
  if (!paidMinor || !post(state, 'repayment', paidMinor, String(day))) return;
  loan.owedMinor -= paidMinor;
  if (!loan.owedMinor) loan.repaidDay = day;
}

/**
 * The end of a day (TR §3.3 «T15 ledger»): the food left on the stove, in hands, on the pass and set aside is
 * thrown away, what is left of the emergency supplies expires, the upkeep is paid as far as the till goes, then the wages and then the loan. A second call for a day
 * does nothing.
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
    returnLoad(state, hero);
    if (!hero.carrying) continue;
    writeOff(state, hero.carrying);
    hero.carrying = null;
    // There is nothing left to plate.
    if (hero.task?.operationId === ASSEMBLE_ID) hero.task = null;
  }
  for (const worker of state.staff) {
    returnLoad(state, worker);
    if (!worker.carrying) continue;
    writeOff(state, worker.carrying);
    worker.carrying = null;
  }
  for (const food of state.pass) writeOff(state, food);
  state.pass = [];
  if (state.aside) writeOff(state, state.aside);
  state.aside = null;
  state.batches = state.batches.filter(batch => !batch.emergency);
  const wasteMinor = state.ledger.entries.slice(first).reduce((sum, entry) => sum + entry.amountMinor, 0);
  const upkeepMinor = Math.min(state.cashMinor, upkeepOf(state));
  post(state, 'upkeep', upkeepMinor, String(day));
  payWages(state);
  repayLoan(state);
  return [{ type: 'BOOKS_CLOSED', day, wasteMinor, upkeepMinor }];
}
