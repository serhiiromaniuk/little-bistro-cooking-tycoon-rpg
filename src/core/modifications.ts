// Station modifications (D09) and temporary fixes (D10) as pure functions (TR §3.3 «T29
// modifications»).
import { MAX_PERCENT, MIN_PERCENT, modifications, temporaryFix, type Modification, type ModStat, type ModStation } from '../content/modifications.ts';
import type { Dish } from '../content/dishes.ts';
import type { Breakdown } from './breakdowns.ts';
import { TICKS_PER_GAME_HOUR } from './shift.ts';
import { DISHWASHER_LOAD, DISHWASHER_TICKS } from './wares.ts';
import type { GameState } from './state.ts';
import { post } from './ledger.ts';

export const MODIFY_SKILL = 'D09';
export const FIX_SKILL = 'D10';

/** Which modification each station carries, by ID: at most one. */
export type Fitted = Readonly<Partial<Record<ModStation, string>>>;

export type ModificationRejection = 'wrong-phase' | 'skill-locked' | 'unknown-modification' | 'wrong-station' | 'not-owned' | 'already-fitted' | 'not-enough-money';

export type FixRejection = 'wrong-phase' | 'skill-locked' | 'no-fault' | 'already-fixed' | 'not-enough-money';

export function findModification(id: string): Modification | undefined {
  return modifications.find(modification => modification.id === id);
}

/** The equipment a station is, if it has to be bought. */
const NEEDS: Partial<Record<ModStation, string>> = { stove2: 'second-burner', dishwasher: 'dishwasher' };

export function modificationRejection(state: Pick<GameState, 'phase' | 'skills' | 'items' | 'cashMinor'>, fitted: Fitted, station: ModStation, id: string): ModificationRejection | null {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.skills.includes(MODIFY_SKILL)) return 'skill-locked';
  const modification = findModification(id);
  if (!modification) return 'unknown-modification';
  if (!modification.stations.includes(station)) return 'wrong-station';
  const needs = NEEDS[station];
  if (needs && !state.items.includes(needs)) return 'not-owned';
  if (fitted[station] === id) return 'already-fitted';
  return state.cashMinor < modification.priceMinor ? 'not-enough-money' : null;
}

/** Fits it in place of whatever the station carried. Call only when `modificationRejection` is null. */
export function fit(fitted: Fitted, station: ModStation, id: string): Fitted {
  return { ...fitted, [station]: id };
}

export function unfit(fitted: Fitted, station: ModStation): Fitted {
  const { [station]: _removed, ...rest } = fitted;
  return rest;
}

/**
 * The percentage of the base a station's value comes to: the modification's change added to the
 * `other` one (a breakdown slows by +50), within the GDD §9 limits.
 */
export function statPercent(fitted: Fitted, station: ModStation, stat: ModStat, other = 0): number {
  const id = fitted[station];
  const modification = id === undefined ? undefined : findModification(id);
  const effect = modification && [modification.gain, modification.cost].find(entry => entry.stat === stat);
  return Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, 100 + (effect ? effect.percent - 100 : 0) + other));
}

/** Ticks a station takes for this much work at this base rate, all of it `boosted` or none. */
export function workTicks(fitted: Fitted, station: ModStation, work: number, rate: number, boosted: boolean, other = 0): number {
  return Math.ceil((work * statPercent(fitted, station, boosted ? 'hand' : 'left', other)) / (rate * 100));
}

/** A dish's times on this burner. A cold dish stays at zero. */
export function heatTimes(dish: Pick<Dish, 'heatingTicks' | 'readyTicks' | 'overcookingTicks'>, fitted: Fitted, station: 'stove' | 'stove2', heatingChange = 0) {
  const heating = statPercent(fitted, station, 'heating', heatingChange);
  const window = statPercent(fitted, station, 'window');
  return {
    heatingTicks: Math.round((dish.heatingTicks * heating) / 100),
    readyTicks: Math.round((dish.readyTicks * window) / 100),
    overcookingTicks: Math.round((dish.overcookingTicks * window) / 100),
  };
}

export function dishwasherBatch(fitted: Fitted) {
  return {
    load: Math.round((DISHWASHER_LOAD * statPercent(fitted, 'dishwasher', 'load')) / 100),
    ticks: Math.round((DISHWASHER_TICKS * statPercent(fitted, 'dishwasher', 'cycle')) / 100),
  };
}

const FIX_STEP_MINOR = 1_000;

/** What patching today's fault costs, in whole tens of hryvnias, and for how long it then works. */
export function temporaryFixOf({ repairMinor }: Pick<Breakdown, 'repairMinor'>) {
  return {
    costMinor: Math.round((repairMinor * temporaryFix.costPercent) / 100 / FIX_STEP_MINOR) * FIX_STEP_MINOR,
    holdTicks: temporaryFix.holdHours * TICKS_PER_GAME_HOUR,
  };
}

/** Whether a patch made at `fixedTick` still holds; null is no patch. */
export function fixHolds(fixedTick: number | null, tick: number): boolean {
  return fixedTick !== null && tick - fixedTick < temporaryFix.holdHours * TICKS_PER_GAME_HOUR;
}

export function fixRejection(state: Pick<GameState, 'phase' | 'skills' | 'cashMinor' | 'tick'>, breakdown: Breakdown | null, fixedTick: number | null): FixRejection | null {
  if (state.phase !== 'service' && state.phase !== 'closing') return 'wrong-phase';
  if (!state.skills.includes(FIX_SKILL)) return 'skill-locked';
  if (!breakdown) return 'no-fault';
  if (fixHolds(fixedTick, state.tick)) return 'already-fixed';
  return state.cashMinor < temporaryFixOf(breakdown).costMinor ? 'not-enough-money' : null;
}

/** Fit or remove the dishwasher rack at night. */
export function changeDishwasherFitting(state: GameState, id: string | null): ModificationRejection | 'item-busy' | 'not-fitted' | null {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.skills.includes(MODIFY_SKILL)) return 'skill-locked';
  if (state.dishwasher) return 'item-busy';
  if (id === null) {
    if (!state.fitted.dishwasher) return 'not-fitted';
    state.fitted = unfit(state.fitted, 'dishwasher');
    return null;
  }
  if (id !== 'double-rack') return 'wrong-station';
  const reason = modificationRejection(state, state.fitted, 'dishwasher', id);
  if (reason) return reason;
  post(state, 'equipment', findModification(id)!.priceMinor, id);
  state.fitted = fit(state.fitted, 'dishwasher', id);
  return null;
}
