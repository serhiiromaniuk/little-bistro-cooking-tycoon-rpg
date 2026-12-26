import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { demandOffsets, flow } from '../../src/core/demand';
import { advanceGuests, planDay, type Guest } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { guestTypes } from '../../src/content/guests';
import { findDish } from '../../src/content/dishes';
import { startLayout } from '../../src/content/layout';
import { orderTickets, useTarget } from '../../src/core/orders';
import { plated, takeWares } from './waiting';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { expiryOf } from '../../src/core/stock';

const pause = createPauseController();
function service(seed = 1) { const state = createGameState(seed); state.phase = 'service'; planDay(state); return state; }
function guest(id: string, phase: Guest['phase'], patience: number, tableId: string | null = null): Guest {
  return { id, tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience, phase, tableId,
    cell: phase === 'ordering' ? { x: 9, y: tableId === 'table-1' ? 2 : 5 } : { x: 10, y: 2 }, path: [], stepTicks: 0, quality: null, ware: null, sinceTick: 0 };
}

describe('guest service', () => {
  it('draws the same day from the same seed and a different day from another', () => {
    expect(service(42).arrivals).toEqual(service(42).arrivals);
    expect(service(42).arrivals).not.toEqual(service(43).arrivals);
  });
  it('opens a game with a grandma who asks for tea and hands the cup back', () => {
    for (let seed = 0; seed < 100; seed++) {
      const state = service(seed);
      expect(state.arrivals[0]).toMatchObject({ id: 'g1-1', type: 'grandma', returnsDishes: true, patience: 3600 });
      expect(state.arrivals[0]!.budgetMinor).toBeGreaterThanOrEqual(5000);
      state.arrivals = state.arrivals.slice(0, 1);
      for (let tick = 0; tick < 100; tick++) step(state, pause);
      expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' }).accepted).toBe(true);
      for (let tick = 0; tick < 40; tick++) step(state, pause);
      expect(state.orders).toMatchObject([{ guestId: 'g1-1', dishId: 'tea' }]);
    }
  });
  it('leaves the other seven guests of a seed as they were before the first one was scripted', () => {
    const state = service(42);
    expect(state.rngState).toBe(943965397);
    // Drawn by the build before the script, from seed 42.
    expect(state.arrivals.slice(1)).toEqual([
    { id: 'g1-2', tick: 705, type: 'grandma', budgetMinor: 8760, returnsDishes: true, patience: 3600 },
    { id: 'g1-3', tick: 1457, type: 'student', budgetMinor: 7286, returnsDishes: true, patience: 2700 },
    { id: 'g1-4', tick: 2043, type: 'student', budgetMinor: 7903, returnsDishes: false, patience: 2700 },
    { id: 'g1-5', tick: 2874, type: 'grandma', budgetMinor: 8620, returnsDishes: false, patience: 3600 },
    { id: 'g1-6', tick: 3566, type: 'grandma', budgetMinor: 5759, returnsDishes: false, patience: 3600 },
    { id: 'g1-7', tick: 4188, type: 'student', budgetMinor: 6740, returnsDishes: true, patience: 2700 },
    { id: 'g1-8', tick: 4999, type: 'grandma', budgetMinor: 5133, returnsDishes: false, patience: 3600 },
    ]);
  });
  it('draws the first five types from Day 2 in their shares, each with its own budget, patience and habit of returning', () => {
    const later = createGameState(42);
    Object.assign(later, { day: 2, phase: 'service' });
    const seen = Array.from({ length: 500 }, () => { planDay(later); return later.arrivals; }).flat();
    expect(seen.every(arrival => arrival.type !== 'freelancer' && arrival.type !== 'regular')).toBe(true);
    for (const type of guestTypes.filter(type => type.weight > 0)) {
      const guests = seen.filter(arrival => arrival.type === type.id);
      expect(Math.abs(100 * guests.length / seen.length - type.weight), type.id).toBeLessThan(3);
      expect(Math.abs(100 * guests.filter(arrival => arrival.returnsDishes).length / guests.length - type.returnChance), type.id).toBeLessThan(6);
      for (const { budgetMinor, patience } of guests) {
        expect(budgetMinor).toBeGreaterThanOrEqual(type.budgetMin);
        expect(budgetMinor).toBeLessThanOrEqual(type.budgetMax);
        expect(patience).toBe(type.patienceSeconds * 20);
      }
    }
  });
  it('spreads the eight guests of Day 1 over the whole service', () => {
    for (let seed = 0; seed < 100; seed++) {
      const ticks = service(seed).arrivals.map(arrival => arrival.tick);
      expect(ticks[0]).toBe(20);
      [20, 700, 1400, 2000, 2700, 3400, 4100, 4800].forEach((offset, i) => {
        expect(ticks[i]).toBeGreaterThanOrEqual(offset);
        expect(ticks[i]).toBeLessThan(offset + 200);
      });
    }
  });
  it('never reserves a table twice across 100 complete days', () => {
    for (let seed = 0; seed < 100; seed++) {
      const state = service(seed);
      for (let tick = 0; tick < 6000; tick++) {
        step(state, pause);
        const tables = state.guests.flatMap(g => g.tableId ? [g.tableId] : []);
        expect(new Set(tables).size).toBe(tables.length);
      }
    }
  });
  it('turns an arrival away when all three queue places are full', () => {
    const state = service(); state.arrivals = [{ ...state.arrivals[0], tick: 1 }]; state.tick = 1;
    state.guests = [guest('g1-2', 'ordering', 100, 'table-1'), guest('g1-3', 'ordering', 100, 'table-2'), ...[4, 5, 6].map(n => guest(`g1-${n}`, 'queue', 100))];
    expect(advanceGuests(state)).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-1', reason: 'full' });
  });
  it('charges queue one and ordering two, leaving on the exact zero tick and seats the next guest', () => {
    const state = service(); state.arrivals = []; state.guests = [guest('g1-1', 'ordering', 3, 'table-1'), guest('g1-2', 'ordering', 100, 'table-2'), guest('g1-3', 'queue', 4)];
    expect(advanceGuests(state)).toEqual([]);
    expect(state.guests[0].patience).toBe(1); expect(state.guests[2].patience).toBe(3);
    expect(advanceGuests(state)).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-1', reason: 'service' });
    expect(state.guests.find(g => g.id === 'g1-3')).toMatchObject({ phase: 'to-table', tableId: 'table-1', patience: 2 });
    const q = service(); q.arrivals = []; q.guests = [guest('g1-1', 'ordering', 100, 'table-1'), guest('g1-2', 'ordering', 100, 'table-2'), guest('g1-3', 'queue', 2)];
    expect(advanceGuests(q)).toEqual([]);
    expect(advanceGuests(q)).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-3', reason: 'queue' });
  });
  it('closes up the queue without two guests on one cell or a jump', () => {
    const state = service(); state.arrivals = [];
    state.guests = [guest('g1-1', 'ordering', 3, 'table-1'), guest('g1-2', 'ordering', 900, 'table-2'),
      { ...guest('g1-3', 'queue', 900), cell: { x: 10, y: 2 } }, { ...guest('g1-4', 'queue', 900), cell: { x: 10, y: 1 } }];
    advanceGuests(state); advanceGuests(state);
    state.arrivals = [{ id: 'g1-5', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 900 }];
    let before = state.guests.find(g => g.id === 'g1-4')!.cell;
    for (let tick = 0; tick < 30; tick++) {
      advanceGuests(state);
      const next = state.guests.find(g => g.id === 'g1-4')!.cell;
      expect(Math.abs(next.x - before.x) + Math.abs(next.y - before.y)).toBeLessThanOrEqual(1);
      before = next;
    }
    expect(state.guests.filter(g => g.phase === 'queue').map(g => g.cell)).toEqual([{ x: 10, y: 2 }, { x: 10, y: 1 }]);
  });
  it('round trips each live phase and continues identically', () => {
    const state = service(); const seen = new Set<string>();
    for (let i = 0; i < 6000 && seen.size < 4; i++) {
      step(state, pause);
      for (const g of state.guests) if (!seen.has(g.phase)) {
        seen.add(g.phase);
        const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
        expect(result.ok).toBe(true);
        if (result.ok) { expect(result.snapshot.state).toEqual(state); const copy = structuredClone(state); step(copy, pause); step(result.snapshot.state, pause); expect(result.snapshot.state).toEqual(copy); }
      }
    }
    expect([...seen].sort()).toEqual(['leaving', 'ordering', 'queue', 'to-table']);
  });
});

