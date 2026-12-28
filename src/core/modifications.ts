// Station modifications (D09) and temporary fixes (D10) as pure functions (TR §3.3 «T29
// modifications»).
import { MAX_PERCENT, MIN_PERCENT, modifications, temporaryFix, type Modification, type ModStat, type ModStation } from '../content/modifications.ts';
import type { Dish } from '../content/dishes.ts';
import { skills as allSkills } from '../content/skills.ts';
import type { Breakdown } from './breakdowns.ts';
import { TICKS_PER_GAME_HOUR } from './shift.ts';
import { DISHWASHER_LOAD, DISHWASHER_TICKS, emptyDishwasher } from './wares.ts';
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

/** Whether the station is there to be tinkered with. */
export function stationOwned(items: readonly string[], station: ModStation): boolean {
  const needs = NEEDS[station];
  return !needs || items.includes(needs);
}

export function modificationRejection(state: Pick<GameState, 'phase' | 'skills' | 'items' | 'cashMinor'>, fitted: Fitted, station: ModStation, id: string): ModificationRejection | null {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.skills.includes(MODIFY_SKILL)) return 'skill-locked';
  const modification = findModification(id);
  if (!modification) return 'unknown-modification';
  if (!modification.stations.includes(station)) return 'wrong-station';
  if (!stationOwned(state.items, station)) return 'not-owned';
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

// Picked out once: stations are asked on every tick.
const hasteners = allSkills.filter(skill => skill.quickerPercent);

/** What learned skills add to the time of every station, in percent of the base: below zero is quicker. */
export function stationChange(skills: readonly string[]): number {
  return hasteners.reduce((sum, { id, quickerPercent }) => skills.includes(id) ? sum - quickerPercent! : sum, 0);
}

/**
 * The percentage of the base a station's value comes to: the modification's change added to the
 * `other` one (a breakdown slows by +50, `stationChange` hastens), within the GDD §9 limits.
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

export function dishwasherBatch(fitted: Fitted, skills: readonly string[] = []) {
  return {
    load: Math.min(8, Math.round((DISHWASHER_LOAD * statPercent(fitted, 'dishwasher', 'load')) / 100)),
    ticks: Math.round((DISHWASHER_TICKS * statPercent(fitted, 'dishwasher', 'cycle', stationChange(skills))) / 100),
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

/** Whether something is in the machine or on the burner, so that its fitting cannot change. */
export function fittingBusy({ dishwasher, stations }: Pick<GameState, 'dishwasher' | 'stations'>, station: ModStation): boolean {
  // A finished batch holds nothing up: it is moved to the drainer first.
  if (station === 'dishwasher') return !!dishwasher?.remaining;
  return (station === 'stove' || station === 'stove2') && !!stations[station];
}

/** At night: pays for a modification and fits it in place of the old one, or takes it off for free. */
export function changeFitting(state: GameState, station: ModStation, id: string | null): ModificationRejection | 'item-busy' | 'not-fitted' | null {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.skills.includes(MODIFY_SKILL)) return 'skill-locked';
  if (id === null) {
    if (!state.fitted[station]) return 'not-fitted';
    if (fittingBusy(state, station)) return 'item-busy';
    if (station === 'dishwasher') emptyDishwasher(state);
    state.fitted = unfit(state.fitted, station);
    return null;
  }
  const reason = modificationRejection(state, state.fitted, station, id);
  if (reason) return reason;
  if (fittingBusy(state, station)) return 'item-busy';
  if (!post(state, 'equipment', findModification(id)!.priceMinor, id)) return 'not-enough-money';
  if (station === 'dishwasher') emptyDishwasher(state);
  state.fitted = fit(state.fitted, station, id);
  return null;
}
