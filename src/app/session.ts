import { ticksToGameMinutes } from '../core/clock';
import { dispatch, type Command } from '../core/commands';
import { createPauseController, isPaused } from '../core/pause';
import { createGameState } from '../core/state';
import { createFrameDriver } from '../platform/driver';

export function createSession(onMinute: (minutes: number) => void) {
  const state = createGameState(0);
  const pause = createPauseController();
  // T16 will replace this temporary boundary with the morning-to-service transition.
  const driver = createFrameDriver(state, pause, () => state.phase !== 'morning' || state.tick - state.phaseStartTick < 600);
  let minute = 0;
  const listeners = new Set<() => void>();
  let announced = false;
  /** Tells subscribers once per change, whether a command or a long frame gap caused it. */
  const announce = () => {
    if (isPaused(pause) === announced) return;
    announced = !announced;
    for (const listener of listeners) listener();
  };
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
    /** The loop is about to sleep for a known reason: the time until the next frame is not played. */
    resetClock: () => driver.reset(),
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
