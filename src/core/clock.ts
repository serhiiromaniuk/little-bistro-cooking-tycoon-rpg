// Logical time (TR §3.2). The platform driver decides when to call step; the core never reads a clock.
import { advanceDishwasher, type WareEvent } from './wares.ts';
import { serviceTicks } from './shift.ts';
import { beginClosing, beginEvening, CLOSING_TICKS, countEvents, lastCall, type DayEvent } from './day.ts';
import { advanceGuests, planDay, type GuestEvent } from './guests.ts';
import type { GrowthEvent } from './growth.ts';
import type { HeatEvent } from './heat.ts';
import { learn } from './story.ts';
import type { BooksEvent } from './ledger.ts';
import { withRoutes } from './crowd.ts';
import { advanceWalks } from './movement.ts';
import { advanceStaff, type StaffEvent } from './staff.ts';
import type { RecipeEvent } from './recipes.ts';
import { discardFood, serveDesk, shelveAndReturn, takeSeatedOrders, useTarget, type OrderEvent } from './orders.ts';
import { isPaused, type PauseController } from './pause.ts';
import { advanceTasks, startQueued, type TaskEvent } from './tasks.ts';
import type { GameState, Phase } from './state.ts';

export const TICK_MS = 100;
export const GAME_SECONDS_PER_TICK = 3;
export const TICKS_PER_GAME_MINUTE = 20;
export const MORNING_TICKS = 600;

/** What can happen during a tick. */
export type StepEvent = TaskEvent | WareEvent | HeatEvent | RecipeEvent | GuestEvent | OrderEvent | DayEvent | BooksEvent | GrowthEvent | StaffEvent;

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

/** Display time is tied to the phase, including when service starts early. */
export function clockMinutes(state: Pick<GameState, 'day' | 'phase' | 'tick' | 'phaseStartTick' | 'earlyCloseTicks' | 'skills' | 'staff' | 'menu' | 'training' | 'shiftHours' | 'works' | 'devShift'>): number | null {
  const elapsed = ticksToGameMinutes(state.tick - state.phaseStartTick);
  if (state.phase === 'morning') return 8 * 60 + 30 + elapsed;
  if (state.phase === 'service') return (9 * 60 + elapsed) % (24 * 60);
  // Closing goes on from where service ended, early or on time.
  if (state.phase === 'closing') return (9 * 60 + ticksToGameMinutes(state.earlyCloseTicks ?? serviceTicks(state)) + elapsed) % (24 * 60);
  return null;
}

export function isTimedPhase(phase: Phase): boolean {
  return timedPhases.has(phase);
}

/** Starts service at the current tick without interrupting work already in progress. */
export function openBistro(state: GameState): boolean {
  if (state.phase !== 'morning') return false;
  state.phase = 'service';
  state.phaseStartTick = state.tick;
  planDay(state);
  return true;
}

/** Moves on from a phase that is over: its time has run out, or nobody is left to close for. */
function advancePhase(state: GameState, events: StepEvent[]): void {
  const elapsed = () => state.tick - state.phaseStartTick;
  if (state.phase === 'morning' && elapsed() >= MORNING_TICKS) openBistro(state);
  if (state.phase === 'service' && elapsed() >= serviceTicks(state)) beginClosing(state, events);
  if (state.phase !== 'closing') return;
  if (elapsed() >= CLOSING_TICKS) lastCall(state, events);
  if (!state.guests.length) beginEvening(state, events);
}

function tick(state: GameState, events: StepEvent[]): void {
  state.tick += 1;
  advanceDishwasher(state);
  const bound = state.characters.flatMap(hero => hero.walk?.targetId ? [{ hero, targetId: hero.walk.targetId, back: hero.walk.back, bin: hero.walk.bin }] : []);
  advanceWalks(state);
  // Whoever arrived uses the station, so the result is judged at this tick.
  for (const { hero, targetId, back, bin } of bound) if (!hero.walk) {
    // At the bin nothing of the shelf is touched.
    if (bin) {
      const binned = discardFood(state, hero);
      if (binned !== 'empty-hands') events.push(...binned);
    }
    events.push(...back ? shelveAndReturn(state, hero, back) : bin ? [] : useTarget(state, hero, targetId));
  }
  events.push(...advanceTasks(state));
  // Arrivals due on the opening tick come in on it.
  if (state.phase === 'morning' && state.tick - state.phaseStartTick >= MORNING_TICKS) openBistro(state);
  if (state.phase === 'service' || state.phase === 'closing') {
    events.push(...advanceGuests(state));
    events.push(...takeSeatedOrders(state));
    events.push(...serveDesk(state));
  }
  // Last, so that a task finished or called off on this tick passes its place on at once.
  events.push(...startQueued(state));
  events.push(...advanceStaff(state));
  events.push(...startQueued(state));
  // What was done on the last tick of a phase still counts.
  advancePhase(state, events);
}

/**
 * Advances one tick in a timed phase unless paused. Evening and night stay frozen.
 * What happened during the tick is added to `events`.
 */
export function step(state: GameState, pause: PauseController, events: StepEvent[] = []): boolean {
  if (isPaused(pause) || !isTimedPhase(state.phase)) return false;
  const first = events.length;
  // A state already standing on a phase boundary ends the phase before time moves.
  advancePhase(state, events);
  if (isTimedPhase(state.phase)) withRoutes(state, () => tick(state, events));
  countEvents(state.tally, events.slice(first));
  learn(state.story, events.slice(first));
  return true;
}
