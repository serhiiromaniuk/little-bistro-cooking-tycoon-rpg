import { ticksToGameMinutes } from '../core/clock';
import { createPauseController, isPaused } from '../core/pause';
import { createGameState } from '../core/state';
import { createFrameDriver } from '../platform/driver';

export function createSession(onMinute: (minutes: number) => void) {
  const state = createGameState(0);
  const pause = createPauseController();
  // T16 will replace this temporary boundary with the morning-to-service transition.
  const driver = createFrameDriver(state, pause, () => state.phase !== 'morning' || state.tick - state.phaseStartTick < 600);
  let minute = 0;
  return {
    frame(now: number) {
      driver.frame(now);
      const nextMinute = ticksToGameMinutes(state.tick);
      if (nextMinute !== minute) { minute = nextMinute; onMinute(minute); }
    },
    snapshot() {
      return { tick: state.tick, phase: state.phase, paused: isPaused(pause), reasons: [...pause.reasons] } as const;
    },
  };
}

export type Session = ReturnType<typeof createSession>;
