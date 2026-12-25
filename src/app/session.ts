import { ticksToGameMinutes } from '../core/clock';
import { dispatch, type Command } from '../core/commands';
import { addPauseReason, clearPauseReason, createPauseController, isPaused, resume, type PauseReason } from '../core/pause';
import { createGameState } from '../core/state';
import { createFrameDriver } from '../platform/driver';
import type { SaveWriter } from '../platform/writer';
import type { GameState } from '../core/state';
import { createCheckpoints } from './checkpoints';

export type LifecycleReason = 'hidden' | 'blur' | 'portrait' | 'display-change';

export function createSession(onMinute: (minutes: number) => void, options: { state?: GameState; writer?: SaveWriter; restored?: boolean } = {}) {
  const state = options.state ? structuredClone(options.state) : createGameState(0);
  const checkpoints = options.writer && createCheckpoints(state, options.writer);
  let left = false;
  let leaving: Promise<void> | undefined;
  const pause = createPauseController();
  // A loaded game waits for the player (TR §4.2). Nothing changed, so this writes no checkpoint.
  if (options.restored) addPauseReason(pause, 'restored');
  // T16 will replace this temporary boundary with the morning-to-service transition.
  const driver = createFrameDriver(state, pause, () => state.phase !== 'morning' || state.tick - state.phaseStartTick < 600, () => checkpoints?.tick());
  let minute = ticksToGameMinutes(state.tick);
  const listeners = new Set<() => void>();
  let announced = isPaused(pause);
  const pauseListeners = new Set<(reason: PauseReason) => void>();
  const known = new Set<PauseReason>(pause.reasons);
  /**
   * Tells subscribers once per change, and pause listeners once per new reason,
   * whether a command, a lifecycle signal or a long frame gap caused it.
   */
  const announce = () => {
    const added = [...pause.reasons].filter((reason) => !known.has(reason));
    known.clear();
    for (const reason of pause.reasons) known.add(reason);
    if (isPaused(pause) !== announced) {
      announced = !announced;
      for (const listener of listeners) listener();
    }
    for (const reason of added) {
      checkpoints?.pause();
      for (const listener of pauseListeners) listener(reason);
    }
  };
  // Starting in portrait is not an interruption: there is nothing to resume yet (TR §4.1).
  let seenLandscape = false;
  let startingInPortrait = false;
  const send = (command: Command) => {
    if (left) return;
    const result = dispatch(state, pause, command);
    if (result.changed) {
      driver.reset();
      if (result.events.some((event) => event.type === 'CHARACTER_SELECTED')) checkpoints?.changed();
    }
    announce();
  };
  return {
    pause: () => send({ type: 'PAUSE' }),
    resume: () => send({ type: 'RESUME' }),
    paused: () => isPaused(pause),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    /** A lifecycle signal began: pauses until it is cleared and the user resumes. */
    interrupt(reason: LifecycleReason) {
      if (left) return;
      if (reason !== 'portrait') startingInPortrait = false;
      else if (!seenLandscape && !isPaused(pause)) startingInPortrait = true;
      if (addPauseReason(pause, reason)) driver.reset();
      announce();
    },
    /** The matching signal ended. Only starting in portrait goes on without a user resume. */
    clear(reason: LifecycleReason) {
      if (left) return;
      clearPauseReason(pause, reason);
      if (reason === 'portrait') {
        seenLandscape = true;
        if (startingInPortrait && pause.reasons.size === 0 && resume(pause)) driver.reset();
        startingInPortrait = false;
      }
      announce();
    },
    /** For checkpoints (T06): called for every new pause reason, also while already paused. */
    onPause(listener: (reason: PauseReason) => void) {
      pauseListeners.add(listener);
      return () => { pauseListeners.delete(listener); };
    },
    frame(now: number) {
      if (left) return;
      driver.frame(now);
      announce();
      const nextMinute = ticksToGameMinutes(state.tick);
      if (nextMinute !== minute) { minute = nextMinute; onMinute(minute); }
    },
    /** Stop accepting frames and drain the final checkpoint before another session starts. */
    leave() {
      if (!leaving) {
        left = true;
        driver.reset();
        leaving = checkpoints?.leave() ?? Promise.resolve();
      }
      return leaving;
    },
    snapshot() {
      return { tick: state.tick, phase: state.phase, paused: isPaused(pause), reasons: [...pause.reasons] } as const;
    },
  };
}

export type Session = ReturnType<typeof createSession>;
