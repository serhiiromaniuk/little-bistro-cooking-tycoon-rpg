import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { findDish } from '../../src/content/dishes';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { kettlesAtHome } from '../../src/core/kettle';
import { kitchenMove, orderTickets } from '../../src/core/orders';
import { useStove } from '../../src/core/heat';
import { advanceFood } from '../../src/core/recipes';
import { createPauseController } from '../../src/core/pause';
import { wareSpare } from '../../src/core/recipes';
import { createGameState, type GameState } from '../../src/core/state';
import { expiryOf } from '../../src/core/stock';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs } from './waiting';

const pause = createPauseController();
const lev = (state: GameState) => state.characters[0]!;
const send = (state: GameState, command: Command) => dispatch(state, pause, command);
const pickup = (state: GameState, targetId = 'fridge') => send(state, { type: 'PICKUP', characterId: 'hero-1', targetId });
const prioritize = (state: GameState) => send(state, { type: 'PRIORITIZE_ORDER', orderId: 'g1-2' });
const refuse = (state: GameState) => send(state, { type: 'REFUSE_ORDER', orderId: 'g1-1' });

function waiting(...dishes: string[]) {
  const state = createGameState(1);
  if (dishes.includes('salad')) {
    state.day = 2;
    state.menu.push('salad');
  }
  awaitEggs(state, dishes.length);
  state.phase = 'service';
  state.arrivals = [];
  state.story.learned.push('intro');
  for (const [i, id] of dishes.entries()) {
    Object.assign(state.orders[i]!, { dishId: id, priceMinor: findDish(id)!.priceMinor });
  }
  return state;
}

function advance(state: GameState, ticks: number) {
  const events: StepEvent[] = [];
  for (let i = 0; i < ticks; i++) step(state, pause, events);
  return events;
}

