import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { fullPatience, planDay, type Guest } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { miraCall, orderTickets, uncoveredOrders, useTarget } from '../../src/core/orders';
import { raw, awaitEggs, cooked, pan, plated, wantDish, takeWares, binLoad } from './waiting';
import { findDish } from '../../src/content/dishes';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const pause = createPauseController();
function setup(patience = 1000) {
  const state = createGameState(1); state.phase = 'service';
  const guest: Guest = { id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience,
    phase: 'ordering', tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0, sinceTick: 0, quality: null, ware: null };
  state.guests = [guest]; return state;
}
function walk(state: ReturnType<typeof setup>, characterId: string) {
  return dispatch(state, pause, { type: 'WALK', characterId, targetId: 'table-1' });
}
function advance(state: ReturnType<typeof setup>, count = 100) {
  const events: StepEvent[] = []; for (let i = 0; i < count; i++) step(state, pause, events); return events;
}
describe('orders', () => {
  it('only the daughter takes an order, exactly one at a fixed price', () => {
    const state = setup();
    expect(walk(state, 'hero-1')).toMatchObject({ accepted: false, reason: 'other-hero' });
    expect(walk(state, 'hero-2').accepted).toBe(true);
    const events = advance(state, 30);
    expect(events.filter(e => e.type === 'ORDER_TAKEN')).toHaveLength(1);
    const [order] = state.orders;
    const price = findDish(order!.dishId)!.priceMinor;
    expect(state.orders).toEqual([{ id: 'g1-1', guestId: 'g1-1', dishId: order!.dishId, priceMinor: price }]);
    state.guests[0].budgetMinor = 8000;
    expect(state.orders[0].priceMinor).toBe(price);
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state: { orders: state.orders } } });
  });
  it('rejects saves with an orphan or missing order', () => {
    const state = setup(); walk(state, 'hero-2'); advance(state, 30);
    const save = createSnapshot(state, 1);
    save.state.guests = []; expect(readSnapshot(save).ok).toBe(false);
    const missing = createSnapshot(state, 1); missing.state.orders = []; expect(readSnapshot(missing).ok).toBe(false);
  });
  it('skips a table when the guest leaves before arrival', () => {
    const state = setup(2); walk(state, 'hero-2'); const events = advance(state, 30);
    expect(events).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-2', targetId: 'table-1', reason: 'nothing-to-serve' });
    expect(state.orders).toEqual([]);
  });
  it('refuses once and drops an order when patience runs out', () => {
    const state = setup(); walk(state, 'hero-2'); advance(state, 30);
    expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: 'g1-1' })).toMatchObject({ accepted: true, events: [{ type: 'ORDER_DROPPED' }, { type: 'GUEST_LEFT', reason: 'refused' }] });
    expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: 'g1-1' })).toMatchObject({ accepted: false, reason: 'unknown-order' });
    const next = setup(100); walk(next, 'hero-2'); advance(next, 30); next.guests[0].patience = 2;
    expect(advance(next, 1)).toContainEqual({ type: 'ORDER_DROPPED', orderId: 'g1-1', guestId: 'g1-1' });
    expect(next.orders).toEqual([]);
  });
  it('lets a guest who waited too long for the food go unpaid, freeing the order, the table and the reason (Q08)', () => {
    const state = setup(); walk(state, 'hero-2'); advance(state, 30);
    expect(state.guests[0]).toMatchObject({ phase: 'waiting-food', tableId: 'table-1' });
    const { cashMinor, reputation } = state;
    state.guests[0]!.patience = 2;
    const events = advance(state, 1);
    expect(events).toContainEqual({ type: 'ORDER_DROPPED', orderId: 'g1-1', guestId: 'g1-1' });
    expect(events).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-1', reason: 'food' });
    expect(state.orders).toEqual([]);
    expect(state.guests[0]).toMatchObject({ phase: 'leaving', tableId: null });
    expect([state.cashMinor, state.reputation]).toEqual([cashMinor, reputation]);
    expect(state.ledger.entries.filter(({ kind }) => kind === 'sale' || kind === 'cogs')).toEqual([]);
    expect(state.tally).toMatchObject({ paid: 0, lost: { food: 1 } });
    expect(state.reviews).toMatchObject([{ guestId: 'g1-1', scores: { speed: 0, reliability: 0 } }]);
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  });
  it('never leaves an order without its guest over 100 seeded days', () => {
    for (let seed = 0; seed < 100; seed++) {
      const state = createGameState(seed); state.phase = 'service'; planDay(state);
      const orphaned: number[] = [];
      for (let tick = 0; tick < 6000; tick++) {
        for (const guest of state.guests) if (guest.phase === 'ordering') walk(state, 'hero-2');
        step(state, pause);
        // One `expect` a seed: 600 000 of them are slower than the days themselves.
        if (!state.orders.every(o => state.guests.some(g => g.id === o.guestId && g.phase === 'waiting-food'))) orphaned.push(tick);
      }
      expect(orphaned, `seed ${seed}`).toEqual([]);
    }
  }, 20_000);
});

