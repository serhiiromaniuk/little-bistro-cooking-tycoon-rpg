// The stove (TR §3.3, T12). A pan is plain saved data: what is in it and when it went on. Its stage
// is derived from ticks, so pauses and restores need nothing of their own. Heating reserves nothing.
// Any recipe's `heat` step happens here (T14).
import { isOut, SLOW_PERCENT, stoveSlowUntil } from './breakdowns.ts';
import { heatTimes, stationChange, type Fitted } from './modifications.ts';
import { temporaryFix } from '../content/modifications.ts';
import { TICKS_PER_GAME_HOUR } from './shift.ts';
import { post } from './ledger.ts';
import { findDish } from '../content/dishes.ts';
import { nextStep } from './recipes.ts';
import type { CharacterState, Food, GameState, HeroId, Pan } from './state.ts';
import { STOVE_SLOTS, type StoveSlot } from '../content/layout.ts';

/** GDD §5: doneness is 100 while ready and falls to 40 at the edge of burning, where tea stays. */
const DONENESS_LOST = 60;

export type Heat =
  | { stage: 'heating' | 'burnt'; doneness: null }
  | { stage: 'ready' | 'overcooking'; doneness: number };

export type HeatStage = Heat['stage'];

/** What the player is shown: the stage, or with F04 `soon` for the last moments of heating. */
export type StoveSign = HeatStage | 'soon';

/** How long before readiness F04 warns. */
export const WARNING_TICKS = 20;

export type HeatEvent =
  | { type: 'DISH_LOADED'; characterId: HeroId; dishId: string }
  | { type: 'DISH_TAKEN'; characterId: HeroId; dishId: string; doneness: number }
  | { type: 'DISH_DISCARDED'; characterId: HeroId; dishId: string; costMinor: number };

export type HeatRejection = 'take-first' | 'not-ready' | 'hands-full';

/** What a burner does to the pan on it: its fitting (D09) and a breakdown. */
export interface Burner {
  slot: StoveSlot;
  fitted: Fitted;
  /** The tick until which it heats weakly, from `stoveSlowUntil`. */
  slowUntil: number;
  patches?: readonly number[];
  /** What skills add to its heating time, from `stationChange`. */
  change?: number;
}

const PLAIN: Burner = { slot: 'stove', fitted: {}, slowUntil: 0 };

export function burnerOf(state: Pick<GameState, 'seed' | 'day' | 'items' | 'repairTick' | 'fitted' | 'tick' | 'patchTicks' | 'skills'>, slot: StoveSlot): Burner {
  return { slot, fitted: state.fitted, slowUntil: stoveSlowUntil(state, slot), patches: state.patchTicks, change: stationChange(state.skills) };
}

/**
 * Ticks from going on to ready. Until `slowUntil` a weak stove gives only part of the heat, so what
 * a pan had before its repair is kept.
 */
export function heatingTicksOf({ food, startTick }: Pan, { slot, fitted, slowUntil, patches = [], change = 0 }: Burner = PLAIN): number {
  const dish = findDish(food.dishId)!;
  const { heatingTicks } = heatTimes(dish, fitted, slot, change);
  const allWeak = heatTimes(dish, fitted, slot, change + SLOW_PERCENT - 100).heatingTicks;
  // Accumulate exact integer heat units across weak and paid intervals, stopping as soon as ready.
  let at = startTick, remaining = heatingTicks * allWeak;
  const segments = [...patches.flatMap(t => [t, t + temporaryFix.holdHours * TICKS_PER_GAME_HOUR]), slowUntil]
    .filter(t => t > startTick && t < slowUntil).sort((a, b) => a - b);
  if (slowUntil > startTick && Number.isFinite(slowUntil)) segments.push(slowUntil);
  segments.push(Infinity);
  for (const end of segments) {
    const patched = patches.some(t => at >= t && at < t + temporaryFix.holdHours * TICKS_PER_GAME_HOUR);
    const rate = at >= slowUntil || patched ? allWeak : heatingTicks;
    const duration = Math.ceil(remaining / rate);
    if (duration <= end - at) return at - startTick + duration;
    remaining -= (end - at) * rate;
    at = end;
  }
  throw new Error('Unreachable heat interval');
}

/**
 * Notes how far each pan left on a burner has come and returns what restores it once the day has
 * changed, so that the new day's fault, or yesterday's repair being forgotten, does not rewrite it.
 */
