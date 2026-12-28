// The shelf takes one load that is not plated (Playtest2 §3 rule 6).
import { describe, expect, it } from 'vitest';
import { createSession, type Kitchen } from '../../src/app/session';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { CLOSING_TICKS } from '../../src/core/day';
import { closeBooks } from '../../src/core/ledger';
import { kitchenMove, orderTickets } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { expiryOf } from '../../src/core/stock';
import { createGameState, type Food, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, cooked, pan, plated, raw, takeWares } from './waiting';

const pause = createPauseController();

/** Guests waiting for these dishes, in this order, with everything they take in stock. */
function kitchen(...dishIds: string[]): GameState {
  // The room has two tables; a third guest only needs a ticket.
  const state = awaitEggs(createGameState(1), Math.min(2, dishIds.length));
  for (let i = 2; i < dishIds.length; i += 1) {
    const id = `g1-${i + 1}`;
    state.guests.push({ ...state.guests[0]!, id, tableId: `table-${i + 1}` });
    state.orders.push({ ...state.orders[0]!, id, guestId: id });
  }
  state.phase = 'service';
  state.tick = 1000;
  state.phaseStartTick = 1000;
  for (const ingredientId of ['tomato', 'cucumber', 'oil', 'pasta', 'carrot', 'potato', 'water', 'broth'] as const) {
    state.batches.push({ id: `test-${ingredientId}`, ingredientId, count: 5, unitCostMinor: 100, expiresDay: expiryOf(ingredientId, 0) });
  }
  dishIds.forEach((dishId, i) => { state.orders[i]!.dishId = dishId; });
  return state;
}
const lev = (state: GameState) => state.characters[0]!;
const chop = { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' } as const;
const assemble = { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' } as const;
const toStove = { type: 'WALK', characterId: 'hero-1', targetId: 'stove' } as const;
const toShelf = { type: 'WALK', characterId: 'hero-1', targetId: 'shelf' } as const;
const toPass = { type: 'WALK', characterId: 'hero-1', targetId: 'pass' } as const;
const shelveAndTake = { type: 'SHELVE_AND_TAKE', characterId: 'hero-1', targetId: 'stove' } as const;
/** Pasta cut and in his hands, its ticket the first. */
const cutPasta = (): Food => ({ ...raw('pasta'), stepsDone: 2, worked: 210 });
/** A toast on a tray, as the pickup leaves it. */
const pickedToast = (): Food => (raw('toast'));
/** Eggs that have been ready for a moment, on the stove. */
const readyPan = (state: GameState) => { state.stations.stove = pan(state.tick - 121); };
const waste = (state: GameState) => state.ledger.entries.filter(({ kind }) => kind === 'waste');

/** Ticks until Lev has done what he was asked to. */
function finish(state: GameState, events: StepEvent[] = []): StepEvent[] {
  while (lev(state).walk || lev(state).task) step(state, pause, events);
  return events;
}
function run(state: GameState, command: Command): StepEvent[] {
  const result = dispatch(state, pause, command);
  expect(result).toMatchObject({ accepted: true });
  return finish(state, [...result.events] as StepEvent[]);
}

describe('the shelf', () => {
  it('lets Lev cut and plate a salad while the soup heats', () => {
    const state = kitchen('soup', 'pasta', 'salad');
    run(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    run(state, chop);
    run(state, toStove);
    run(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    run(state, chop);
    expect(lev(state).carrying!.dishId).toBe('pasta');
    // Without the place his full hands stop him.
    expect(dispatch(state, pause, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' })).toMatchObject({ accepted: false, reason: 'hands-full' });
    expect(kitchenMove(state, 'shelf')).toMatchObject({ kind: 'put', dishId: 'pasta', number: 2 });

    expect(run(state, toShelf).map(({ type }) => type)).toContain('FOOD_SET_ASIDE');
    expect(lev(state).cell).toEqual({ x: 1, y: 6 });
    expect(state.aside!.dishId).toBe('pasta');
    expect(lev(state).carrying).toBeNull();
    // Its order counts as being cooked, so no station begins another.
    expect(orderTickets(state)[1]).toMatchObject({ state: 'cooking', next: 'Забрати з полиці', who: 'Відкладено' });
    expect(kitchenMove(state, 'fridge')).toMatchObject({ dishId: 'salad', number: 3 });
    expect(kitchenMove(state, 'shelf')).toMatchObject({ kind: 'take', dishId: 'pasta' });

    run(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    run(state, chop);
    run(state, assemble);
    run(state, toPass);
    expect(state.pass.map(({ dishId }) => dishId)).toEqual(['salad']);
    expect(state.stations.stove!.food.dishId).toBe('soup');

    expect(run(state, toShelf).map(({ type }) => type)).toContain('FOOD_TAKEN_BACK');
    expect(state.aside).toBeNull();
    expect(lev(state).carrying!.dishId).toBe('pasta');
  });

  it.each([
    ['raw from the tray', pickedToast()],
    ['cut at the board', cutPasta()],
    ['off the stove', cooked()],
  ])('takes a load %s and gives it back', (_, food) => {
    const state = kitchen(food.dishId);
    lev(state).carrying = food;
    run(state, toShelf);
    expect(state.aside).toEqual(food);
    run(state, toShelf);
    expect(lev(state).carrying).toEqual(food);
    expect(state.aside).toBeNull();
    expect(waste(state)).toEqual([]);
  });

  it('counts a dish off the stove as ready on its ticket', () => {
    const state = kitchen('fried-eggs');
    state.aside = cooked();
    expect(orderTickets(state)[0]).toMatchObject({ state: 'ready', next: 'Забрати з полиці' });
  });

  it('holds one load, and no plated one', () => {
    const state = kitchen('pasta', 'fried-eggs');
    state.aside = cutPasta();
    lev(state).carrying = cooked();
    expect(dispatch(state, pause, toShelf)).toMatchObject({ accepted: false, reason: 'aside-taken' });
    expect(kitchenMove(state, 'shelf')).toBeNull();
    readyPan(state);
    expect(dispatch(state, pause, toStove)).toMatchObject({ accepted: false, reason: 'hands-full' });
    expect(dispatch(state, pause, shelveAndTake).accepted).toBe(false);
    expect(lev(state).walk).toBeNull();

    state.aside = null;
    lev(state).carrying = plated();
    expect(dispatch(state, pause, toShelf)).toMatchObject({ accepted: false, reason: 'nothing-to-set-aside' });
    expect(dispatch(state, pause, shelveAndTake).accepted).toBe(false);
  });

  it('gives no dish to hands that hold dirty ware', () => {
    const state = kitchen('pasta');
    state.aside = cutPasta();
    lev(state).load = ['plate'];
    expect(dispatch(state, pause, toShelf)).toMatchObject({ accepted: false, reason: 'hands-full' });
    expect(kitchenMove(state, 'shelf')).toBeNull();
    state.aside = null;
    expect(dispatch(state, pause, toShelf)).toMatchObject({ accepted: false, reason: 'nothing-to-set-aside' });
    readyPan(state);
    expect(dispatch(state, pause, shelveAndTake).accepted).toBe(false);
  });

  it('keeps the dish when its order is refused, and gives it to the next one', () => {
    const state = kitchen('pasta');
    lev(state).carrying = cutPasta();
    run(state, toShelf);
    expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: state.orders[0]!.id }).accepted).toBe(true);
    expect(state.aside!.dishId).toBe('pasta');
    expect(waste(state)).toEqual([]);
    state.orders.push({ id: 'g1-9', guestId: 'g1-9', dishId: 'pasta', priceMinor: 10_000 });
    state.guests.push({ ...awaitEggs(createGameState(2)).guests[0]!, id: 'g1-9', tableId: 'table-2' });
    expect(orderTickets(state)[0]).toMatchObject({ state: 'cooking', next: 'Забрати з полиці' });
  });
});

describe('«Відкласти й зняти»', () => {
  it('walks to the shelf and back, and takes the pan there', () => {
    const state = kitchen('toast', 'fried-eggs');
    lev(state).carrying = pickedToast();
    readyPan(state);
    const sent = dispatch(state, pause, shelveAndTake);
    expect(sent.accepted).toBe(true);
    expect(lev(state).walk).toMatchObject({ targetId: 'shelf', back: 'stove' });
    const events = finish(state);
    expect(events.map(({ type }) => type)).toEqual(expect.arrayContaining(['FOOD_SET_ASIDE', 'DISH_TAKEN']));
    expect(state.aside).toEqual(pickedToast());
    expect(lev(state).carrying).toMatchObject({ dishId: 'fried-eggs', stepsDone: 2 });
    expect(state.stations.stove).toBeNull();
    expect(lev(state).cell).toEqual({ x: 3, y: 1 });
  });

  it('is not needed where the pan changes places with what goes on next', () => {
    const state = kitchen('pasta', 'fried-eggs');
    lev(state).carrying = cutPasta();
    readyPan(state);
    expect(dispatch(state, pause, shelveAndTake).accepted).toBe(false);
    run(state, toStove);
    expect(state.stations.stove!.food.dishId).toBe('pasta');
    expect(lev(state).carrying!.dishId).toBe('fried-eggs');
  });

  it('moves half-made work from the counter, and says that it was dropped', () => {
    const state = kitchen('toast', 'fried-eggs');
    lev(state).carrying = pickedToast();
    dispatch(state, pause, assemble);
    while (!lev(state).task!.progress) step(state, pause);
    readyPan(state);
    const sent = dispatch(state, pause, shelveAndTake);
    expect(sent.events.map(({ type }) => type)).toEqual(['TASK_CANCELLED', 'WALK_ORDERED', 'STEP_DROPPED']);
    finish(state);
    expect(state.aside).toEqual(pickedToast());
    expect(lev(state).carrying!.dishId).toBe('fried-eggs');
  });

  it('judges the pan again, and throws it away once if it burnt on the way', () => {
    const state = kitchen('toast', 'fried-eggs');
    lev(state).carrying = pickedToast();
    // Eggs overcooking now and lost 1.5 s from now, with the walk there and back still to come.
    state.stations.stove = pan(state.tick - 265);
    takeWares(state);
    const events = run(state, shelveAndTake);
    expect(events).toContainEqual(expect.objectContaining({ type: 'DISH_DISCARDED', dishId: 'fried-eggs' }));
    expect(events.map(({ type }) => type)).not.toContain('DISH_TAKEN');
    expect(state.stations.stove).toBeNull();
    expect(state.aside!.dishId).toBe('toast');
    expect(lev(state).carrying).toBeNull();
    expect(waste(state).map(entry => entry.amountMinor)).toEqual([raw().costMinor]);
  });

  it('is replaced by any other order, and still goes back without a load thrown away on the way', () => {
    const state = kitchen('toast', 'fried-eggs');
    lev(state).carrying = pickedToast();
    readyPan(state);
    dispatch(state, pause, shelveAndTake);
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'cutting-board' });
    expect(lev(state).walk).not.toHaveProperty('back');
    finish(state);
    expect(state.aside).toBeNull();

    readyPan(state);
    dispatch(state, pause, shelveAndTake);
    dispatch(state, pause, { type: 'DISCARD_FOOD', characterId: 'hero-1' });
    finish(state);
    expect(state.aside).toBeNull();
    expect(lev(state).carrying!.dishId).toBe('fried-eggs');
  });

  it('is offered by the tap on a ready pan with full hands, and only while it can be done', () => {
    const state = kitchen('toast', 'fried-eggs');
    lev(state).carrying = pickedToast();
    readyPan(state);
    const session = createSession(() => {}, { state });
    const offer = () => (JSON.parse(session.kitchenSnapshot()) as Kitchen).shelve;
    const play = (ms: number) => { for (let now = 0; now <= ms; now += 100) session.frame(now); };
    expect(offer()).toBeNull();
    session.walkTo('stove');
    expect(offer()).toBe('stove');
    // The button stands for the refusal.
    expect(session.rejection()).toBeNull();
    session.walkTo('pass');
    expect(offer()).toBeNull();
    session.walkTo('stove');
    session.shelveAndTake();
    expect(offer()).toBeNull();
    play(10_000);
    expect(session.heroes()[0]!.carrying!.dishId).toBe('fried-eggs');
    expect(session.roomMarks().aside).toEqual({ dishId: 'toast', stepsDone: 1, number: 1 });
    // A second tap on the shelf finds it full.
    session.walkTo('shelf');
    expect(session.rejection()).toBe('Полиця зайнята');
  });
});

describe('closing', () => {
  it('writes the load on the shelf off once', () => {
    const state = kitchen('pasta');
    lev(state).carrying = cutPasta();
    run(state, toShelf);
    const { costMinor } = state.aside!;
    closeBooks(state);
    closeBooks(state);
    expect(state.aside).toBeNull();
    expect(waste(state).map(entry => entry.amountMinor)).toEqual([costMinor]);
  });

  it('ends an errand still on its way, and writes each dish off once', () => {
    const state = kitchen('toast', 'fried-eggs');
    lev(state).carrying = pickedToast();
    readyPan(state);
    state.phase = 'closing';
    state.phaseStartTick = state.tick - CLOSING_TICKS + 5;
    expect(dispatch(state, pause, shelveAndTake).accepted).toBe(true);
    while (state.phase === 'closing') step(state, pause);
    expect(state.phase).toBe('evening');
    expect(lev(state).walk).toBeNull();
    expect(lev(state).carrying).toBeNull();
    expect(state.aside).toBeNull();
    expect(state.stations.stove).toBeNull();
    expect(waste(state)).toHaveLength(2);
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  });
});

describe('a reload', () => {
  const reload = (state: GameState) => {
    const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    expect(read).toMatchObject({ ok: true });
    return read.ok ? read.snapshot.state : state;
  };

  it('keeps the load on the shelf and the way back to the pan', () => {
    const state = kitchen('toast', 'fried-eggs');
    lev(state).carrying = pickedToast();
    readyPan(state);
    takeWares(state);
    dispatch(state, pause, shelveAndTake);
    const onTheWay = reload(state);
    expect(lev(onTheWay).walk).toMatchObject({ targetId: 'shelf', back: 'stove' });
    finish(onTheWay);
    const after = reload(onTheWay);
    expect(after.aside).toEqual(pickedToast());
    expect(lev(after).carrying!.dishId).toBe('fried-eggs');
  });

  it('refuses a save that no shelf or errand can hold', () => {
    const state = takeWares(kitchen('toast', 'fried-eggs'));
    lev(state).carrying = pickedToast();
    readyPan(state);
    dispatch(state, pause, shelveAndTake);
    const reads = (change: (copy: GameState) => void) => {
      const copy = structuredClone(state);
      change(copy);
      return readSnapshot(createSnapshot(copy, 1)).ok;
    };
    expect(reads(() => {})).toBe(true);
    expect(reads(copy => { copy.aside = { ...raw('salad'), stepsDone: 0 }; })).toBe(false);
    expect(reads(copy => { copy.aside = plated(); })).toBe(false);
    expect(reads(copy => { copy.aside = pickedToast(); copy.phase = 'night'; })).toBe(false);
    expect(reads(copy => { lev(copy).walk!.back = 'counter' as 'stove'; })).toBe(false);
    expect(reads(copy => { lev(copy).walk!.targetId = 'counter'; })).toBe(false);
  });
});