const egg = plated();
/** A service phase with that many guests already waiting for eggs, and no more arrivals. */
function service(count = 1) { const state = awaitEggs(createGameState(1), count); state.phase = 'service'; return state; }
function send(state: GameState, characterId: HeroId, targetId: string) {
  return dispatch(state, pause, { type: 'WALK', characterId, targetId });
}
/** Orders the walk and ticks until the hero is there; returns all that happened. */
function go(state: GameState, characterId: HeroId, targetId: string) {
  const result = send(state, characterId, targetId);
  expect(result.accepted).toBe(true);
  const events: StepEvent[] = [...result.events as StepEvent[]];
  while (state.characters.find(hero => hero.id === characterId)!.walk) step(state, pause, events);
  return events;
}
function until(state: GameState, done: () => boolean) {
  for (let i = 0; !done(); i++) { expect(i).toBeLessThan(2000); expect(step(state, pause)).toBe(true); }
}
/** The same game after a save and a reload. */
function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw new Error('rejected: ' + JSON.stringify(state));
  expect(result.snapshot.state).toStrictEqual(state);
  return result.snapshot.state;
}
function collect(state: GameState) {
  const result = dispatch(state, pause, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
  expect(result.accepted).toBe(true);
  until(state, () => !state.characters[0]!.task);
}
const hands = (state: GameState) => state.characters.map(hero => hero.carrying);
/** Plates what the hero holds at the counter, passively or by waiting it out. */
function plateUp(state: GameState, characterId: HeroId) {
  expect(dispatch(state, pause, { type: 'ASSIGN_TASK', characterId, operationId: 'assemble' }).accepted).toBe(true);
  until(state, () => state.characters.find(hero => hero.id === characterId)!.task === null);
}

describe('from the door to the money', () => {
  it('serves one guest over the pass by commands, through a save at every stage', () => {
    // Not the scripted first guest, who asks for tea.
    let state = createGameState(1);
    state.phase = 'service';
    state.arrivals = [{ id: 'g1-2', tick: 1, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: fullPatience('student', 1) }];
    const guest = () => state.guests[0]!;
    until(state, () => guest()?.phase === 'ordering');
    state = reload(state);
    wantDish(state, guest(), 'fried-eggs');
    expect(go(state, 'hero-2', 'table-1')).toContainEqual(expect.objectContaining({ type: 'ORDER_TAKEN' }));
    state = reload(state);
    collect(state);
    go(state, 'hero-1', 'stove');
    until(state, () => state.tick - state.stations.stove!.startTick >= 120);
    state = reload(state);
    expect(go(state, 'hero-1', 'stove')).toContainEqual(expect.objectContaining({ type: 'DISH_TAKEN', doneness: 100 }));
    state = reload(state);
    expect(hands(state)).toEqual([cooked(), null]);
    plateUp(state, 'hero-1');
    const served1 = state.characters[0]!.carrying!;
    expect(served1).toEqual({ ...egg, platedTick: state.tick });
    state = reload(state);
    expect(go(state, 'hero-1', 'pass')).toContainEqual({ type: 'FOOD_PASSED', characterId: 'hero-1', dishId: 'fried-eggs' });
    state = reload(state);
    expect(state.pass).toEqual([served1]);
    expect(go(state, 'hero-2', 'pass')).toContainEqual({ type: 'FOOD_PICKED', characterId: 'hero-2', dishId: 'fried-eggs' });
    expect(go(state, 'hero-2', 'table-1')).toContainEqual({ type: 'FOOD_SERVED', orderId: 'g1-2', guestId: 'g1-2', characterId: 'hero-2', dishId: 'fried-eggs', quality: 79 });
    expect(state.pass).toEqual([]);
    expect(hands(state)).toEqual([null, null]);
    const served = state.tick;
    const patience = guest().patience;
    state = reload(state);
    until(state, () => guest().phase !== 'eating');
    // The meal takes 20 seconds, costs no patience and keeps the table until it is over.
    expect(state.tick - served).toBe(200);
    expect(guest()).toMatchObject({ phase: 'to-desk', tableId: null, patience });
    state = reload(state);
    until(state, () => guest().phase === 'paying');
    expect(guest().cell).toEqual({ x: 9, y: 6 });
    state = reload(state);
    expect(state.cashMinor).toBe(90_000);

    expect(go(state, 'hero-2', 'cash-desk')).toEqual(expect.arrayContaining([
      { type: 'ORDER_PAID', orderId: 'g1-2', guestId: 'g1-2', characterId: 'hero-2', priceMinor: 7000 },
      { type: 'GUEST_LEFT', guestId: 'g1-2', reason: 'paid' },
    ]));
    expect(state.cashMinor).toBe(97_000);
    expect(state.orders).toEqual([]);
    state = reload(state);
    until(state, () => state.guests.length === 0);
  });

  it.each([
    // The walk takes 3 ticks and waiting costs 2 a tick: 6 runs out on the tick the dish arrives.
    { patience: 6, phase: 'eating' },
    { patience: 4, phase: 'leaving' },
  ])('with $patience patience left a dish 3 ticks away finds the guest $phase (Q09)', ({ patience, phase }) => {
    const state = service();
    state.guests[0]!.patience = patience;
    state.characters[1]!.cell = { x: 7, y: 1 };
    state.characters[1]!.carrying = { ...egg };

    const events = go(state, 'hero-2', 'table-1');

    expect(state.guests[0]!.phase).toBe(phase);
    const outcomes = events.map(event => event.type).filter(type => type === 'FOOD_SERVED' || type === 'GUEST_LEFT' || type === 'ACTION_SKIPPED');
    expect(outcomes).toEqual(phase === 'eating' ? ['FOOD_SERVED'] : ['GUEST_LEFT', 'ACTION_SKIPPED']);
    expect(state.orders).toHaveLength(phase === 'eating' ? 1 : 0);
    expect(state.characters[1]!.carrying).toEqual(phase === 'eating' ? null : egg);
  });

  it('keeps the food of a guest who went for the next order of that dish', () => {
    const state = service(2);
    state.guests[0]!.patience = 100;
    collect(state);
    go(state, 'hero-1', 'stove');
    expect(uncoveredOrders(state).map(order => order.id)).toEqual(['g1-2']);
    until(state, () => state.tick - state.stations.stove!.startTick >= 120);
    expect(state.orders.map(order => order.id)).toEqual(['g1-2']);
    // The pan now covers the remaining order.
    expect(uncoveredOrders(state)).toEqual([]);
    go(state, 'hero-1', 'stove');
    expect(send(state, 'hero-1', 'stove')).toMatchObject({ accepted: false, reason: 'hands-full' });
    plateUp(state, 'hero-1');
    go(state, 'hero-1', 'pass');
    go(state, 'hero-2', 'pass');
    expect(go(state, 'hero-2', 'table-2')).toContainEqual(expect.objectContaining({ type: 'FOOD_SERVED', guestId: 'g1-2' }));
  });

  it('cooks nothing without an order, and skips on arrival if the last one has gone', () => {
    const state = createGameState(1);
    expect(send(state, 'hero-1', 'stove')).toMatchObject({ accepted: false, reason: 'take-first' });
    expect(state.characters[0]!.walk).toBeNull();
    const next = service();
    next.guests[0]!.patience = 2;
    collect(next);
    expect(next.characters[0]!.carrying).toBeNull();
    expect(next.stations.stove).toBeNull();
  });

  it.each([[false], [true]])('pays once for a repeated tap, reloaded before and after: %s', (reloaded) => {
    let state = service();
    state.characters[1]!.carrying = { ...egg };
    takeWares(state);
    go(state, 'hero-2', 'table-1');
    until(state, () => state.guests[0]!.phase === 'paying');
    if (reloaded) state = reload(state);
    go(state, 'hero-2', 'cash-desk');
    expect(state.cashMinor).toBe(97_000);
    if (reloaded) state = reload(state);
    expect(send(state, 'hero-2', 'cash-desk')).toEqual({ accepted: true, changed: false, events: [] });
    expect(send(state, 'hero-1', 'cash-desk')).toMatchObject({ accepted: false, reason: 'other-hero' });
    expect(state.cashMinor).toBe(97_000);
  });

  /** Eggs served at table 1, and the guest on the way to the desk with the money. */
  function payerWalking() {
    const state = service();
    state.characters[1]!.carrying = { ...egg };
    takeWares(state);
    go(state, 'hero-2', 'table-1');
    until(state, () => state.guests[0]!.phase === 'to-desk');
    return state;
  }
  const mira = (state: GameState) => state.characters[1]!;

  it.each([[false], [true]])('has Mira wait at the till for a payer still walking there, reloaded on the way: %s', (reloaded) => {
    let state = payerWalking();
    const events: StepEvent[] = [...send(state, 'hero-2', 'cash-desk').events as StepEvent[]];
    until(state, () => !mira(state).walk?.path.length);
    expect(state.guests[0]!.phase).toBe('to-desk');
    expect(mira(state).walk).toEqual({ targetId: 'cash-desk', path: [], stepTicks: 0 });
    expect(miraCall(state)).toBe('Чекає на гостя');
    if (reloaded) state = reload(state);
    // A second tap changes nothing.
    expect(send(state, 'hero-2', 'cash-desk')).toEqual({ accepted: true, changed: false, events: [] });
    while (mira(state).walk) step(state, pause, events);
    expect(events.filter(({ type }) => type === 'ORDER_PAID')).toEqual([expect.objectContaining({ characterId: 'hero-2', guestId: 'g1-1' })]);
    expect(state.cashMinor).toBe(97_000);
    expect(state.orders).toEqual([]);
    expect(miraCall(state)).toBeNull();
  });

  it('waits also from a tap at the till itself, and an order elsewhere ends the wait', () => {
    const state = payerWalking();
    mira(state).cell = { x: 10, y: 5 };
    expect(send(state, 'hero-2', 'cash-desk')).toEqual({ accepted: true, changed: true, events: [{ type: 'PAYMENT_AWAITED', characterId: 'hero-2' }] });
    expect(mira(state).walk).toEqual({ targetId: 'cash-desk', path: [], stepTicks: 0 });
    go(state, 'hero-2', 'table-2');
    until(state, () => state.guests[0]?.phase === 'paying');
    expect(state.cashMinor).toBeLessThan(97_000);
    expect(mira(state).walk).toBeNull();
  });

  it('takes the money of the guest who has waited longest, and no guest leaves unpaid', () => {
    const state = service(2);
    state.tick = 50;
    Object.assign(state.guests[0]!, { phase: 'paying', sinceTick: 40, tableId: null, cell: { x: 9, y: 6 }, patience: 0 });
    Object.assign(state.guests[1]!, { phase: 'paying', sinceTick: 30, tableId: null, cell: { x: 9, y: 6 }, patience: 1 });
    for (let i = 0; i < 100; i++) step(state, pause);
    expect(state.guests.map(guest => guest.patience)).toEqual([0, 0]);
    expect(go(state, 'hero-2', 'cash-desk')).toContainEqual(expect.objectContaining({ type: 'ORDER_PAID', guestId: 'g1-2' }));
    expect(state.orders.map(order => order.id)).toEqual(['g1-1']);
  });

  it('keeps full hands and a full pass without losing anything', () => {
    const state = service();
    state.pass = [{ ...egg, doneness: 41 }, { ...egg, doneness: 42 }, { ...egg, doneness: 43 }];
    state.characters[0]!.carrying = { ...egg };
    const before = structuredClone(state);
    expect(send(state, 'hero-1', 'pass')).toMatchObject({ accepted: false, reason: 'pass-full' });
    state.stations.stove = pan(state.tick);
    state.tick += 120;
    expect(send(state, 'hero-1', 'stove')).toMatchObject({ accepted: false, reason: 'hands-full' });
    expect(state).toEqual({ ...before, tick: 120, stations: { stove: pan(0), stove2: null } });
    // A burnt dish needs no hands: it is thrown away.
    state.tick += 160;
    expect(go(state, 'hero-1', 'stove')).toContainEqual(expect.objectContaining({ type: 'DISH_DISCARDED' }));
    expect(state.characters[0]!.carrying).toEqual(egg);
  });

  it('gives the daughter the oldest wanted dish from the pass, otherwise the oldest, and the father none', () => {
    const state = service();
    state.pass = [plated(90, 'toast'), { ...egg, doneness: 80 }, { ...egg, doneness: 70 }];
    go(state, 'hero-1', 'pass');
    expect(state.characters[0]!.carrying).toBeNull();
    expect(state.pass).toHaveLength(3);
    go(state, 'hero-2', 'pass');
    expect(state.characters[1]!.carrying).toEqual({ ...egg, doneness: 80 });
    binLoad(state, 'hero-2');
    state.orders = [];
    go(state, 'hero-2', 'pass');
    expect(state.characters[1]!.carrying).toEqual(plated(90, 'toast'));
  });

  it('says why a table takes nothing from the hands', () => {
    const state = service();
    state.characters[1]!.carrying = plated(90, 'toast');
    expect(go(state, 'hero-2', 'table-1')).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-2', targetId: 'table-1', reason: 'wrong-dish' });
    expect(go(state, 'hero-2', 'table-2')).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-2', targetId: 'table-2', reason: 'nothing-to-serve' });
    expect(state.characters[1]!.carrying).not.toBeNull();
  });

  it('takes what Lev throws away to the bin, once', () => {
    const state = service();
    state.characters[0]!.carrying = { ...egg };
    const discard = () => dispatch(state, pause, { type: 'DISCARD_FOOD', characterId: 'hero-1' });
    const stopped = createPauseController();
    dispatch(state, stopped, { type: 'PAUSE' });
    expect(dispatch(state, stopped, { type: 'DISCARD_FOOD', characterId: 'hero-1' })).toMatchObject({ reason: 'paused' });
    expect(binLoad(state)).toContainEqual(expect.objectContaining({ type: 'FOOD_DISCARDED', characterId: 'hero-1', dishId: 'fried-eggs' }));
    expect(discard()).toMatchObject({ accepted: false, reason: 'empty-hands' });
    expect(uncoveredOrders(state)).toHaveLength(1);
  });
});

it('moves a ticket to the front, preserves the rest and rejects missing orders', () => {
  const state = service(2);
  const result = dispatch(state, pause, { type: 'PRIORITIZE_ORDER', orderId: 'g1-2' });
  expect(result).toMatchObject({ accepted: true, changed: true, events: [{ type: 'ORDER_PRIORITIZED', orderId: 'g1-2' }] });
  expect(state.orders.map(o => o.id)).toEqual(['g1-2', 'g1-1']);
  expect(dispatch(state, pause, { type: 'PRIORITIZE_ORDER', orderId: 'g1-2' })).toMatchObject({ accepted: true, changed: false });
  expect(dispatch(state, pause, { type: 'PRIORITIZE_ORDER', orderId: 'missing' })).toMatchObject({ accepted: false, reason: 'unknown-order' });
  expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state: { orders: state.orders } } });
});

