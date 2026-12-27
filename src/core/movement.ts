// Hero walks and target reservations (TR §3.3). A walk is plain saved data that ticks advance.
// A hero's walk and task are its reservations, so ending them releases the target. Heroes do not
// block each other.
import { heroRoles, RACK_ENTRY_ID } from '../content/heroes.ts';
import type { ZoneId } from '../content/layout.ts';
import { isTable, roomOf } from './room.ts';
import { inZone, isInstalled, worksAt, type CharacterState, type GameState, type WorkerState } from './state.ts';

/** TUNE: one cell in 0.3 s. */
export const TICKS_PER_CELL = 3;

export type WalkRejection = 'unknown-target' | 'other-hero' | 'target-reserved' | 'already-walking' | 'unreachable';

/**
 * The hero or worker whose walk or task holds the target. The rack's two sides are held apart, so for
 * it `side` leaves out whoever is at, or heading to, the other one.
 */
export function ownerOf(state: GameState, targetId: string, side?: ZoneId): CharacterState | WorkerState | undefined {
  return [...state.characters, ...state.staff].find(({ cell, walk, task }) => (walk?.targetId === targetId || task?.targetId === targetId)
    && (targetId !== RACK_ENTRY_ID || !side || inZone(side, walk?.path.at(-1) ?? cell)));
}

/**
 * Sends a hero to a target, replacing any current walk in one change. A begun step is finished
 * first, so the hero never jumps. Returns whether anything changed, or why nothing did.
 */
export function orderWalk(state: GameState, character: CharacterState, targetId: string): boolean | WalkRejection {
  if (!isInstalled(state, targetId)) return 'unknown-target';
  if (!worksAt(character.id, targetId)) return 'other-hero';
  const owner = ownerOf(state, targetId, heroRoles[character.id].zone);
  if (owner && owner !== character && !isTable(targetId)) return 'target-reserved';
  // A hero who owns the target without walking there is already at work on it.
  if (owner === character) return character.walk?.targetId === targetId ? 'already-walking' : false;
  const begun = character.walk && character.walk.stepTicks > 0 ? character.walk : null;
  const route = roomOf(state).paths.pathToEntry(begun ? begun.path[0]! : character.cell, targetId, heroRoles[character.id].zone);
  if (!route) return 'unreachable';
  const path = begun ? route : route.slice(1);
  // Already standing where the target is used: there is nothing to walk or reserve.
  if (path.length === 0 && !character.walk) return false;
  character.walk = path.length > 0 ? { targetId, path, stepTicks: begun?.stepTicks ?? 0 } : null;
  return true;
}

/** Releases the reserved target and returns its ID, or null if there was none. */
export function cancelWalk(character: CharacterState): string | null {
  const { walk } = character;
  if (!walk || walk.targetId === null) return null;
  character.walk = walk.stepTicks > 0 ? { targetId: null, path: [walk.path[0]!], stepTicks: walk.stepTicks } : null;
  return walk.targetId;
}

/** Moves everyone who is walking by one tick. */
export function advanceWalks(state: GameState): void {
  for (const character of [...state.characters, ...state.staff]) {
    const { walk } = character;
    if (!walk) continue;
    walk.stepTicks += 1;
    if (walk.stepTicks < TICKS_PER_CELL) continue;
    character.cell = walk.path.shift()!;
    walk.stepTicks = 0;
    if (walk.path.length === 0) character.walk = null;
  }
}
