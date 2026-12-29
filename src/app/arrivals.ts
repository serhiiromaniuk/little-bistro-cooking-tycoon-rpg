// The name of the place the active hero has just reached, for a moment (Playtest2 §5 «Words»). Never saved.
import { isTimedPhase } from '../core/clock';
import { isAwaiting } from '../core/movement';
import { findEntry } from '../core/room';
import type { GameState, Walk } from '../core/state';

/** How long a name stays, and how much of that it fades. */
export const NAME_TICKS = 20, NAME_FADE_TICKS = 4;

/** Call `note` after every tick and every command that changed something. */
export function createArrivals(state: GameState) {
  // The bin beside the shelf is reached by a walk to the shelf, and is not the shelf.
  const onTheWay = (walk: Walk | null) => walk && !isAwaiting(walk) ? walk : null;
  const look = () => new Map(state.characters.map(({ id, walk }) => [id, walk && !walk.bin ? onTheWay(walk)?.targetId ?? null : null]));
  let headed = look();
  let shown: { targetId: string; hero: string; from: number } | null = null;
  return {
    note() {
      const { id, cell, walk } = state.characters.find(hero => hero.id === state.activeCharacterId)!;
      if (onTheWay(walk) || shown?.hero !== id || !isTimedPhase(state.phase)) shown = null;
      const targetId = headed.get(id);
      if (targetId && !onTheWay(walk) && findEntry(targetId)!.anchors.some(({ x, y }) => x === cell.x && y === cell.y)) shown = { targetId, hero: id, from: state.tick };
      headed = look();
    },
    /** The place to name at this game time, and how much of the name is left to see: 1, then down to 0. */
    at(time: number) {
      const age = shown ? time - shown.from : -1;
      return shown && age >= 0 && age < NAME_TICKS ? { targetId: shown.targetId, strength: Math.min(1, (NAME_TICKS - age) / NAME_FADE_TICKS) } : null;
    },
  };
}
