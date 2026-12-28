// Guests seated with an accepted order, for tests that need something to cook, and food at each stage.
import { findDish } from '../../src/content/dishes';
import { startLayout } from '../../src/content/layout';
import { chooseDish, newFood } from '../../src/core/recipes';
import { ingredients } from '../../src/content/ingredients';
import { WARE_SUPPLY, type Food, type GameState, type Pan } from '../../src/core/state';
import { fullPatience, type Guest } from '../../src/core/guests';
import { sinkJob, takesFromRack, WARE_KINDS, waresInUse } from '../../src/core/wares';
import { dispatch, type Command } from '../../src/core/commands';
import { step, type StepEvent } from '../../src/core/clock';
import { createPauseController } from '../../src/core/pause';
import type { HeroId } from '../../src/core/state';

/** What one portion costs at list prices. */
export function costOf(dishId: string): number {
  return findDish(dishId)!.ingredients.reduce((sum, id) => sum + ingredients.find(item => item.id === id)!.unitCostMinor, 0);
}

/** A portion just started. */
export function raw(dishId = 'fried-eggs'): Food {
  return newFood(dishId, costOf(dishId));
}

/** Eggs off the stove, still to be plated. */
export function cooked(doneness = 100): Food {
  return { ...raw(), stepsDone: 2, doneness };
}

/** A dish ready to serve, assembled and plated passively at tick 0. */
export function plated(doneness = 100, dishId = 'fried-eggs'): Food {
  const { steps } = findDish(dishId)!;
  const worked = 180 * steps.filter(step => step !== 'heat' && step !== 'take').length;
  return { ...raw(dishId), stepsDone: steps.length, worked, doneness, platedTick: 0 };
}

/** Leaves in the clean stacks what is neither at the sink nor in use, so it can be called again later in a shift. */
export function takeWares(state: GameState): GameState {
  const used = waresInUse(state);
  for (const kind of WARE_KINDS) state.wares[kind].clean = WARE_SUPPLY[kind] - state.wares[kind].dirty - used[kind];
  return state;
}

/** A pan that went on at that tick. */
export function pan(startTick: number, dishId = 'fried-eggs'): Pan {
  return { food: raw(dishId), startTick };
}

export function awaitEggs(state: GameState, count = 1): GameState {
  for (const [tableId, cell] of Object.entries(startLayout.guestCells.seats).slice(0, count)) {
    const id = `g${state.day}-${state.guests.length + 1}`;
    state.guests.push({ id, tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: fullPatience('student', 1),
      phase: 'waiting-food', sinceTick: 0, quality: null, ware: null, tableId, cell: { ...cell }, path: [], stepTicks: 0 });
    state.orders.push({ id, guestId: id, dishId: 'fried-eggs', priceMinor: 7000 });
  }
  return state;
}

/** One guest waiting for a toast, which is assembled at the counter first. */
export function awaitToast(state: GameState): GameState {
  awaitEggs(state);
  Object.assign(state.orders[0]!, { dishId: 'toast', priceMinor: findDish('toast')!.priceMinor });
  return state;
}

/** Sets the generator so that this guest's next order is that dish. */
export function wantDish(state: GameState, guest: Guest, dishId: string): void {
  let rngState = 0;
  while (chooseDish({ ...state, rngState }, guest)!.id !== dishId) rngState += 1;
  state.rngState = rngState;
}

/** Lev's next move in the washing: what is left at the sink, else a trip to the rack; null when neither. */
export function washMove(state: GameState): Command | null {
  const lev = state.characters[0]!;
  if (sinkJob(state, lev)) return { type: 'ASSIGN_TASK', characterId: lev.id, operationId: 'wash' };
  return !lev.carrying && takesFromRack(state, lev) ? { type: 'WALK', characterId: lev.id, targetId: 'rack' } : null;
}

/**
 * «Викинути» and the way it takes: Lev walks to the bin, Mira throws where she is and carries the
 * plate to the rack. Returns all that happened.
 */
export function binLoad(state: GameState, characterId: HeroId = 'hero-1'): StepEvent[] {
  const pause = createPauseController();
  const result = dispatch(state, pause, { type: 'DISCARD_FOOD', characterId });
  if (!result.accepted) throw new Error(result.reason);
  const events = [...result.events] as StepEvent[];
  const hero = state.characters.find(({ id }) => id === characterId)!;
  for (let i = 0; hero.walk && i < 2000; i += 1) if (!step(state, pause, events)) throw new Error('time stands still');
  return events;
}