function reload(state: GameState) {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw new Error(`${result.reason} at tick ${state.tick}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

describe('pickup', () => {
  it('keeps both kettles busy on burners and on the shelf until tea is poured', () => {
    const state = waiting('tea', 'tea');
    state.guests.push({ ...structuredClone(state.guests[1]!), id: 'g1-3' });
    state.orders.push({ id: 'g1-3', guestId: 'g1-3', dishId: 'tea', priceMinor: 3000 });
    state.items.push('second-burner');
    const hero = lev(state);
    hero.cell = { x: 1, y: 5 };
    expect(pickup(state, 'tea-corner').accepted).toBe(true);
    advance(state, 10);
    useStove(state, hero, 'stove');
    hero.cell = { x: 1, y: 5 };
    expect(pickup(state, 'tea-corner').accepted).toBe(true);
    advance(state, 10);
    useStove(state, hero, 'stove2');
    expect(pickup(state, 'tea-corner')).toMatchObject({ accepted: false, reason: 'kettle-busy' });
    state.tick += 100;
    useStove(state, hero, 'stove');
    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'shelf' }).accepted).toBe(true);
    advance(state, 30);
    expect(state.aside?.dishId).toBe('tea');
    expect(pickup(state, 'tea-corner')).toMatchObject({ accepted: false, reason: 'kettle-busy' });
    const tea = state.aside!;
    advanceFood(state, tea, 1);
    state.aside = null;
    state.orders.shift();
    state.wares.cup.clean += 1;
    expect(pickup(state, 'tea-corner')).toMatchObject({ accepted: true });
  });

  it('takes the kettle out of the tea corner while Lev carries and boils it, and puts it back once poured', () => {
    const state = waiting('tea');
    expect(kettlesAtHome(state)).toBe(1);
    expect(pickup(state, 'tea-corner').accepted).toBe(true);
    advance(state, 30);
    expect([lev(state).carrying?.dishId, kettlesAtHome(state)]).toEqual(['tea', 0]);
    useStove(state, lev(state), 'stove');
    expect(kettlesAtHome(state)).toBe(0);
    state.tick += 100;
    useStove(state, lev(state), 'stove');
    expect(kettlesAtHome(state)).toBe(0);
    advanceFood(state, lev(state).carrying!, 1);
    expect(kettlesAtHome(state)).toBe(1);
    // The second kettle comes with the second burner.
    state.items.push('second-burner');
    expect(kettlesAtHome(state)).toBe(2);
  });

  it('shows the first unstarted order of each source and uses one target for both product models', () => {
    const state = waiting('tea', 'toast');
    const session = createSession(() => {}, { state });
    expect(session.roomMarks().stations).toContainEqual({ stationId: 'fridge', kind: 'start', dishId: 'toast', number: 2 });
    expect(session.roomMarks().stations).toContainEqual({ stationId: 'tea-corner', kind: 'start', dishId: 'tea', number: 1 });
    session.walkTo('fridge');
    expect(session.heroes()[0]!.task).toMatchObject({ targetId: 'dry-shelf', dishId: 'toast' });
    expect(JSON.parse(session.kitchenSnapshot()).tickets[1].who).toBe('Лев іде');
    expect(pickup(state, 'tea-corner').accepted).toBe(true);
    advance(state, 30);
    expect(lev(state).carrying).toMatchObject({ dishId: 'tea', costMinor: 600 });
    expect(lev(state).task).toBeNull();
    expect(lev(state).cell).toEqual({ x: 1, y: 5 });
  });

  it('does not skip an unavailable first order or promise the last plate before first touch', () => {
    const state = waiting('fried-eggs', 'toast');
    state.batches.find(b => b.ingredientId === 'eggs')!.count = 0;
    expect(pickup(state, 'dry-shelf')).toMatchObject({ accepted: false, reason: 'no-stock' });
    expect(lev(state).walk).toBeNull();
    expect(kitchenMove(state, 'fridge')).toBeNull();
    expect(pickup(state, 'tea-corner')).toMatchObject({ accepted: false, reason: 'nothing-to-cook' });
    state.wares.plate = { clean: 1, dirty: 5 };
    prioritize(state);
    expect(pickup(state).accepted).toBe(true);
    expect(wareSpare(state, 'fried-eggs')).toBe(true);
    expect(lev(state).carrying).toBeNull();
    advance(state, 12);
    expect(wareSpare(state, 'fried-eggs')).toBe(false);
    expect(state.wares.plate.clean).toBe(1);
    expect(lev(state).carrying?.dishId).toBe('toast');
  });

  it('checks for a clean piece again at the first touch', () => {
    const state = waiting('tea', 'toast');
    const before = structuredClone(state.batches);
    expect(pickup(state, 'tea-corner').accepted).toBe(true);
    state.wares.cup = { clean: 0, dirty: 2 };
    expect(advance(state, 9)).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-1', targetId: 'tea-corner', reason: 'no-cup' });
    expect(lev(state).carrying).toBeNull();
    expect(state.batches).toEqual(before);
    expect(pickup(state, 'tea-corner')).toMatchObject({ accepted: false, reason: 'no-cup' });
  });

  it('charges immediately if Lev is already at the fridge and will not charge again on a second tap', () => {
    const state = waiting('fried-eggs', 'fried-eggs');
    lev(state).cell = { x: 1, y: 1 };
    expect(pickup(state).accepted).toBe(true);
    expect(lev(state).task).toMatchObject({ stage: 'working', progress: 0 });
    expect(lev(state).carrying?.dishId).toBe('fried-eggs');
    const paid = structuredClone(state.batches);
    expect(pickup(state, 'dry-shelf').accepted).toBe(false);
    advance(state, 10);
    expect(lev(state).task).toBeNull();
    expect(state.batches).toEqual(paid);
    expect(orderTickets(state).map(ticket => ticket.state)).toEqual(['cooking', 'waiting']);
  });

  it('changes the first stop on the way but keeps the paid food when priority changes again', () => {
    const state = waiting('toast', 'fried-eggs');
    const before = structuredClone(state.batches);
    pickup(state);
    advance(state, 1);
    prioritize(state);
    expect(lev(state).task).toMatchObject({ targetId: 'fridge', dishId: 'fried-eggs' });
    expect(orderTickets(state)[0]!.who).toBe('Лев іде');
    expect(state.batches).toEqual(before);
    advance(state, 8);
    expect(lev(state).carrying).toMatchObject({ dishId: 'fried-eggs', costMinor: 2400 });
    send(state, { type: 'PRIORITIZE_ORDER', orderId: 'g1-1' });
    advance(state, 10);
    expect(lev(state).task).toBeNull();
    expect(lev(state).carrying?.dishId).toBe('fried-eggs');
    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' }).accepted).toBe(true);
    advance(state, 6);
    expect(state.stations.stove?.food.dishId).toBe('fried-eggs');
    expect(state.batches.find(b => b.ingredientId === 'eggs')!.count).toBe(5);
  });

  it.each(['cancel', 'refuse', 'patience'])('spends nothing when stopped before touch by %s', reason => {
    const state = waiting('toast', 'fried-eggs');
    const before = structuredClone(state.batches);
    pickup(state);
    advance(state, 2);
    if (reason === 'cancel') send(state, { type: 'CANCEL_TASK', characterId: 'hero-1' });
    if (reason === 'refuse') refuse(state);
    if (reason === 'patience') state.guests[0]!.patience = 2;
    advance(state, 40);
    expect(lev(state)).toMatchObject({ task: null, carrying: null });
    expect(state.batches).toEqual(before);
  });

  it('takes every unit at the shelf, then finishes the fridge trip after the guest leaves, including reloads', () => {
    let state = waiting('toast', 'fried-eggs');
    pickup(state);
    advance(state, 11);
    state = reload(state);
    expect(lev(state).carrying).toBeNull();
    advance(state, 1);
    expect(lev(state).carrying).toMatchObject({ dishId: 'toast', costMinor: 2400, stepsDone: 1 });
    const paid = structuredClone(state.batches);
    expect(paid.filter(b => b.count === 5).map(b => b.ingredientId)).toEqual(['bread', 'cheese', 'butter']);
    refuse(state);
    expect(send(state, { type: 'CANCEL_TASK', characterId: 'hero-1' }).accepted).toBe(false);
    advance(state, 9);
    state = reload(state);
    expect(lev(state).task).toMatchObject({ targetId: 'dry-shelf', progress: 9 });
    advance(state, 1);
    expect(lev(state).task).toMatchObject({ targetId: 'fridge', stage: 'walking' });
    state = reload(state);
    advance(state, 12);
    expect(lev(state).task).toMatchObject({ targetId: 'fridge', progress: 9 });
    state = reload(state);
    advance(state, 1);
    expect(lev(state).task).toBeNull();
    expect(lev(state).carrying?.dishId).toBe('toast');
    expect(state.batches).toEqual(paid);
    state = reload(state);
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' });
    advance(state, 100);
    expect(lev(state).carrying?.stepsDone).toBe(2);
    expect(state.batches).toEqual(paid);
  });

  it('uses the first batch and the actual substitute to choose the stops and the cost', () => {
    const state = waiting('fried-eggs');
    state.skills.push('F06');
    state.batches.find(b => b.ingredientId === 'butter')!.count = 0;
    state.batches.unshift({ id: 'old', ingredientId: 'eggs', count: 1, unitCostMinor: 1500, expiresDay: 1 });
    state.batches.push({ id: 'oil', ingredientId: 'oil', count: 1, unitCostMinor: 400, expiresDay: null });
    pickup(state);
    advance(state, 12);
    expect(lev(state).task?.targetId).toBe('dry-shelf');
    expect(lev(state).carrying).toMatchObject({ costMinor: 1900, swapped: ['butter'] });
    expect(state.batches[0]!.count).toBe(0);
    advance(state, 23);
    expect(lev(state).cell).toEqual({ x: 1, y: 1 });
    expect(lev(state).task).toBeNull();
  });

  it('starts the next order at the dry shelf while the cook takes the last egg', () => {
    const state = waiting('fried-eggs', 'toast');
    state.skills = ['F01', 'F07', 'F09', 'F10'];
    state.phase = 'night';
    state.wroteOff = true;
    expect(send(state, { type: 'HIRE_WORKER', workerId: 'cook-1' }).accepted).toBe(true);
    state.phase = 'service';
    state.staff[0]!.cell = { x: 1, y: 1 };
    state.batches.find(b => b.ingredientId === 'eggs')!.count = 1;
    state.tick = 200;
    advance(state, 1);
    expect(state.staff[0]!.carrying).toMatchObject({ dishId: 'fried-eggs', byStaff: true });
    expect(pickup(state)).toMatchObject({ accepted: true });
    advance(state, 50);
    expect(lev(state)).toMatchObject({ task: null, carrying: { dishId: 'toast' } });
    expect(state.batches.find(b => b.ingredientId === 'bread')!.count).toBe(5);
  });

  it('takes a picked salad to the board and cuts it without buying a second portion', () => {
    let state = waiting('salad');
    for (const ingredientId of ['tomato', 'cucumber', 'oil'] as const) {
      state.batches.push({ id: ingredientId, ingredientId, count: 1, unitCostMinor: 100, expiresDay: expiryOf(ingredientId, 1) });
    }
    pickup(state);
    advance(state, 35);
    const paid = structuredClone(state.batches);
    expect(kitchenMove(state, 'cutting-board')).toMatchObject({ kind: 'put', dishId: 'salad' });
    expect(send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' }).accepted).toBe(true);
    advance(state, 10);
    state = reload(state);
    advance(state, 80);
    expect(lev(state).carrying).toMatchObject({ dishId: 'salad', stepsDone: 2, costMinor: 300 });
    expect(state.batches).toEqual(paid);
  });
});