it('promises the stock of a dish being made to no other ticket', () => {
  const state = service(2);
  state.orders[1]!.dishId = 'toast';
  state.orders[0]!.dishId = 'toast';
  for (const batch of state.batches) if (batch.ingredientId === 'bread' || batch.ingredientId === 'cheese') batch.count = 2;
  collect(state);
  expect(dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' }).accepted).toBe(true);
  until(state, () => state.characters[0]!.task!.stage === 'working');
  expect(uncoveredOrders(state).map(order => order.id)).toEqual(['g1-2']);
  expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: 'g1-1' }).accepted).toBe(true);
  // The work passes to the other guest, and nobody is left to need the second portion.
  expect(uncoveredOrders(state)).toEqual([]);
});

it('numbers waiting tickets in priority order, shows patience, and places served tickets last', () => {
  const state = service(2);
  state.guests.push({ ...state.guests[1]!, id: 'g1-3', tableId: 'table-3' });
  state.orders.push({ ...state.orders[1]!, id: 'g1-3', guestId: 'g1-3' });
  state.guests[0]!.phase = 'eating';
  state.guests[1]!.patience = fullPatience(state.guests[1]!.type, state.day) / 2;
  const tickets = () => orderTickets(state);
  expect(tickets().map(({ id, number, patience }) => [id, number, patience])).toEqual([
    ['g1-2', 1, 50], ['g1-3', 2, 100], ['g1-1', null, null],
  ]);
  dispatch(state, pause, { type: 'PRIORITIZE_ORDER', orderId: 'g1-3' });
  expect(tickets().map(({ id, number }) => [id, number])).toEqual([['g1-3', 1], ['g1-2', 2], ['g1-1', null]]);
});

