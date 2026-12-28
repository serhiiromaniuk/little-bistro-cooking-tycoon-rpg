// The preview of the order of work: what each station shows is what the core then does there.
import { describe, expect, it } from 'vitest';
import { createSession, type Kitchen } from '../../src/app/session';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { kitchenMove, orderTickets, passPreview } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type Food, type GameState } from '../../src/core/state';
import { awaitEggs, plated, raw, takeWares, pan } from './waiting';

const pause = createPauseController();

/** Guests waiting for these dishes, in this order, and nothing made yet. */
function kitchen(...dishIds: string[]): GameState {
  const state = awaitEggs(createGameState(1), 2);
  state.phase = 'service';
  state.arrivals = [];
  // Day 1 has no vegetables in stock.
  for (const ingredientId of ['tomato', 'cucumber', 'oil', 'pasta'] as const) state.batches.push({ id: ingredientId, ingredientId, count: 5, unitCostMinor: 1, expiresDay: 9 });
  for (const [i, dishId] of dishIds.entries()) {
    if (i >= state.guests.length) {
      const id = `g1-${i + 1}`;
      state.guests.push({ ...state.guests[0]!, id, tableId: `table-${i + 1}` });
      state.orders.push({ ...state.orders[0]!, id, guestId: id });
    }
    state.orders[i]!.dishId = dishId;
  }
  state.guests.length = state.orders.length = dishIds.length;
  return state;
}
const lev = (state: GameState) => state.characters[0]!;
const preview = (state: GameState, stationId: string) => {
  const move = kitchenMove(state, stationId);
  return move && [move.kind, move.dishId, move.number];
};
const assemble = { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' } as const;
const chop = { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' } as const;
const toStove = { type: 'WALK', characterId: 'hero-1', targetId: 'stove' } as const;

/** Ticks until Lev has arrived, and returns the preview as it stood when the core decided. */
function arrive(state: GameState, stationId: string) {
  let seen = preview(state, stationId);
  while (lev(state).walk) {
    seen = preview(state, stationId);
    step(state, pause);
  }
  // A task looks at its station again on the tick it starts.
  if (lev(state).task?.stage === 'walking') {
    seen = preview(state, stationId);
    step(state, pause);
  }
  return seen;
}

describe('the preview of a station', () => {
  it('shows the first order at each source and only the next place after collection', () => {
    const state = kitchen('fried-eggs', 'toast', 'salad');
    expect(preview(state, 'fridge')).toEqual(['start', 'fried-eggs', 1]);
    for (const station of ['stove', 'counter', 'cutting-board', 'sink']) expect(preview(state, station)).toBeNull();
    for (const [dishId, stationId, command] of [['toast', 'counter', assemble], ['salad', 'cutting-board', chop], ['fried-eggs', 'stove', toStove]] as const) {
      const run = kitchen(dishId);
      expect(dispatch(run, pause, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' }).accepted).toBe(true);
      while (lev(run).task) step(run, pause);
      expect(preview(run, stationId)).toEqual(['put', dishId, 1]);
      expect(dispatch(run, pause, command).accepted).toBe(true);
      expect(arrive(run, stationId)).toEqual(['put', dishId, 1]);
      if (stationId === 'stove') expect(run.stations.stove!.food.dishId).toBe(dishId);
      else expect(preview(run, stationId)).toEqual(['work', dishId, 1]);
    }
  });

  it('shows the second order while the first is being made', () => {
    const state = kitchen('tea', 'tea');
    state.stations.stove = pan(state.tick, 'tea');
    state.items.push('second-burner');
    expect(preview(state, 'tea-corner')).toEqual(['start', 'tea', 2]);
    expect(preview(state, 'stove')).toBeNull();
    expect(preview(state, 'stove2')).toBeNull();
    const toasts = kitchen('toast', 'toast');
    lev(toasts).carrying = raw('toast');
    expect(dispatch(toasts, pause, assemble).accepted).toBe(true);
    arrive(toasts, 'counter');
    expect(preview(toasts, 'counter')).toEqual(['work', 'toast', 1]);
    expect(orderTickets(toasts).map(({ who }) => who)).toEqual(['Лев збирає', undefined]);
  });

  it('puts the food in full hands first, and shows nothing where he would be refused', () => {
    const state = kitchen('fried-eggs', 'toast');
    lev(state).carrying = { ...raw('toast'), stepsDone: 2, worked: 210 };
    expect(preview(state, 'stove')).toEqual(['put', 'toast', 2]);
    // The counter has nothing to do with food that needs the stove.
    expect(preview(state, 'counter')).toBeNull();
    expect(dispatch(state, pause, assemble).accepted).toBe(false);
    expect(dispatch(state, pause, toStove).accepted).toBe(true);
    arrive(state, 'stove');
    expect(state.stations.stove!.food.dishId).toBe('toast');

    const full = takeWares(kitchen('fried-eggs', 'salad'));
    lev(full).carrying = plated();
    expect(preview(full, 'counter')).toBeNull();
    expect(preview(full, 'cutting-board')).toBeNull();
    expect(dispatch(full, pause, chop).accepted).toBe(false);
    // Plated food leaves the stove to a new dish.
    expect(preview(full, 'stove')).toBeNull();
  });

  it('changes with «Першим» pressed while Lev walks, and he does what it shows', () => {
    const state = kitchen('fried-eggs', 'toast');
    expect(dispatch(state, pause, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' }).accepted).toBe(true);
    step(state, pause);
    expect(preview(state, 'fridge')).toEqual(['start', 'fried-eggs', 1]);
    expect(orderTickets(state).map(({ who }) => who)).toEqual(['Лев іде', undefined]);
    dispatch(state, pause, { type: 'PRIORITIZE_ORDER', orderId: state.orders[1]!.id });
    expect(preview(state, 'fridge')).toEqual(['start', 'toast', 1]);
    expect(orderTickets(state).map(({ dishId, who }) => [dishId, who])).toEqual([['toast', 'Лев іде'], ['fried-eggs', undefined]]);
    while (lev(state).task) step(state, pause);
    expect(preview(state, 'counter')).toEqual(['put', 'toast', 1]);
  });

  it('judges a tap as his arrival does: what he holds for the work he leaves is free', () => {
    // One egg's worth of butter: the pancake he mixes holds it, and the eggs are next.
    const state = kitchen('pancakes', 'fried-eggs');
    state.batches = [{ id: 'flour', ingredientId: 'flour', count: 1, unitCostMinor: 1, expiresDay: 9 }, { id: 'eggs', ingredientId: 'eggs', count: 1, unitCostMinor: 1, expiresDay: 9 }, { id: 'milk', ingredientId: 'milk', count: 1, unitCostMinor: 1, expiresDay: 9 }, { id: 'butter', ingredientId: 'butter', count: 1, unitCostMinor: 1, expiresDay: 9 }];
    lev(state).carrying = raw('pancakes');
    expect(dispatch(state, pause, assemble).accepted).toBe(true);
    arrive(state, 'counter');
    // With the butter still in his hands the stove refuses the tap, so it shows nothing.
    expect(preview(state, 'stove')).toBeNull();
    expect(dispatch(state, pause, toStove).accepted).toBe(false);
  });

  it('shows the pan he would lift with its ticket, and nothing for a heating one', () => {
    const state = kitchen('fried-eggs');
    state.stations.stove = pan(0);
    expect(preview(state, 'stove')).toBeNull();
    state.tick = 120;
    expect(preview(state, 'stove')).toEqual(['take', 'fried-eggs', 1]);
    lev(state).carrying = raw('tea');
    expect(preview(state, 'stove')).toEqual(['put', 'tea', null]);
  });
});

describe('the pass', () => {
  it('shows the oldest dish somebody waits for with its tables, else the oldest with none', () => {
    const state = takeWares(kitchen('fried-eggs', 'fried-eggs'));
    expect(passPreview(state)).toBeNull();
    const tea: Food = plated(100, 'tea');
    state.pass = [tea, plated()];
    expect(passPreview(state)).toEqual({ place: 1, dishId: 'fried-eggs', tableIds: ['table-1', 'table-2'] });
    state.pass = [tea, plated(100, 'toast')];
    expect(passPreview(state)).toEqual({ place: 0, dishId: 'tea', tableIds: [] });
    state.pass = [tea, plated()];
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'pass' }).accepted).toBe(true);
    while (state.characters[1]!.walk) step(state, pause);
    expect(state.characters[1]!.carrying!.dishId).toBe('fried-eggs');
  });
});

describe('what the player is told', () => {
  const kitchenOf = (session: ReturnType<typeof createSession>) => JSON.parse(session.kitchenSnapshot()) as Kitchen;
  const ticks = (session: ReturnType<typeof createSession>, count: number) => {
    for (let i = 0; i <= count; i++) session.frame(i * 100);
  };

  it('says Lev’s step with its dish, and marks the room', () => {
    const state = kitchen('pasta', 'toast');
    lev(state).carrying = { ...raw('pasta'), stepsDone: 2, worked: 240 };
    const session = createSession(() => {}, { state });
    expect(kitchenOf(session).step).toBe('Постав на плиту');
    // The cut pasta can go on the burner, or wait on the shelf.
    expect(session.roomMarks().stations).toEqual(['shelf', 'stove'].map(stationId => ({ stationId, kind: 'put', dishId: 'pasta', number: 1 })));
    session.walkTo('stove');
    expect(kitchenOf(session).step).toBe('несе пасту з томатами до плити');
    expect(kitchenOf(session).tickets[0]!.who).toBe('Лев несе');

    const toast = kitchen('toast');
    lev(toast).carrying = raw('toast');
    const counter = createSession(() => {}, { state: toast });
    counter.walkTo('counter');
    expect(kitchenOf(counter).step).toBe('несе тост із сиром до стільниці');
    ticks(counter, 30);
    expect(kitchenOf(counter).step).toBe('збирає тост із сиром');
  });

  it('says that half-done work was dropped, but not for a walk that had not started it', () => {
    const state = kitchen('toast', 'fried-eggs');
    lev(state).carrying = raw('toast');
    const session = createSession(() => {}, { state });
    session.walkTo('counter');
    session.walkTo('fridge');
    expect(session.message()).toBeNull();
    session.walkTo('counter');
    ticks(session, 40);
    session.walkTo('shelf');
    expect(session.message()).toBe('Збирання кинуто, почни спочатку');
  });

  it('says it when another task takes the place of the work', () => {
    const state = kitchen('toast', 'salad');
    const events: StepEvent[] = [];
    lev(state).carrying = raw('toast');
    state.wares.plate.dirty = 1;
    dispatch(state, pause, assemble);
    for (let i = 0; i < 40; i++) step(state, pause, events);
    expect(lev(state).task!.progress).toBeGreaterThan(0);
    expect(dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).events).toContainEqual({ type: 'STEP_DROPPED', characterId: 'hero-1', operationId: 'assemble' });
  });
});