it('plans twelve ordered Day 2 arrivals deterministically', () => {
  const make = (seed: number) => { const s = createGameState(seed); s.day = 2; s.phase = 'service'; planDay(s); return s; };
  for (let seed = 0; seed < 100; seed++) {
    const s = make(seed);
    expect(s.arrivals).toEqual(make(seed).arrivals);
    expect(s.arrivals).toHaveLength(12);
    expect(s.arrivals[11].id).toBe('g2-12');
    expect(s.arrivals.every((a, i) => a.tick < 7200 && (!i || a.tick > s.arrivals[i - 1].tick))).toBe(true);
    expect(readSnapshot(createSnapshot(s, 1)).ok).toBe(true);
    const last = s.arrivals[11]; s.arrivals = [last]; s.tick = last.tick; advanceGuests(s);
    expect(s.guests[0].id).toBe('g2-12');
    expect(readSnapshot(createSnapshot(s, 1)).ok).toBe(true);
  }
});

it('adds exactly 15% of full patience when the guest sits, once, and preserves it on reload', () => {
  const state = service(); state.arrivals = []; state.items = ['comfy-chairs'];
  state.guests = [guest('g1-1', 'to-table', 2600, 'table-1')];
  state.guests[0]!.cell = { x: 9, y: 2 };
  expect(advanceGuests(state)).toContainEqual({ type: 'GUEST_SEATED', guestId: 'g1-1', tableId: 'table-1' });
  expect(state.guests[0]!.patience).toBe(2600 + 2700 * 0.15);
  const loaded = readSnapshot(createSnapshot(state, 1));
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw Error('save rejected');
  advanceGuests(loaded.snapshot.state);
  expect(loaded.snapshot.state.guests[0]!.patience).toBe(3003);
});

