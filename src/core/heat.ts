// The stove (TR §3.3, T12). A pan is plain saved data: what is in it and when it went on. Its stage
// is derived from ticks, so pauses and restores need nothing of their own. Heating reserves nothing.
import { dishes, findDish } from '../content/dishes.ts';
import type { CharacterState, GameState, HeroId, Pan } from './state.ts';

/** Layout entry of the stove; a walk to it is the order to use it. */
export const STOVE_ID = 'stove';

/** GDD §5: doneness is 100 while ready and falls to 40 at the edge of burning. */
const DONENESS_LOST = 60;

export type Heat =
  | { stage: 'heating' | 'burnt'; doneness: null }
  | { stage: 'ready' | 'overcooking'; doneness: number };

export type HeatStage = Heat['stage'];

export type HeatEvent =
  | { type: 'DISH_LOADED'; characterId: HeroId; dishId: string }
  | { type: 'DISH_TAKEN'; characterId: HeroId; dishId: string; doneness: number }
  | { type: 'DISH_DISCARDED'; characterId: HeroId; dishId: string };

export type HeatRejection = 'not-ready';

/** The stage of a pan at a tick. */
export function heatOf({ dishId, startTick }: Pan, tick: number): Heat {
  const { heatingTicks, readyTicks, overcookingTicks } = findDish(dishId)!;
  const onStove = tick - startTick;
  if (onStove < heatingTicks) return { stage: 'heating', doneness: null };
  const over = onStove - heatingTicks - readyTicks;
  if (over < 0) return { stage: 'ready', doneness: 100 };
  if (over < overcookingTicks) return { stage: 'overcooking', doneness: 100 - Math.floor((DONENESS_LOST * over) / overcookingTicks) };
  return { stage: 'burnt', doneness: null };
}

/**
 * The one obvious thing a hero at the stove does now: put the dish on, take it off, or throw a
 * burnt one away. A dish still heating is left alone.
 */
export function useStove(state: GameState, cook: CharacterState): HeatEvent[] {
  const pan = state.stations.stove;
  const characterId = cook.id;
  if (!pan) {
    const dishId = dishes[0]!.id;
    state.stations.stove = { dishId, startTick: state.tick };
    return [{ type: 'DISH_LOADED', characterId, dishId }];
  }
  const heat = heatOf(pan, state.tick);
  if (heat.stage === 'heating') return [];
  state.stations.stove = null;
  const { dishId } = pan;
  return heat.doneness === null
    ? [{ type: 'DISH_DISCARDED', characterId, dishId }]
    : [{ type: 'DISH_TAKEN', characterId, dishId, doneness: heat.doneness }];
}
