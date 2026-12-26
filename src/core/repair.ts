// Paying to end today's breakdown (TR §3.3 «T36 district rules»).
import { activeBreakdown } from './breakdowns.ts';
import { post } from './ledger.ts';
import type { FaultId } from '../content/breakdowns.ts';
import type { GameState } from './state.ts';

export type RepairRejection = 'wrong-phase' | 'nothing-broken' | 'not-enough-money';
export interface RepairEvent { type: 'REPAIRED'; faultId: FaultId; costMinor: number }

/** Paid once; the thing works from this tick. */
export function repair(state: GameState): RepairEvent[] | RepairRejection {
  if (state.phase === 'evening' || state.phase === 'night') return 'wrong-phase';
  const broken = activeBreakdown(state);
  if (!broken) return 'nothing-broken';
  if (!post(state, 'repair', broken.repairMinor, String(state.day))) return 'not-enough-money';
  state.repairTick = state.tick;
  return [{ type: 'REPAIRED', faultId: broken.fault.id, costMinor: broken.repairMinor }];
}
