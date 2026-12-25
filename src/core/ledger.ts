import type { GameState } from './state.ts';

export type LedgerKind = 'sale' | 'purchase' | 'equipment' | 'upkeep' | 'cogs' | 'waste';
export interface LedgerEntry { id: string; day: number; kind: LedgerKind; amountMinor: number; entityId: string }
export interface Ledger { openingMinor: number; entries: LedgerEntry[] }

/** Post once-only order/day entries atomically; costs do not move cash. */
export function post(state: GameState, kind: LedgerKind, amountMinor: number, entityId: string): boolean {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0 || !entityId) return false;
  if ((kind === 'sale' || kind === 'cogs' || kind === 'upkeep') &&
      state.ledger.entries.some(e => e.kind === kind && e.entityId === entityId)) return false;
  const direction = kind === 'sale' ? 1 : kind === 'purchase' || kind === 'equipment' || kind === 'upkeep' ? -1 : 0;
  const cash = state.cashMinor + direction * amountMinor;
  if (!Number.isSafeInteger(cash) || cash < 0) return false;
  state.ledger.entries.push({ id: `${state.day}-${state.ledger.entries.length + 1}`, day: state.day, kind, amountMinor, entityId });
  state.cashMinor = cash;
  return true;
}
