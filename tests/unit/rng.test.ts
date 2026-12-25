import { describe, expect, it } from 'vitest';
import { drawInt } from '../../src/core/rng';
import { createGameState, type GameState } from '../../src/core/state';

describe('seeded random draws', () => {
  it('pins the Mulberry32 sequence from seed zero', () => {
    const state = createGameState(0);
    expect(Array.from({ length: 6 }, () => drawInt(state, 2 ** 32))).toEqual([
      1144304738, 1416247, 958946056, 627933444, 2007157716, 2340967985,
    ]);
  });

  it('accepts the full seed range and rejects invalid seeds', () => {
    expect(createGameState(0).rngState).toBe(0);
    expect(createGameState(0xffff_ffff).rngState).toBe(0xffff_ffff);
    for (const seed of [-1, 2 ** 32, 1.5, NaN, Infinity]) {
      expect(() => createGameState(seed)).toThrow(RangeError);
    }
  });

  it('produces bounded integers and distinct sequences for different seeds', () => {
    const a = createGameState(1);
    const b = createGameState(2);
    const first = Array.from({ length: 100 }, () => drawInt(a, 7));
    const second = Array.from({ length: 100 }, () => drawInt(b, 7));
    expect(first.every((value) => Number.isInteger(value) && value >= 0 && value < 7)).toBe(true);
    expect(first).not.toEqual(second);
    expect(drawInt(a, 1)).toBe(0);
  });

  it('rejects invalid bounds without changing state', () => {
    const state = createGameState(0);
    const original = structuredClone(state);
    for (const bound of [0, -1, 1.5, 2 ** 32 + 1, NaN, Infinity]) {
      expect(() => drawInt(state, bound)).toThrow(RangeError);
      expect(state).toEqual(original);
    }
  });

  it('retries values in the incomplete high end of a bounded range', () => {
    const state = createGameState(1);
    expect(drawInt(state, 2 ** 31 + 1)).toBe(11749833);
    expect(state.rngState).toBe((1 + 2 * 0x6d2b79f5) >>> 0);
  });

  it('continues with the same draws and state after JSON restoration', () => {
    const state = createGameState(12345);
    for (let i = 0; i < 5; i += 1) drawInt(state, 2 ** 31 + 1);
    const restored = JSON.parse(JSON.stringify(state)) as GameState;
    const bounds = [7, 2 ** 31 + 1, 1, 2 ** 32, 23];
    expect(bounds.map((bound) => drawInt(restored, bound)))
      .toEqual(bounds.map((bound) => drawInt(state, bound)));
    expect(restored).toEqual(state);
  });
});
