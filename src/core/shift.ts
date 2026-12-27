// The length of the day and Lev's budget of work in it (TR §3.3 «T26 shifts»). Only the chosen
// hours, the break and the count of shifts with one are saved; the rest is derived.
import { findProject } from '../content/projects.ts';
import { findWorker } from '../content/staff.ts';
import type { GameState } from './state.ts';

export const SHIFT_HOURS = [4, 6, 8, 10, 13, 15] as const;
export type ShiftHours = typeof SHIFT_HOURS[number];
/** 20 ticks a game minute. */
export const TICKS_PER_GAME_HOUR = 1200;
/** The developer's short days for testing (`?shift=`, Playtest1 (a) 5). */
export const DEV_SHIFT_HOURS = [1, 2] as const;
export type DevShift = typeof DEV_SHIFT_HOURS[number];
/** Day 1 is the short shift of the story. */
export const FIRST_DAY_HOURS = 5;
const DEFAULT_HOURS = 6;
/** The last hour of a shift may be left without Lev. */
const GRACE_HOURS = 1;
/** F11: 15 game minutes of rest. */
export const BREAK_TICKS = 300;

export const BREAK_ID = 'F11';
export const SHOES_ID = 'F12';
export const PACE_ID = 'F13';

type Skilled = Pick<GameState, 'skills'>;
/** What the length of a day depends on besides the choice: Lev's skills and who else cooks. */
type Kitchen = Skilled & Pick<GameState, 'menu' | 'training'> & { staff: readonly Pick<GameState['staff'][number], 'id' | 'works'>[] };

export const cookOnShift = ({ staff }: Pick<Kitchen, 'staff'>): boolean =>
  staff.some(({ id, works }) => works && findWorker(id)?.jobs.includes('cook'));

/** Missing dishes for each on-duty cook; a single cook must cover the whole menu. */
export function kitchenCoverage(state: Pick<Kitchen, 'staff' | 'menu' | 'training'>) {
  return state.staff.filter(({ id, works }) => works && findWorker(id)?.jobs.includes('cook')).map(({ id }) => {
    const known = [...findWorker(id)!.dishes ?? [], ...state.training.taught];
    return { id, missing: state.menu.filter(dish => !known.includes(dish)) };
  });
}

/** Service time Lev may work without a break. */
export function budgetTicks({ skills }: Skilled): number {
  return (DEFAULT_HOURS + Number(skills.includes(SHOES_ID)) + Number(skills.includes(PACE_ID))) * TICKS_PER_GAME_HOUR;
}

/** What his one break gives back: 45 minutes, an hour with F13; nothing before F11. */
export function breakReturnTicks({ skills }: Skilled): number {
  if (!skills.includes(BREAK_ID)) return 0;
  return skills.includes(PACE_ID) ? TICKS_PER_GAME_HOUR : TICKS_PER_GAME_HOUR * 3 / 4;
}

/** A shift may outlast his budget, the break counted, by its last hour and no more, unless a cook works it. */
export function shiftAllowed(state: Kitchen, hours: ShiftHours): boolean {
  if (hours > 10) return kitchenCoverage(state).some(cook => cook.missing.length === 0);
  return cookOnShift(state) || (hours - GRACE_HOURS) * TICKS_PER_GAME_HOUR <= budgetTicks(state) + breakReturnTicks(state);
}

/**
 * The hours the next day past the first runs for: those chosen, or the longest allowed while the
 * choice is out of reach.
 */
export function shiftOf(state: Kitchen & Pick<GameState, 'shiftHours'>): ShiftHours {
  return SHIFT_HOURS.filter(hours => hours <= state.shiftHours && shiftAllowed(state, hours)).at(-1)!;
}

/** 20 ticks a game minute. */
const TICKS_PER_GAME_MINUTE = TICKS_PER_GAME_HOUR / 60;

