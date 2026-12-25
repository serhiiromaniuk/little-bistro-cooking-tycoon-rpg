import type { GameState } from './state.ts';

/** Wash plates first, unless the last clean cup is already in use. */
export function washWare(state: GameState): boolean {
  const { plate, cup } = state.wares;
  const ware = cup.clean === 0 && cup.dirty > 0 ? cup : plate.dirty > 0 ? plate : cup;
  if (!ware.dirty) return false;
  ware.dirty--;
  ware.clean++;
  return true;
}

export function hasDirtyWare(state: GameState): boolean {
  return state.wares.plate.dirty + state.wares.cup.dirty > 0;
}
