import { describe, expect, it } from 'vitest';
import { step } from '../../src/core/clock';
import {
  addPauseReason,
  clearPauseReason,
  createPauseController,
  isPaused,
  resume,
  type PauseController,
  type PauseReason,
} from '../../src/core/pause';
import { drawInt } from '../../src/core/rng';
import { createGameState, type GameState } from '../../src/core/state';

const blockers: PauseReason[] = ['hidden', 'blur', 'portrait', 'storage-error'];
const oneOff: PauseReason[] = ['manual', 'unexpected-gap', 'restored'];

/** A game that has already advanced, so a reset would also show up as a change. */
function running(): { state: GameState; pause: PauseController } {
  const state = createGameState(42);
  const pause = createPauseController();
  drawInt(state, 10);
  for (let i = 0; i < 25; i += 1) step(state, pause);
  return { state, pause };
}

function expectFrozen(state: GameState, pause: PauseController): void {
  const before = structuredClone(state);
  for (let i = 0; i < 100; i += 1) expect(step(state, pause)).toBe(false);
  expect(state).toStrictEqual(before);
}

function expectOneTick(state: GameState, pause: PauseController): void {
  const before = structuredClone(state);
  expect(step(state, pause)).toBe(true);
  expect(state).toStrictEqual({ ...before, tick: before.tick + 1 });
}

describe('pause controller (Q02)', () => {
  it('starts running with no reasons, and resume has nothing to do', () => {
    const { state, pause } = running();

    expect(isPaused(pause)).toBe(false);
    expect(resume(pause)).toBe(false);
    expect(pause).toEqual(createPauseController());
    expect(state.tick).toBe(25);
  });

  it.each(blockers)('holds %s until it clears and the user resumes', (reason) => {
    const { state, pause } = running();

    expect(addPauseReason(pause, reason)).toBe(true);
    expectFrozen(state, pause);
    expect(resume(pause)).toBe(false);
    expect([...pause.reasons]).toEqual([reason]);
    expectFrozen(state, pause);

    expect(clearPauseReason(pause, reason)).toBe(true);
    expect(isPaused(pause)).toBe(true);
    expectFrozen(state, pause);

    expect(resume(pause)).toBe(true);
    expect(isPaused(pause)).toBe(false);
    expectOneTick(state, pause);
  });

  it.each(oneOff)('holds %s until the user resumes', (reason) => {
    const { state, pause } = running();

    expect(addPauseReason(pause, reason)).toBe(true);
    expectFrozen(state, pause);

    expect(resume(pause)).toBe(true);
    expect(pause).toEqual(createPauseController());
    expectOneTick(state, pause);
  });

  it('treats repeated signals as one', () => {
    const { pause } = running();

    expect(addPauseReason(pause, 'hidden')).toBe(true);
    expect(addPauseReason(pause, 'hidden')).toBe(false);
    expect([...pause.reasons]).toEqual(['hidden']);
    expect(clearPauseReason(pause, 'hidden')).toBe(true);
    expect(clearPauseReason(pause, 'hidden')).toBe(false);
    expect(resume(pause)).toBe(true);
    expect(resume(pause)).toBe(false);
  });

  it('does not pause when clearing a reason that was never signalled', () => {
    const { state, pause } = running();

    expect(clearPauseReason(pause, 'blur')).toBe(false);
    expect(isPaused(pause)).toBe(false);
    expectOneTick(state, pause);
  });

  it('clears overlapping reasons one at a time', () => {
    const { state, pause } = running();
    for (const reason of [...oneOff, ...blockers]) addPauseReason(pause, reason);

    const remaining = [...oneOff, ...blockers];
    for (const reason of blockers) {
      expect(resume(pause)).toBe(false);
      expect([...pause.reasons]).toEqual(remaining);
      expectFrozen(state, pause);

      clearPauseReason(pause, reason);
      remaining.splice(remaining.indexOf(reason), 1);
      expect([...pause.reasons]).toEqual(remaining);
    }

    expectFrozen(state, pause);
    expect(resume(pause)).toBe(true);
    expectOneTick(state, pause);
  });

  it('pauses again when a blocker returns after clearing', () => {
    const { state, pause } = running();
    addPauseReason(pause, 'portrait');
    clearPauseReason(pause, 'portrait');
    addPauseReason(pause, 'portrait');

    expect(resume(pause)).toBe(false);
    expectFrozen(state, pause);
  });

  it('stays out of the saved game, so a restored run is paused by its new session', () => {
    const { state, pause } = running();
    addPauseReason(pause, 'manual');

    const restored = JSON.parse(JSON.stringify(state)) as GameState;
    expect(restored).toStrictEqual(state);
    expect(Object.keys(restored)).toEqual(Object.keys(createGameState(42)));

    const session = createPauseController();
    addPauseReason(session, 'restored');
    expectFrozen(restored, session);
    expect(resume(session)).toBe(true);
    expectOneTick(restored, session);
  });
});