it('uses the size of the selected menu for the next day demand', () => {
  const all = createGameState(4); all.day = 2; all.phase = 'service'; planDay(all);
  const one = createGameState(4); one.day = 2; one.phase = 'service'; one.menu = ['tea']; planDay(one);
  expect(one.arrivals.length).toBeLessThan(all.arrivals.length);
});

describe('demand by reputation', () => {
  const dayTwo = (reputation: number) => { const state = service(); state.day = 2; state.reputation = reputation; planDay(state); return state.arrivals.length; };

  it('plans the day from the rating the last one ended with', () => {
    expect([0, 6500, 10_000].map(dayTwo)).toEqual([6, 12, 15]);
  });

  it('holds the flow at 1.8 guests per table and hour at a rating of 100', () => {
    // Without the cap the noon wave would bring 3.8 an hour to the two tables.
    expect(flow(100, 3, 2, 12 * 60)).toBe(3.6);
    expect(flow(100, 8, 2, 18 * 60)).toBe(3.6);
    expect(flow(100, 3, 1, 12 * 60)).toBe(1.8);
    // 12:00 to 14:00: at the cap a guest is due every 333 ticks, without it every 315.
    const noon = demandOffsets(100, 3, 2, 7200).filter(tick => tick > 3600 && tick <= 6000);
    expect(noon.length).toBeGreaterThan(5);
    noon.slice(1).forEach((tick, i) => expect(tick - noon[i]!).toBeGreaterThanOrEqual(333));
  });
});

