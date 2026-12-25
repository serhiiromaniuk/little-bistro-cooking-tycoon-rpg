import { describe, expect, it } from 'vitest';
import { dispatch } from '../../src/core/commands';
import { addPauseReason, createPauseController, isPaused } from '../../src/core/pause';
import { createGameState, type Phase } from '../../src/core/state';
import { createFrameDriver } from '../../src/platform/driver';

function session() {
  const state = createGameState(42);
  const pause = createPauseController();
  return { state, pause, driver: createFrameDriver(state, pause) };
}

/** A session with its baseline taken at `start`. */
function started(start = 1000) {
  const game = session();
  expect(game.driver.frame(start)).toBe(0);
  return game;
}

/** Delivers frames at `hz` for `ms` after the baseline and returns the ticks of each frame. */
function play(hz: number, ms: number, start = 1234.567): { ticks: number; perFrame: number[] } {
  const { state, driver } = started(start);
  const perFrame: number[] = [];
  for (let i = 1; i <= (ms * hz) / 1000; i += 1) perFrame.push(driver.frame(start + (i * 1000) / hz));
  return { ticks: state.tick, perFrame };
}

describe('frame driver (TR §3.2)', () => {
  it('takes a baseline from the first frame, whatever its timestamp', () => {
    const { state, pause, driver } = session();

    expect(driver.frame(987_654)).toBe(0);
    expect(state.tick).toBe(0);
    expect(isPaused(pause)).toBe(false);
  });

  it('keeps the remainder between frames', () => {
    const { driver } = started(0);

    expect(driver.frame(99)).toBe(0);
    expect(driver.frame(100)).toBe(1);
    expect(driver.frame(250)).toBe(1);
    expect(driver.frame(300)).toBe(1);
  });

  it('exposes the remaining tick fraction and clears it on reset', () => {
    const { driver } = started(0);
    driver.frame(150);
    expect(driver.fraction()).toBeCloseTo(0.5);
    driver.reset();
    expect(driver.fraction()).toBe(0);
  });

  it.each([30, 60, 120])('steps 10 times a second at %i Hz', (hz) => {
    for (const seconds of [1, 10, 60]) expect(play(hz, seconds * 1000).ticks).toBe(seconds * 10);
  });

  it('spreads ticks evenly at every frame rate', () => {
    for (const hz of [30, 60, 120]) {
      const { perFrame } = play(hz, 10_000);

      expect(Math.max(...perFrame)).toBe(1);
    }
  });

  it.each([
    [250, 2],
    [251, 2],
    [500, 2],
  ])('accumulates at most 250 ms from a %i ms frame', (gap, ticks) => {
    const { pause, driver } = started(0);

    expect(driver.frame(gap)).toBe(ticks);
    expect(isPaused(pause)).toBe(false);
    // 50 ms of the accumulated 250 remain; the rest of the gap is gone.
    expect(driver.frame(gap + 49)).toBe(0);
    expect(driver.frame(gap + 50)).toBe(1);
  });

  it('steps at most three times in a frame and leaves less than one tick over', () => {
    const { driver } = started(0);
    expect(driver.frame(99)).toBe(0);

    expect(driver.frame(599)).toBe(3); // 99 + 250 = 349 ms
    expect(driver.frame(649)).toBe(0); // 99 ms
    expect(driver.frame(650)).toBe(1);
  });

  it('owes nothing for a frame stamped before the last one', () => {
    const { driver } = started(5000);
    expect(driver.frame(1000)).toBe(0);
    expect(driver.frame(1100)).toBe(1);
  });

  it('discards the debt and latches unexpected-gap above 500 ms', () => {
    const { state, pause, driver } = started(0);
    driver.frame(90);

    expect(driver.frame(591)).toBe(0);
    expect([...pause.reasons]).toEqual(['unexpected-gap']);
    expect(isPaused(pause)).toBe(true);
    expect(driver.frame(691)).toBe(0);
    expect(state.tick).toBe(0);

    expect(dispatch(state, pause, { type: 'RESUME' }).accepted).toBe(true);
    driver.reset();
    expect(driver.frame(791)).toBe(0);
    // Neither the 90 ms before the gap nor anything during it is owed.
    expect(driver.frame(890)).toBe(0);
    expect(driver.frame(891)).toBe(1);
  });

  it('takes a slow first draw for loading, not for an interruption', () => {
    const { state, pause, driver } = started(0);

    expect(driver.frame(1500)).toBe(0);
    expect(isPaused(pause)).toBe(false);
    expect(driver.frame(1600)).toBe(1);
    // Frames flow now, so the same gap interrupts.
    expect(driver.frame(3100)).toBe(0);
    expect([...pause.reasons]).toEqual(['unexpected-gap']);
    expect(state.tick).toBe(1);
  });

  it('adds no ticks for a five-minute gap or the first resumed frame', () => {
    const { state, pause, driver } = started(0);
    for (let now = 100; now <= 1000; now += 100) driver.frame(now);
    const resumedAt = 1000 + 5 * 60_000;

    expect(driver.frame(resumedAt)).toBe(0);
    expect([...pause.reasons]).toEqual(['unexpected-gap']);
    dispatch(state, pause, { type: 'RESUME' });
    driver.reset();
    expect(driver.frame(resumedAt + 200)).toBe(0);
    expect(state.tick).toBe(10);
    expect(driver.frame(resumedAt + 300)).toBe(1);
  });

  it.each([200, 5 * 60_000])('owes nothing for a %i ms pause with no frames during it', (length) => {
    const { state, pause, driver } = started(0);
    driver.frame(90);

    dispatch(state, pause, { type: 'PAUSE' });
    driver.reset();
    dispatch(state, pause, { type: 'RESUME' });
    driver.reset();

    expect(driver.frame(90 + length)).toBe(0);
    expect(isPaused(pause)).toBe(false);
    expect(driver.frame(90 + length + 99)).toBe(0);
    expect(driver.frame(90 + length + 100)).toBe(1);
  });

  it('resets itself on frames delivered while paused', () => {
    const { state, pause, driver } = started(0);
    driver.frame(90);
    addPauseReason(pause, 'manual');

    for (let now = 190; now <= 2000; now += 100) expect(driver.frame(now)).toBe(0);
    dispatch(state, pause, { type: 'RESUME' });

    expect(driver.frame(2090)).toBe(0);
    expect(driver.frame(2189)).toBe(0);
    expect(driver.frame(2190)).toBe(1);
  });

  it.each<Phase>(['evening', 'night'])('neither steps nor latches a gap in %s', (phase) => {
    const { state, pause, driver } = started(0);
    driver.frame(90);
    state.phase = phase;

    expect(driver.frame(190)).toBe(0);
    expect(driver.frame(60_000)).toBe(0);
    expect(isPaused(pause)).toBe(false);

    state.phase = 'morning';
    expect(driver.frame(60_100)).toBe(0);
    expect(driver.frame(60_200)).toBe(1);
    expect(state.tick).toBe(1);
  });
});
