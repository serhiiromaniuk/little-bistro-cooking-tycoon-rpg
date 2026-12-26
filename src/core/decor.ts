// The bistro's name and colours, chosen at night (GDD §9). The pieces in the hall are items.
import { DEFAULT_BISTRO_NAME, floorColours, wallColours } from '../content/decor.ts';
import { validName } from './lab.ts';
import type { GameState } from './state.ts';

export interface Bistro { name: string; floor: string; wall: string }
export type DecorRejection = 'wrong-phase' | 'invalid-name' | 'unknown-colour';
export type DecorEvent = { type: 'BISTRO_NAMED'; name: string } | { type: 'HALL_PAINTED'; floor: string; wall: string };

export const startBistro = (): Bistro => ({ name: DEFAULT_BISTRO_NAME, floor: floorColours[0]!.id, wall: wallColours[0]!.id });

export const knownColours = (floor: unknown, wall: unknown): boolean =>
  floorColours.some(({ id }) => id === floor) && wallColours.some(({ id }) => id === wall);

export function nameBistro(state: GameState, name: string): DecorEvent[] | DecorRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!validName(name)) return 'invalid-name';
  if (name === state.bistro.name) return [];
  state.bistro.name = name;
  return [{ type: 'BISTRO_NAMED', name }];
}

/** Paint costs nothing: it changes only the look. */
export function paintHall(state: GameState, floor: string, wall: string): DecorEvent[] | DecorRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!knownColours(floor, wall)) return 'unknown-colour';
  if (floor === state.bistro.floor && wall === state.bistro.wall) return [];
  Object.assign(state.bistro, { floor, wall });
  return [{ type: 'HALL_PAINTED', floor, wall }];
}