describe('greeting', () => {
  /** Both tables taken, two more at the door. */
  function crowded() {
    const state = service(); state.arrivals = [];
    state.guests = [guest('g1-1', 'ordering', 900, 'table-1'), guest('g1-2', 'ordering', 900, 'table-2'),
      guest('g1-3', 'queue', 900), { ...guest('g1-4', 'queue', 900), cell: { x: 10, y: 1 } }];
    return state;
  }
  const greeted = (state: GameState) => state.guests.filter(g => g.greeted).map(g => g.id);
  const hellos = (events: { type: string }[]) => events.filter(event => event.type === 'GUEST_GREETED');
  function arrive(state: GameState) {
    const events: StepEvent[] = [];
    while (state.characters.some(hero => hero.walk)) step(state, pause, events);
    return events;
  }

  it('happens when the daughter takes an order, and the father cannot even go to the table', () => {
    const state = crowded();
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'table-1' })).toMatchObject({ accepted: false, reason: 'other-hero' });
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' });
    const events = arrive(state);
    expect(events).toContainEqual(expect.objectContaining({ type: 'ORDER_TAKEN', guestId: 'g1-1' }));
    expect(greeted(state)).toEqual(['g1-1']);
    expect(hellos(events)).toHaveLength(1);
  });

  it('reaches the whole queue when the daughter arrives at the entrance, once per guest', () => {
    const state = crowded();
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'entrance' });
    expect(greeted(state)).toEqual([]);
    expect(hellos(arrive(state))).toEqual([{ type: 'GUEST_GREETED', guestId: 'g1-3' }, { type: 'GUEST_GREETED', guestId: 'g1-4' }]);
    expect(greeted(state)).toEqual(['g1-3', 'g1-4']);
    // Tapping again where she stands greets nobody twice.
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'entrance' })).toMatchObject({ accepted: true, events: [] });
    const loaded = readSnapshot(createSnapshot(state, 1));
    expect(loaded.ok && greeted(loaded.snapshot.state)).toEqual(['g1-3', 'g1-4']);
  });

  it('also happens when she is there to write the board', () => {
    const state = crowded(); state.items = ['chalkboard'];
    state.characters[1]!.cell = { x: 10, y: 3 };
    const result = dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'board' });
    expect(hellos(result.events)).toHaveLength(2);
    const walking = crowded(); walking.items = ['chalkboard'];
    dispatch(walking, pause, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'board' });
    expect(hellos(arrive(walking))).toHaveLength(2);
  });

  it('is not given by the electronic queue, which leaves the food and the money to Mira', () => {
    const state = service();
    state.items = ['e-queue'];
    const events: StepEvent[] = [];
    for (let i = 0; i < 1000; i++) step(state, pause, events);
    expect(events.filter(event => event.type === 'ORDER_TAKEN').length).toBeGreaterThan(0);
    expect(events.filter(event => ['GUEST_GREETED', 'FOOD_SERVED', 'ORDER_PAID'].includes(event.type))).toEqual([]);
    expect(state.guests.every(guest => guest.phase !== 'ordering' && !guest.greeted)).toBe(true);
  });
  it('is nothing the father does at the door', () => {
    const state = crowded();
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'entrance' });
    expect(hellos(arrive(state))).toEqual([]);
    expect(greeted(state)).toEqual([]);
  });
});



it.each([['student', 200], ['grandma', 300], ['office', 150], ['couple', 400], ['gourmet', 350]] as const)('keeps a %s at the table for %i ticks without spending patience', (type, duration) => {
  const state = service(); state.arrivals = [];
  state.guests = [{ ...guest('g1-1', 'eating', 800, 'table-1'), type, cell: { x: 9, y: 2 }, sinceTick: 10 }];
  state.tick = 10 + duration - 1;
  advanceGuests(state);
  expect(state.guests[0]).toMatchObject({ phase: 'eating', tableId: 'table-1', patience: 800 });
  state.tick++;
  advanceGuests(state);
  expect(state.guests[0]).toMatchObject({ phase: 'to-desk', tableId: null, patience: 800 });
});