export function keepHeat(state: GameState): () => void {
  const kept = STOVE_SLOTS.flatMap(slot => {
    const pan = state.stations[slot];
    return pan ? [{ slot, pan, onStove: state.tick - pan.startTick, heating: heatingTicksOf(pan, burnerOf(state, slot)) }] : [];
  });
  return () => {
    for (const { slot, pan, onStove, heating } of kept) {
      const next = heatingTicksOf({ food: pan.food, startTick: state.tick }, burnerOf(state, slot));
      // A heating pan keeps its share of the way, a ready one the time it has stood.
      const since = onStove < heating ? Math.floor((onStove * next) / heating) : next + onStove - heating;
      pan.startTick = Math.max(0, state.tick - since);
    }
  };
}

/** Ticks until the food in a pan is ready, 0 once it is. */
export const heatingLeftTicks = (pan: Pan, tick: number, burner: Burner): number => Math.max(0, pan.startTick + heatingTicksOf(pan, burner) - tick);

/** The stage of a pan at a tick, on its burner from `burnerOf`. */
export function heatOf(pan: Pan, tick: number, skills: readonly string[] = [], burner: Burner = PLAIN): Heat {
  const dish = findDish(pan.food.dishId)!;
  const { readyTicks, overcookingTicks } = heatTimes(dish, burner.fitted, burner.slot);
  const heatingTicks = heatingTicksOf(pan, burner);
  const onStove = tick - pan.startTick;
  if (onStove < heatingTicks) return { stage: 'heating', doneness: null };
  // Each skill adds its share of the base window.
  const extraTicks = (skills.includes('F03') ? Math.floor(dish.readyTicks * 0.15) : 0) + (skills.includes('F04') ? Math.floor(dish.readyTicks * 0.1) : 0);
  const over = onStove - heatingTicks - readyTicks - extraTicks;
  if (over < 0) return { stage: 'ready', doneness: 100 };
  if (over < overcookingTicks) return { stage: 'overcooking', doneness: 100 - Math.floor((DONENESS_LOST * over) / overcookingTicks) };
  return dish.burns ? { stage: 'burnt', doneness: null } : { stage: 'overcooking', doneness: 100 - DONENESS_LOST };
}

/** The warning changes nothing for the food: a `soon` pan is still heating. */
export function stoveSign(pan: Pan, tick: number, skills: readonly string[] = [], burner: Burner = PLAIN): StoveSign {
  const { stage } = heatOf(pan, tick, skills, burner);
  const left = pan.startTick + heatingTicksOf(pan, burner) - tick;
  return stage === 'heating' && skills.includes('F04') && left <= WARNING_TICKS ? 'soon' : stage;
}

/** Whether the hero holds food whose next step is the stove. */
const holdsRaw = ({ carrying }: CharacterState) => carrying !== null && nextStep(carrying) === 'heat';

/** Why a hero can do nothing at the stove now, or null. */
export function stoveRejection(state: GameState, cook: CharacterState, slot: StoveSlot = 'stove'): HeatRejection | null {
  // Nobody cooks with dirty ware in their hands.
  if (cook.load) return 'hands-full';
  const pan = state.stations[slot];
  if (!pan) return holdsRaw(cook) ? null : cook.carrying ? 'hands-full' : 'take-first';
  const { stage } = heatOf(pan, state.tick, state.skills, burnerOf(state, slot));
  if (stage === 'heating') return 'not-ready';
  // Food that goes on next changes places with the dish that comes off.
  return stage !== 'burnt' && cook.carrying && (!holdsRaw(cook) || isOut(state, slot)) ? 'hands-full' : null;
}

/**
 * Put the food in hands on the burner, lift it, swap it or discard a burnt dish.
 * Call only when `stoveRejection` is null.
 */
export function useStove(state: GameState, cook: CharacterState, slot: StoveSlot = 'stove'): HeatEvent[] {
  const pan = state.stations[slot];
  const characterId = cook.id;
  if (!pan) {
    if (!holdsRaw(cook)) return [];
    const food = cook.carrying!;
    cook.carrying = null;
    state.stations[slot] = { food, startTick: state.tick };
    return [{ type: 'DISH_LOADED', characterId, dishId: food.dishId }];
  }
  const { doneness } = heatOf(pan, state.tick, state.skills, burnerOf(state, slot));
  state.stations[slot] = null;
  const { food } = pan;
  const { dishId } = food;
  if (doneness === null) {
    if (food.costMinor) post(state, 'waste', food.costMinor, dishId);
    return [{ type: 'DISH_DISCARDED', characterId, dishId, costMinor: food.costMinor }];
  }
  const raw = cook.carrying;
  cook.carrying = { ...food, stepsDone: food.stepsDone + 1, doneness };
  const taken: HeatEvent = { type: 'DISH_TAKEN', characterId, dishId, doneness };
  if (!raw || isOut(state, slot)) return [taken];
  state.stations[slot] = { food: raw, startTick: state.tick };
  return [taken, { type: 'DISH_LOADED', characterId, dishId: raw.dishId }];
}
