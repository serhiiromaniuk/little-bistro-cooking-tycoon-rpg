// The stove (TR §3.3, T12). A pan is plain saved data: what is in it and when it went on. Its stage
// is derived from ticks, so pauses and restores need nothing of their own. Heating reserves nothing.
import { findDish } from '../content/dishes.ts';
import { uncoveredOrders } from './orders.ts';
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

export type HeatRejection = 'not-ready' | 'nothing-to-cook' | 'hands-full';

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

/** Why a hero can do nothing at the stove now, or null. */
export function stoveRejection(state: GameState, cook: CharacterState): HeatRejection | null {
  const pan = state.stations.stove;
  if (!pan) return uncoveredOrders(state).length ? null : 'nothing-to-cook';
  const { stage } = heatOf(pan, state.tick);
  if (stage === 'heating') return 'not-ready';
  return stage !== 'burnt' && cook.carrying ? 'hands-full' : null;
}

/**
 * The one obvious thing a hero at the stove does now: cook for the first uncovered order, take the
 * dish into empty hands, or throw a burnt one away. Call only when `stoveRejection` is null.
 */
export function useStove(state: GameState, cook: CharacterState): HeatEvent[] {
  const pan = state.stations.stove;
  const characterId = cook.id;
  if (!pan) {
    const { dishId } = uncoveredOrders(state)[0]!;
    state.stations.stove = { dishId, startTick: state.tick };
    return [{ type: 'DISH_LOADED', characterId, dishId }];
  }
  const { doneness } = heatOf(pan, state.tick);
  state.stations.stove = null;
  const { dishId } = pan;
  if (doneness === null) return [{ type: 'DISH_DISCARDED', characterId, dishId }];
  cook.carrying = { dishId, doneness };
  return [{ type: 'DISH_TAKEN', characterId, dishId, doneness }];
}