/** The only source of a day's length: the clock, the demand plan and closing ask it. */
export function serviceTicks(state: Kitchen & Pick<GameState, 'day' | 'shiftHours' | 'works' | 'devShift'>): number {
  // The developer's day is exact, also on Day 1 and during works.
  if (state.devShift) return state.devShift * TICKS_PER_GAME_HOUR;
  const ticks = (state.day === 1 ? FIRST_DAY_HOURS : shiftOf(state)) * TICKS_PER_GAME_HOUR;
  return cutByWorks(state.works, ticks);
}

/** Building works take their share of a shift this long until the last of their days (TR §3.3 «T27 works»). */
export function cutByWorks(works: GameState['works'], ticks: number): number {
  if (!works?.daysLeft) return ticks;
  const left = ticks * (100 - findProject(works.projectId)!.shiftCutPercent) / 100;
  return Math.floor(left / TICKS_PER_GAME_MINUTE) * TICKS_PER_GAME_MINUTE;
}

type Day = Pick<GameState, 'day' | 'skills' | 'staff' | 'menu' | 'training' | 'shiftHours' | 'works' | 'devShift' | 'phase' | 'tick' | 'phaseStartTick' | 'breakTick'>;

/**
 * The tick of service at which Lev stops. A break adds its return to the budget, or, taken when
 * that had already run out, is counted from the moment it began.
 */
export function cookLimitTicks(state: Day): number {
  const budget = budgetTicks(state);
  if (state.breakTick === null) return budget;
  // In service, the tick of the shift at which he sat down.
  return Math.max(budget, state.breakTick - state.phaseStartTick) + breakReturnTicks(state);
}

/** What is left of his budget today. Only service uses it up. */
export function budgetLeftTicks(state: Day): number {
  return Math.max(0, cookLimitTicks(state) - (state.phase === 'service' ? state.tick - state.phaseStartTick : 0));
}

/**
 * Past his budget Lev begins no new dish and washes nothing; what is begun he finishes and passes.
 * Closing is free, and so is a shift no longer than the budget, to its last tick.
 */
export function isSpent(state: Day): boolean {
  return state.phase === 'service' && cookLimitTicks(state) < serviceTicks(state) && !budgetLeftTicks(state);
}

/** Ticks left of the break, 0 when he is not on it. */
export function breakLeftTicks({ phase, tick, breakTick }: Pick<GameState, 'phase' | 'tick' | 'breakTick'>): number {
  return breakTick !== null && (phase === 'service' || phase === 'closing') ? Math.max(0, breakTick + BREAK_TICKS - tick) : 0;
}

export type ShiftHoursRejection = 'wrong-phase' | 'unknown-shift' | 'shift-too-long';
export interface ShiftHoursEvent { type: 'SHIFT_HOURS_SET'; hours: ShiftHours }

/** Chosen at night, for the days that follow. */
export function setShiftHours(state: GameState, hours: number): ShiftHoursEvent[] | ShiftHoursRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const chosen = SHIFT_HOURS.find(known => known === hours);
  if (!chosen) return 'unknown-shift';
  if (!shiftAllowed(state, chosen)) return 'shift-too-long';
  if (state.shiftHours === chosen) return [];
  state.shiftHours = chosen;
  return [{ type: 'SHIFT_HOURS_SET', hours: chosen }];
}

export type BreakRejection = 'wrong-phase' | 'skill-locked' | 'break-taken' | 'hero-busy';
export interface BreakEvent { type: 'BREAK_STARTED' }

/** F11: once a shift, with nothing on his hands to do. Food he holds waits, and pans go on heating. */
export function takeBreak(state: GameState): BreakEvent[] | BreakRejection {
  if (state.phase !== 'service') return 'wrong-phase';
  if (!state.skills.includes(BREAK_ID)) return 'skill-locked';
  if (state.breakTick !== null) return 'break-taken';
  const cook = state.characters.find(({ id }) => id === 'hero-1')!;
  if (cook.task || cook.walk?.targetId) return 'hero-busy';
  state.breakTick = state.tick;
  state.breaks += 1;
  return [{ type: 'BREAK_STARTED' }];
}