it('names the next step at each stage and identifies stock lost to a burnt dish', async () => {
  const { orderTickets } = await import('../../src/core/orders');
  const state = service();
  const next = () => orderTickets(state)[0]!.next;
  expect(next()).toBe('Взяти продукти');
  state.characters[0]!.carrying = raw();
  expect(next()).toBe('Поставити на плиту');
  state.characters[0]!.carrying = null;
  state.orders[0]!.dishId = 'toast';
  expect(next()).toBe('Взяти продукти');
  state.characters[0]!.carrying = raw('toast');
  expect(next()).toBe('Зібрати на стільниці');
  state.characters[0]!.carrying = null;
  state.orders[0]!.dishId = 'fried-eggs';
  state.stations.stove = pan(0);
  expect(next()).toBe('Зачекати біля плити');
  state.tick = 120;
  expect(next()).toBe('Зняти з плити');
  state.stations.stove = null;
  state.characters[0]!.carrying = cooked();
  expect(next()).toBe('Викласти на стільниці');
  state.characters[0]!.carrying = plated();
  expect(next()).toBe('Подати гостю');
  state.pass = [state.characters[0]!.carrying]; state.characters[0]!.carrying = null;
  expect(next()).toBe('Подати гостю');
  state.pass = []; state.guests[0]!.phase = 'eating';
  expect(next()).toBe('Гість їсть');
  state.guests[0]!.phase = 'paying';
  expect(next()).toBe('Прийняти оплату');
  state.guests[0]!.phase = 'waiting-food'; state.tick = 280; state.stations.stove = pan(0);
  state.batches.find(b => b.ingredientId === 'eggs')!.count = 0;
  expect(next()).toBe('Немає продуктів');
});

