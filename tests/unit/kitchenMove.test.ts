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
  it('is the dish and the number Lev takes up there, with three orders', () => {
    const state = kitchen('fried-eggs', 'toast', 'salad');
    expect(preview(state, 'stove')).toEqual(['start', 'fried-eggs', 1]);
    expect(preview(state, 'counter')).toEqual(['start', 'toast', 2]);
    expect(preview(state, 'cutting-board')).toEqual(['start', 'salad', 3]);
    expect(preview(state, 'sink')).toBeNull();
    for (const [command, stationId, dishId] of [[assemble, 'counter', 'toast'], [chop, 'cutting-board', 'salad']] as const) {
      const run = structuredClone(state);
      expect(dispatch(run, pause, command).accepted).toBe(true);
      expect(arrive(run, stationId)).toEqual(preview(state, stationId));
      expect(lev(run).task).toMatchObject({ dishId, stage: 'working' });
      expect(preview(run, stationId)).toEqual(['work', dishId, preview(state, stationId)![2]]);
    }
    expect(dispatch(state, pause, toStove).accepted).toBe(true);
    expect(arrive(state, 'stove')).toEqual(['start', 'fried-eggs', 1]);
    expect(state.stations.stove!.food.dishId).toBe('fried-eggs');
  });

  it('passes over a first order that cannot start there', () => {
    const state = kitchen('salad', 'toast');
    expect(preview(state, 'counter')).toEqual(['start', 'toast', 2]);
    expect(preview(state, 'stove')).toBeNull();
    expect(dispatch(state, pause, toStove).accepted).toBe(false);
    expect(dispatch(state, pause, assemble).accepted).toBe(true);
    arrive(state, 'counter');
    expect(lev(state).task!.dishId).toBe('toast');
  });

  it('shows the second of two orders of one dish while the first is being made', () => {
    const state = kitchen('tea', 'tea');
    state.stations.stove = pan(state.tick, 'tea');
    state.items.push('second-burner');
    expect(preview(state, 'stove2')).toEqual(['start', 'tea', 2]);
    // A busy stove that would refuse him shows nothing.
    expect(preview(state, 'stove')).toBeNull();
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'stove2' }).accepted).toBe(true);
    arrive(state, 'stove2');
    expect(state.stations.stove2!.food.dishId).toBe('tea');

    const toasts = kitchen('toast', 'toast');
    expect(dispatch(toasts, pause, assemble).accepted).toBe(true);
    arrive(toasts, 'counter');
    expect(preview(toasts, 'counter')).toEqual(['work', 'toast', 1]);
    expect(orderTickets(toasts).map(({ who }) => who)).toEqual(['Лев збирає', undefined]);
  });

  it('puts the food in full hands first, and shows nothing where he would be refused', () => {
    const state = kitchen('fried-eggs', 'toast');
    lev(state).carrying = { ...raw('toast'), stepsDone: 1, worked: 210 };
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
    const state = kitchen('fried-eggs', 'tea');
    expect(dispatch(state, pause, toStove).accepted).toBe(true);
    step(state, pause);
    expect(preview(state, 'stove')).toEqual(['start', 'fried-eggs', 1]);
    expect(orderTickets(state).map(({ who }) => who)).toEqual(['Лев іде', undefined]);
    dispatch(state, pause, { type: 'PRIORITIZE_ORDER', orderId: state.orders[1]!.id });
    expect(preview(state, 'stove')).toEqual(['start', 'tea', 1]);
    expect(orderTickets(state).map(({ dishId, who }) => [dishId, who])).toEqual([['tea', 'Лев іде'], ['fried-eggs', undefined]]);
    expect(arrive(state, 'stove')).toEqual(['start', 'tea', 1]);
    expect(state.stations.stove!.food.dishId).toBe('tea');
    expect(orderTickets(state)[0]!.who).toBe('На плиті');
  });

  it('judges a tap as his arrival does: what he holds for the work he leaves is free', () => {
    // One egg's worth of butter: the pancake he mixes holds it, and the eggs are next.
    const state = kitchen('pancakes', 'fried-eggs');
    state.batches = [{ id: 'flour', ingredientId: 'flour', count: 1, unitCostMinor: 1, expiresDay: 9 }, { id: 'eggs', ingredientId: 'eggs', count: 1, unitCostMinor: 1, expiresDay: 9 }, { id: 'milk', ingredientId: 'milk', count: 1, unitCostMinor: 1, expiresDay: 9 }, { id: 'butter', ingredientId: 'butter', count: 1, unitCostMinor: 1, expiresDay: 9 }];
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
    lev(state).carrying = { ...raw('pasta'), stepsDone: 1, worked: 240 };
    const session = createSession(() => {}, { state });
    expect(kitchenOf(session).step).toBeNull();
    // The cut pasta can go on the burner, or wait on the shelf.
    expect(session.roomMarks().stations).toEqual(['shelf', 'stove'].map(stationId => ({ stationId, kind: 'put', dishId: 'pasta', number: 1 })));
    session.walkTo('stove');
    expect(kitchenOf(session).step).toBe('несе пасту з томатами до плити');
    expect(kitchenOf(session).tickets[0]!.who).toBe('Лев несе');

    const counter = createSession(() => {}, { state: kitchen('toast') });
    counter.walkTo('counter');
    expect(kitchenOf(counter).step).toBe('іде збирати тост із сиром');
    ticks(counter, 30);
    expect(kitchenOf(counter).step).toBe('збирає тост із сиром');
  });

  it('says that half-done work was dropped, but not for a walk that had not started it', () => {
    const session = createSession(() => {}, { state: kitchen('toast', 'fried-eggs') });
    session.walkTo('counter');
    session.walkTo('stove');
    expect(session.message()).toBeNull();
    session.walkTo('counter');
    ticks(session, 40);
    session.walkTo('stove');
    expect(session.message()).toBe('Збирання кинуто, почни спочатку');
  });

  it('says it when another task takes the place of the work', () => {
    const state = kitchen('toast', 'salad');
    const events: StepEvent[] = [];
    dispatch(state, pause, assemble);
    for (let i = 0; i < 40; i++) step(state, pause, events);
    expect(lev(state).task!.progress).toBeGreaterThan(0);
    expect(dispatch(state, pause, chop).events).toContainEqual({ type: 'STEP_DROPPED', characterId: 'hero-1', operationId: 'assemble' });
  });
});
