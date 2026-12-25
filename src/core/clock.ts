// Logical time (TR §3.2). The platform driver decides when to call step; the core never reads a clock.
import { advanceGuests, planDay, type GuestEvent } from './guests.ts';
import { STOVE_ID, useStove, type HeatEvent } from './heat.ts';
import { advanceWalks } from './movement.ts';
import { isTable, useTable, type OrderEvent } from './orders.ts';
import { isPaused, type PauseController } from './pause.ts';
import { advanceTasks, type TaskEvent } from './tasks.ts';
import type { GameState, Phase } from './state.ts';

export const TICK_MS = 100;
export const GAME_SECONDS_PER_TICK = 3;
export const TICKS_PER_GAME_MINUTE = 20;
export const MORNING_TICKS = 600;
export const SERVICE_TICKS = 6000;

/** What can happen during a tick. */
export type StepEvent = TaskEvent | HeatEvent | GuestEvent | OrderEvent;

const timedPhases: ReadonlySet<Phase> = new Set<Phase>(['morning', 'service', 'closing']);

/** Active real time the ticks stand for. Pauses and strategy phases add none. */
export function ticksToActiveMs(ticks: number): number {
  return ticks * TICK_MS;
}

export function ticksToGameSeconds(ticks: number): number {
  return ticks * GAME_SECONDS_PER_TICK;
}

/** Whole game minutes; a started minute does not count. */
export function ticksToGameMinutes(ticks: number): number {
  return Math.floor(ticks / TICKS_PER_GAME_MINUTE);
}

export function isTimedPhase(phase: Phase): boolean {
  return timedPhases.has(phase);
}

/** Whether this phase has time left for a new tick or order. */
export function canAdvance(state: GameState): boolean {
  return isTimedPhase(state.phase) && (state.phase !== 'service' || state.tick - state.phaseStartTick < SERVICE_TICKS);
}

/**
 * Advances one tick in a timed phase unless paused. Evening and night stay frozen.
 * What happened during the tick is added to `events`.
 */
export function step(state: GameState, pause: PauseController, events: StepEvent[] = []): boolean {
  if (isPaused(pause) || !canAdvance(state)) return false;
  // Older saves may have stopped at the former morning boundary.
  if (state.phase === 'morning' && state.tick - state.phaseStartTick >= MORNING_TICKS) {
    state.phaseStartTick += MORNING_TICKS;
    state.phase = 'service';
    planDay(state);
  }
  state.tick += 1;
  const cooks = state.characters.filter(({ walk }) => walk?.targetId === STOVE_ID);
  const tables = state.characters.flatMap(hero => hero.walk?.targetId && isTable(hero.walk.targetId) ? [{ hero, targetId: hero.walk.targetId }] : []);
  advanceWalks(state);
  for (const { hero, targetId } of tables) if (!hero.walk) events.push(...useTable(state, hero, targetId));
  // Whoever arrived at the stove uses it, so the result is judged at this tick.
  for (const cook of cooks) if (!cook.walk) events.push(...useStove(state, cook));
  events.push(...advanceTasks(state));
  if (state.phase === 'morning' && state.tick - state.phaseStartTick >= MORNING_TICKS) {
    state.phaseStartTick = state.tick;
    state.phase = 'service';
    planDay(state);
  }
  if (state.phase === 'service') events.push(...advanceGuests(state));
  return true;
}