it('snapshots the chosen price and counts an unaffordable visit without a review', () => {
  const s = setup();
  s.menu = ['tea']; s.prices.tea = 4500; s.guests[0]!.budgetMinor = 4500;
  walk(s, 'hero-2'); advance(s, 30);
  expect(s.orders[0]).toMatchObject({ dishId: 'tea', priceMinor: 4500 });
  s.prices.tea = 2400;
  expect(s.orders[0]!.priceMinor).toBe(4500);
  const unaffordable = setup();
  unaffordable.menu = ['tea']; unaffordable.prices.tea = 4500; unaffordable.guests[0]!.budgetMinor = 4499;
  walk(unaffordable, 'hero-2');
  expect(advance(unaffordable, 30)).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-1', reason: 'priced-out' });
  expect(unaffordable.tally.lost['priced-out']).toBe(1);
  expect(unaffordable.orders).toEqual([]);
  expect(unaffordable.reviews).toEqual([]);
});

describe('the electronic queue', () => {
  /** A guest one tick from sitting down, who would draw fried eggs. */
  function sitting(change: (state: GameState, guest: Guest) => void) {
    const state = setup();
    const guest = state.guests[0]!;
    // Not the scripted first guest, who asks only for tea.
    Object.assign(guest, { id: 'g1-2', phase: 'to-table' });
    wantDish(state, guest, 'fried-eggs');
    change(state, guest);
    return state;
  }
  /** The same guest ordered by a table tap and by the queue. */
  function both(change: (state: GameState, guest: Guest) => void = () => {}) {
    const tapped = sitting(change), queued = sitting(change);
    queued.items.push('e-queue');
    const tap: StepEvent[] = [], seat: StepEvent[] = [];
    step(tapped, pause, tap);
    tap.push(...useTarget(tapped, tapped.characters[1]!, 'table-1'));
    step(queued, pause, seat);
    // The queue neither greets nor is anybody; all else about the order is the same.
    expect(seat).toEqual(tap.filter(event => event.type !== 'GUEST_GREETED')
      .map(event => event.type === 'ORDER_TAKEN' ? { ...event, characterId: null } : event));
    expect(queued.orders).toEqual(tapped.orders);
    expect(orderTickets(queued)).toEqual(orderTickets(tapped));
    expect(queued.rngState).toBe(tapped.rngState);
    expect(queued.book).toEqual(tapped.book);
    return { tapped: tapped.guests[0]!, queued: queued.guests[0]!, state: queued, events: seat };
  }

  it('orders on seating as a table tap does, without the greeting', () => {
    const { tapped, queued, state, events } = both();
    expect(events).toContainEqual({ type: 'ORDER_TAKEN', orderId: 'g1-2', guestId: 'g1-2', characterId: null });
    expect(orderTickets(state)).toMatchObject([{ dishId: 'fried-eggs', tableId: 'table-1', state: 'waiting' }]);
    expect(queued).toEqual({ ...tapped, greeted: false });
    expect(tapped.greeted).toBe(true);
    reload(state);
  });
  it('substitutes a dish there is nothing left for, at the same loss of patience', () => {
    const { tapped, queued, state } = both(state => { state.batches = state.batches.filter(batch => batch.ingredientId !== 'eggs'); });
    expect(state.orders[0]!.dishId).not.toBe('fried-eggs');
    expect(queued).toEqual({ ...tapped, greeted: false });
    expect(queued).toMatchObject({ substituted: true, patience: 1000 - Math.round(fullPatience('student', 1) * 0.25) });
  });
  it('lets a guest go who can pay for nothing', () => {
    const { queued, state, events } = both((_state, guest) => { guest.budgetMinor = 100; });
    expect(events).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-2', reason: 'priced-out' });
    expect(state.orders).toEqual([]);
    expect(queued.phase).toBe('leaving');
  });
  it('offers nothing the board has crossed out', () => {
    const { tapped, queued, state } = both(state => { state.items.push('chalkboard'); state.stopList = ['fried-eggs']; });
    expect(state.orders).toHaveLength(1);
    expect(state.orders[0]!.dishId).not.toBe('fried-eggs');
    expect(queued).toEqual({ ...tapped, greeted: false });
  });
  it('uses live availability at the table when stock runs out after entry', () => {
    const { queued, state, events } = both(state => {
      state.items.push('auto-stop-list');
      state.menu = ['fried-eggs'];
      state.batches.find(batch => batch.ingredientId === 'eggs')!.count = 0;
    });
    expect(events).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-2', reason: 'informed' });
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'DISH_UNAVAILABLE' }));
    expect(state.orders).toEqual([]);
    expect(queued.substituted).toBe(false);
  });
  it('keeps the greeting given in the line, with the patience it brought', () => {
    const { tapped, queued } = both((state, guest) => { state.skills = ['D03']; guest.greeted = true; guest.patience += 90; });
    expect(queued).toEqual(tapped);
    expect(queued).toMatchObject({ greeted: true, patience: 1090 });
  });
});