it.each(guestTypes.map(type => [type.id, type] as const))('lets the %s guest arrive, order once, eat, pay, review and leave a fact', (id, type) => {
  const state = createGameState(5);
  // The later types come from Day 8.
  const day = type.weight ? 2 : 8;
  Object.assign(state, { day, phase: 'service', skills: ['D01'] });
  state.menu.push('salad');
  state.batches.push(...['tomato', 'cucumber', 'oil'].map(item => ({ id: item, ingredientId: item as 'oil', count: 6, unitCostMinor: 500, expiresDay: expiryOf(item as 'oil', 0) })));
  state.arrivals = [{ id: `g${day}-1`, tick: 0, type: id, budgetMinor: type.budgetMax, returnsDishes: false, patience: type.patienceSeconds * 20 }];
  const until = (phase: Guest['phase']) => { while (state.guests[0]?.phase !== phase) { advanceGuests(state); state.tick++; } };
  until('ordering');
  const tableId = state.guests[0]!.tableId!;
  const daughter = state.characters[1]!;
  useTarget(state, daughter, tableId);
  expect(state.orders).toHaveLength(1);
  // One table and one order, also for the pair; a second tap asks for nothing more.
  useTarget(state, daughter, tableId);
  expect(state.guests.filter(one => one.tableId)).toHaveLength(1);
  expect(orderTickets(state)).toMatchObject([{ tableId }]);
  const { dishId, priceMinor } = state.orders[0]!;
  expect(priceMinor).toBeLessThanOrEqual(type.budgetMax);
  daughter.carrying = plated(100, dishId);
  takeWares(state);
  useTarget(state, daughter, tableId);
  until('paying');
  const cash = state.cashMinor;
  useTarget(state, daughter, 'cash-desk');
  expect(state.cashMinor).toBe(cash + priceMinor);
  expect(state.reviews).toMatchObject([{ type: id, scores: { quality: 79, speed: 100, reliability: 100 } }]);
  expect(state.book.visits[id]).toBe(1);
  expect(state.tableWares[tableId]).toBe(findDish(dishId)!.ware);
  expect(state.book.facts[`${id}:leaves`]).toEqual({ count: 1, day });
  for (const tag of type.likes) {
    expect(state.book.facts[`${id}:${tag}`] !== undefined).toBe((findDish(dishId)!.tags as readonly string[]).includes(tag));
  }
  expect(readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).ok).toBe(true);
});

it('records a guest priced out at the board separately from stockouts', () => {
  const s = service(); s.items = ['chalkboard']; s.menu = ['tea']; s.prices.tea = 4500;
  s.arrivals = [{ ...s.arrivals[0]!, tick: s.tick + 1, budgetMinor: 4499 }];
  step(s, pause);
  expect(s.tally.lost).toEqual({ 'priced-out': 1 });
  expect(s.reviews).toEqual([]);
});

