import { ticksToGameMinutes } from '../core/clock';
import { dispatch, type Command } from '../core/commands';
import { addPauseReason, clearPauseReason, createPauseController, isPaused, resume, type PauseReason } from '../core/pause';
import { createGameState } from '../core/state';
import { createFrameDriver } from '../platform/driver';

export type LifecycleReason = 'hidden' | 'blur' | 'portrait' | 'display-change';

export function createSession(onMinute: (minutes: number) => void) {
  const state = createGameState(0);
  const pause = createPauseController();
  // T16 will replace this temporary boundary with the morning-to-service transition.
  const driver = createFrameDriver(state, pause, () => state.phase !== 'morning' || state.tick - state.phaseStartTick < 600);
  let minute = 0;
  const listeners = new Set<() => void>();
  let announced = false;
  const pauseListeners = new Set<(reason: PauseReason) => void>();
  const known = new Set<PauseReason>();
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
    for (const reason of added) for (const listener of pauseListeners) listener(reason);
  };
  // Starting in portrait is not an interruption: there is nothing to resume yet (TR §4.1).
  let seenLandscape = false;
  let startingInPortrait = false;
  const send = (command: Command) => {
    if (dispatch(state, pause, command).changed) driver.reset();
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
      if (reason !== 'portrait') startingInPortrait = false;
      else if (!seenLandscape && !isPaused(pause)) startingInPortrait = true;
      if (addPauseReason(pause, reason)) driver.reset();
      announce();
    },
    /** The matching signal ended. Only starting in portrait goes on without a user resume. */
    clear(reason: LifecycleReason) {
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
      driver.frame(now);
      announce();
      const nextMinute = ticksToGameMinutes(state.tick);
      if (nextMinute !== minute) { minute = nextMinute; onMinute(minute); }
    },
    snapshot() {
      return { tick: state.tick, phase: state.phase, paused: isPaused(pause), reasons: [...pause.reasons] } as const;
    },
  };
}

export type Session = ReturnType<typeof createSession>;
