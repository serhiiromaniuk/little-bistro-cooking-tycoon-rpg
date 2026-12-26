// Paying to end today's breakdown (TR §3.3 «T36 district rules»).
import { activeBreakdown } from './breakdowns.ts';
import { fixRejection, temporaryFixOf, type FixRejection } from './modifications.ts';
import { post } from './ledger.ts';
import type { FaultId } from '../content/breakdowns.ts';
import type { GameState } from './state.ts';

export type RepairRejection = 'wrong-phase' | 'nothing-broken' | 'not-enough-money';
export interface RepairEvent { type: 'REPAIRED' | 'PATCHED'; faultId: FaultId; costMinor: number }

/** Paid once; the thing works from this tick. */
export function repair(state: GameState): RepairEvent[] | RepairRejection {
  if (state.phase === 'evening' || state.phase === 'night') return 'wrong-phase';
  const broken = activeBreakdown(state);
  if (!broken) return 'nothing-broken';
  if (!post(state, 'repair', broken.repairMinor, String(state.day))) return 'not-enough-money';
  state.repairTick = state.tick;
  return [{ type: 'REPAIRED', faultId: broken.fault.id, costMinor: broken.repairMinor }];
}

/** A paid patch keeps the fault quiet for two game hours, but does not cancel a full repair. */
export function patch(state: GameState): RepairEvent[] | FixRejection {
  const broken = activeBreakdown(state);
  const reason = fixRejection(state, broken, state.patchTicks.at(-1) ?? null);
  if (reason) return reason;
  const costMinor = temporaryFixOf(broken!).costMinor;
  if (!post(state, 'repair', costMinor, `${state.day}:patch:${state.patchTicks.length + 1}`)) return 'not-enough-money';
  state.patchTicks.push(state.tick);
  return [{ type: 'PATCHED', faultId: broken!.fault.id, costMinor }];
}