describe('a warning of a delay (D04)', () => {
  /** A student waiting for eggs at table 1, with Mira standing beside it. */
  function waiting(patience = 2000) {
    const state = createGameState(1);
    state.phase = 'service';
    state.skills = ['D03', 'D04'];
    state.guests = [guest('g1-1', 'waiting-food', patience, 'table-1')];
    state.orders = [{ id: 'g1-1', guestId: 'g1-1', dishId: 'fried-eggs', priceMinor: 7000 }];
    const daughter = state.characters[1]!;
    daughter.cell = { ...startLayout.entries.find(({ id }) => id === 'table-1')!.anchors[0]! };
    return { state, daughter };
  }
  const warn = (state: GameState, characterId = 'hero-2') =>
    dispatch(state, pause, { type: 'ASSIGN_TASK', characterId, operationId: 'warn', targetId: 'table-1' });
  const run = (state: GameState, ticks: number) => { for (let i = 0; i < ticks; i++) step(state, pause); };

  it('walks to the table, takes 20 ticks and gives a fifth of the full patience once', () => {
    const { state, daughter } = waiting();
    daughter.cell = { x: 9, y: 3 };
    state.view = 'focus';
    state.activeCharacterId = 'hero-2';
    expect(warn(state).accepted).toBe(true);
    expect(orderTickets(state)[0]!.warning).toBe('going');
    while (daughter.walk) run(state, 1);
    run(state, 19);
    expect(state.guests[0]!.warned).toBe(false);
    // Also in front of the player it is not work done by hand.
    expect(daughter.task).toMatchObject({ operationId: 'warn', mode: 'passive', progress: 19 });
    const before = state.guests[0]!.patience;
    run(state, 1);
    expect(state.guests[0]).toMatchObject({ warned: true, patience: before + 540 - 2 });
    expect(daughter.task).toBeNull();
    expect(orderTickets(state)[0]!.warning).toBe('done');
    expect(warn(state)).toMatchObject({ accepted: false, reason: 'nothing-to-warn' });
  });

  it('is Mira\'s, needs the skill and a guest who waits for food', () => {
    const { state } = waiting();
    expect(warn(state, 'hero-1')).toMatchObject({ accepted: false, reason: 'other-hero' });
    state.guests[0]!.phase = 'ordering';
    expect(warn(state)).toMatchObject({ accepted: false, reason: 'nothing-to-warn' });
    state.guests[0]!.phase = 'waiting-food';
    expect(orderTickets(state)[0]!.warning).toBe('offer');
    state.skills = ['D03'];
    expect(warn(state)).toMatchObject({ accepted: false, reason: 'nothing-to-warn' });
    expect(orderTickets(state)[0]).not.toHaveProperty('warning');
  });

  it('gives nothing when cancelled, and can then be given after all', () => {
    const { state, daughter } = waiting();
    warn(state);
    run(state, 10);
    dispatch(state, pause, { type: 'CANCEL_TASK', characterId: 'hero-2' });
    run(state, 20);
    expect(state.guests[0]).toMatchObject({ warned: false, patience: 2000 - 60 });
    expect(warn(state).accepted).toBe(true);
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' });
    expect(daughter.task).toBeNull();
    expect(state.guests[0]!.warned).toBe(false);
  });

  it('is called off when the dish is brought to the table first', () => {
    const { state, daughter } = waiting();
    warn(state);
    daughter.carrying = plated();
    takeWares(state);
    const result = dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' });
    expect(result.events.map(({ type }) => type)).toEqual(expect.arrayContaining(['TASK_CANCELLED', 'FOOD_SERVED']));
    run(state, 30);
    expect(state.guests[0]).toMatchObject({ phase: 'eating', warned: false });
    expect(daughter.task).toBeNull();
  });

  it('does not pass to the guest who takes the place of the one refused', () => {
    const { state, daughter } = waiting();
    daughter.cell = { x: 9, y: 3 };
    warn(state);
    dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: 'g1-1' });
    expect(daughter.task).toBeNull();
    expect(daughter.walk?.targetId ?? null).toBeNull();
    state.guests = [guest('g1-2', 'waiting-food', 2000, 'table-1')];
    state.orders = [{ id: 'g1-2', guestId: 'g1-2', dishId: 'fried-eggs', priceMinor: 7000 }];
    run(state, 40);
    expect(state.guests[0]).toMatchObject({ warned: false, patience: 2000 - 80 });
  });

  it('saves a guest it is finished for in time, and not one who has already gone', () => {
    const inTime = waiting(40);
    warn(inTime.state);
    // Two units of patience a tick: 2 are left when the twentieth tick of work begins.
    run(inTime.state, 20);
    expect(inTime.state.guests[0]).toMatchObject({ phase: 'waiting-food', warned: true, patience: 540 });

    const late = waiting(38);
    warn(late.state);
    run(late.state, 19);
    expect(late.state.guests[0]).toMatchObject({ phase: 'leaving', warned: false, patience: 0 });
    expect(late.daughter.task).toBeNull();
    run(late.state, 1);
    expect(late.state.guests.every(one => !one.warned)).toBe(true);
  });

  it('stays under 1.6 of the full patience, chairs and greeting included', () => {
    // Full 2700, a greeting 270 and chairs 405: 3375, and the warning's 540 still fit under 4320.
    const { state } = waiting(3375);
    warn(state);
    run(state, 20);
    expect(state.guests[0]!.patience).toBe(3375 - 38 + 540 - 2);
    const full = waiting(4200);
    warn(full.state);
    run(full.state, 20);
    expect(full.state.guests[0]!.patience).toBe(4320 - 2);
  });
});
