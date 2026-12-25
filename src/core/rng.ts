import type { GameState } from './state.ts';

const UINT32_RANGE = 0x1_0000_0000;

/** Draws an integer in [0, bound), advancing the saved Mulberry32 state. */
export function drawInt(state: Pick<GameState, 'rngState'>, bound: number): number {
  if (!Number.isInteger(bound) || bound < 1 || bound > UINT32_RANGE) {
    throw new RangeError('Bound must be an integer from 1 through 2^32');
  }

  // Discard the incomplete high end of the 32-bit range to avoid modulo bias.
  const limit = UINT32_RANGE - (UINT32_RANGE % bound);
  let value: number;
  do {
    state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
    let mixed = state.rngState;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    value = (mixed ^ (mixed >>> 14)) >>> 0;
  } while (value >= limit);
  return value % bound;
}
