// Foreground frame driver (TR §3.2). Turns monotonic frame timestamps into core steps.
// It owns no loop and reads no clock: the caller passes performance.now() from its existing frame loop.
import { isTimedPhase, step, TICK_MS, type StepEvent } from '../core/clock.ts';
import { addPauseReason, isPaused, type PauseController } from '../core/pause.ts';
import type { GameState } from '../core/state.ts';

export const MAX_FRAME_MS = 250;
export const MAX_STEPS_PER_FRAME = 3;
/** A longer gap between frames is an interruption, not slow rendering. */
export const GAP_MS = 500;
/** Absorbs floating-point drift, so fractional frame intervals that add up to a tick count as one. */
const EPSILON_MS = 1e-6;

export interface FrameDriver {
  /** Handles one frame and returns the number of ticks stepped. */
  frame(now: number): number;
  /**
   * Drops the baseline and remainder, so the next frame adds no ticks. Call on every pause and
   * resume: both may happen while no frames arrive, where the driver cannot see them.
   */
  reset(): void;
  /** Fraction of the current tick available to the renderer. */
  fraction(): number;
}

export function createFrameDriver(state: GameState, pause: PauseController, canStep: () => boolean = () => true, onStep: (events: StepEvent[]) => void = () => {}): FrameDriver {
  let previous: number | undefined;
  let accumulator = 0;
  /** The first draws compile shaders and upload textures; until frames flow, a gap is still loading. */
  let flowing = false;

  function reset(): void {
    previous = undefined;
    accumulator = 0;
  }

  function frame(now: number): number {
    if (isPaused(pause) || !isTimedPhase(state.phase)) {
      reset();
      return 0;
    }
    if (previous === undefined) {
      previous = now;
      return 0;
    }
    const delta = now - previous;
    previous = now;
    if (delta > GAP_MS && !flowing) return 0;
    flowing = true;
    if (delta > GAP_MS) {
      addPauseReason(pause, 'unexpected-gap');
      reset();
      return 0;
    }
    // A timestamp behind the last one (the test clock runs ahead of the real one) adds nothing.
    accumulator += Math.max(0, Math.min(delta, MAX_FRAME_MS));
    let steps = 0;
    while (steps < MAX_STEPS_PER_FRAME && accumulator >= TICK_MS - EPSILON_MS && canStep()) {
      const events: StepEvent[] = [];
      if (!step(state, pause, events)) break;
      accumulator -= TICK_MS;
      steps += 1;
      onStep(events);
    }
    if (!canStep()) reset();
    return steps;
  }

  return { frame, reset, fraction: () => Math.max(0, Math.min(1, accumulator / TICK_MS)) };
}
