import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type DomainEvent } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, heroStartCells, type HeroId } from '../../src/core/state';
import { heatOf } from '../../src/core/heat';
import { nextStep, startFood } from '../../src/core/recipes';
import { dirtyWareCount, loadDishwasher, wareCount, waresWhole } from '../../src/core/wares';
import { uncoveredOrders } from '../../src/core/orders';
import { beginClosing, beginEvening, lastCall, dayReport, eveningReport, loanOffered, menuPortions, spendingReport, startNextDay, suppliesOffered, todayRecord, weekReport } from '../../src/core/day';
import { adviceOf } from '../../src/core/story';
import { closeBooks, post, type LedgerKind } from '../../src/core/ledger';
import { reputationAfter } from '../../src/core/reviews';
import { roomOf } from '../../src/core/room';
import { HATCH_CELL, type Guest } from '../../src/core/guests';
import { startLayout, type Cell } from '../../src/content/layout';
import { ingredients } from '../../src/content/ingredients';
import { dishes } from '../../src/content/dishes';
import type { GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitToast, pan, plated, takeWares, washMove } from './waiting';
import { expiryOf } from '../../src/core/stock';

/** A save and a load, as between two sessions; reading also checks that the wares add up. */
function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick} in ${state.phase}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

/** Plays the timed phases of the day `state` is in, up to its evening. */
function play(seed: number, player: boolean, reloads = false, state = createGameState(seed)) {
  const phases: string[] = [];
  const pause = createPauseController();
  const events: (StepEvent | DomainEvent)[] = [];
  const send = (hero: HeroId, targetId: string) => {
    const result = dispatch(state, pause, { type: 'WALK', characterId: hero, targetId });
    events.push(...result.events);
  };
  const task = (hero: HeroId, operationId: string, targetId: string) => {
    const result = dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: hero, operationId, targetId });
    events.push(...result.events);
  };
  /** Sends Lev on with the washing, if any waits for him. */
  const washUp = () => {
    const move = washMove(state);
    if (move) events.push(...dispatch(state, pause, move).events);
    return move !== null;
  };
  while (true) {
    if (player && (state.phase === 'service' || state.phase === 'closing')) {
      const cook = state.characters[0]!;
      const server = state.characters[1]!;
      if (!server.walk && !server.task) {
        const guest = state.guests.find(g => g.phase === 'paying');
        const ordering = state.guests.find(g => g.phase === 'ordering');
        const serving = state.guests.find(g => g.phase === 'waiting-food' && state.orders.some(o => o.guestId === g.id && o.dishId === server.carrying?.dishId));
        const dirtyTable = Object.keys(state.tableWares).find(id => state.tableWares[id]);
        if (guest) send(server.id, 'cash-desk');
        else if (serving) send(server.id, serving.tableId!);
        else if (ordering) send(server.id, ordering.tableId!);
        else if (!server.carrying && state.pass.length) send(server.id, 'pass');
        else if (dirtyTable) task(server.id, 'clear', dirtyTable);
      }
      if (!cook.walk && !cook.task) {
        const food = cook.carrying;
        const pan = state.stations.stove;
        if (food && nextStep(food) === null) send(cook.id, 'pass');
        else if (food && nextStep(food) === 'heat' && !pan) send(cook.id, 'stove');
        else if (food && nextStep(food) === 'assemble') task(cook.id, 'assemble', 'counter');
        else if (food && nextStep(food) === 'plate') {
          const ware = food.dishId === 'tea' ? 'cup' : 'plate';
          if (state.wares[ware].clean) task(cook.id, 'assemble', 'counter');
          else washUp();
        } else if (!food && pan && heatOf(pan, state.tick).stage !== 'heating') send(cook.id, 'stove');
        else if (!food && !pan) {
          const order = uncoveredOrders(state)[0];
          const short = !state.wares.plate.clean || !state.wares.cup.clean;
          // Washing waits for the orders, unless a kind of clean ware has run out.
          if ((order && !short) || !washUp()) {
            if (order) task(cook.id, 'take', order.dishId === 'tea' ? 'tea-corner' : 'fridge');
          }
        }
      }
    }
    const tickEvents: StepEvent[] = [];
    if (!step(state, pause, tickEvents)) break;
    events.push(...tickEvents);
    if (!waresWhole(state)) throw Error(`seed ${seed}, tick ${state.tick}: a piece of ware is lost`);
    if (phases.at(-1) !== state.phase) phases.push(state.phase);
    // Every tick, so also the last one before each boundary and the first one after it.
    if (reloads) state = reload(state);
  }
  return { state, events, phases };
}

describe('a whole seeded Day 1', () => {
  it('serves at least six guests and accounts for every payment over 20 seeds', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { state, events } = play(seed, true);
      const paid = events.filter(e => e.type === 'ORDER_PAID');
      expect(paid.length, `seed ${seed}`).toBeGreaterThanOrEqual(6);
      expect(state.cashMinor, `seed ${seed}`).toBe(90_000 + paid.reduce((sum, e) => sum + e.priceMinor, 0) - 10_000);
      expect(state.phase, `seed ${seed}`).toBe('evening');
      const report = dayReport(todayRecord(state));
      expect(report, `seed ${seed}`).toMatchObject({ revenueMinor: state.cashMinor - 80_000, upkeepMinor: 10_000, openingMinor: 90_000, closingMinor: state.cashMinor,
        resultMinor: report.revenueMinor - report.cogsMinor - report.wasteMinor - 10_000, averageCheckMinor: Math.round(report.revenueMinor / paid.length) });
      const lost = Object.values(state.tally.lost).reduce((sum, count) => sum + count, 0);
      expect(state.tally, `seed ${seed}`).toMatchObject({ arrived: 8, paid: paid.length });
      expect(state.tally.paid + lost, `seed ${seed}`).toBe(8);
      expect(Object.values(state.tally.served).reduce((sum, count) => sum + count, 0), `seed ${seed}`).toBe(events.filter(e => e.type === 'FOOD_SERVED').length);
      expect(events.filter(e => e.type === 'GUEST_ARRIVED'), `seed ${seed}`).toHaveLength(8);
      // Enough for the first skill on the night of Day 1; every payment and a profit count.
      expect(state.growth['hero-2'].sp, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      expect(state.growth['hero-2'].today, `seed ${seed}`).toBe(5 * paid.length + (report.resultMinor > 0 ? 15 : 0));
    }
  });
  it('plays on the same way through a save at every tick, into the second day', () => {
    // Without a player somebody is still in the house when the service ends, so closing takes ticks.
    const straight = play(3, false);
    const reloaded = play(3, false, true);
    expect(reloaded.phases).toEqual(['morning', 'service', 'closing', 'evening']);
    expect(reloaded.state).toEqual(straight.state);
    expect(reloaded.events).toEqual(straight.events);

    const pause = createPauseController();
    let state = reloaded.state;
    for (const type of ['GO_TO_NIGHT', 'START_NEXT_DAY'] as const) {
      for (const copy of [straight.state, state]) expect(dispatch(copy, pause, { type }).accepted).toBe(true);
      state = reload(state);
    }
    for (let i = 0; i < 700; i += 1) {
      step(straight.state, pause);
      step(state, pause);
      state = reload(state);
    }
    expect(state).toMatchObject({ day: 2, phase: 'service' });
    expect(state).toEqual(straight.state);
  });
  it('leaves no guest or reserved table at the end without a player', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { state } = play(seed, false);
      expect(state.arrivals, `seed ${seed}`).toHaveLength(0);
      expect(state.guests, `seed ${seed}`).toHaveLength(0);
      expect(Object.values(state.tableWares).every(ware => ware === null)).toBe(true);
    }
  });
});

const stockValue = (state: GameState) => state.batches.reduce((sum, batch) => sum + batch.count * batch.unitCostMinor, 0);

/** Portions of each ingredient the scripted player opens a day with. */
const RESTOCK_TO = 8;

describe('three seeded days with a night of shopping between them', () => {
  it('earns money, each day reconciled, over 20 seeds', () => {
    for (let seed = 0; seed < 20; seed++) {
      let state = createGameState(seed);
      const pause = createPauseController();
      for (let day = 1; day <= 3; day++) {
        const note = `seed ${seed} day ${day}`;
        const stock = stockValue(state);
        const played = play(seed, true, false, state);
        state = reload(played.state);
        expect(state, note).toMatchObject({ day, phase: 'evening' });
        const report = dayReport(todayRecord(state));
        const sales = played.events.filter(e => e.type === 'ORDER_PAID').reduce((sum, e) => sum + e.priceMinor, 0);
        expect(report.revenueMinor, note).toBe(sales);
        expect(state.cashMinor, note).toBe(report.openingMinor + sales - report.upkeepMinor);
        // What expired left the stock before the day's count of it began.
        const usedMinor = report.cogsMinor + report.wasteMinor - (report.tally.wasted.expired ?? 0);
        expect(stock - stockValue(state), note).toBe(usedMinor);
        if (day === 3) break;
        expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted, note).toBe(true);
        const needed = new Set(dishes.filter(dish => state.menu.includes(dish.id)).flatMap(dish => dish.ingredients));
        const lines = ingredients.filter(({ id }) => needed.has(id)).flatMap(({ id }) => {
          const count = RESTOCK_TO - state.batches.reduce((sum, b) => b.ingredientId === id ? sum + b.count : sum, 0);
          return count > 0 ? [{ ingredientId: id, count }] : [];
        });
        const before = state.cashMinor;
        expect(dispatch(state, pause, { type: 'BUY_STOCK', supplierId: 'market', lines }).accepted, note).toBe(true);
        const bought = before - state.cashMinor;
        expect(stockValue(state), note).toBe(stock - usedMinor + bought);
        expect(dispatch(state, pause, { type: 'START_NEXT_DAY' }).accepted, note).toBe(true);
        expect(state.history.at(-1), note).toMatchObject({ day, purchasesMinor: bought, closingMinor: before - bought });
        expect(state.ledger.openingMinor, note).toBe(before - bought);
        // The only entries of a new morning are what expired overnight.
        expect(state.ledger.entries.reduce((sum, entry) => sum + (entry.kind === 'waste' ? entry.amountMinor : NaN), 0), note).toBe(state.tally.wasted.expired ?? 0);
      }
      expect(state.cashMinor, `seed ${seed}`).toBeGreaterThan(90_000);
    }
  });
});

describe('the first seven shifts', () => {
  it('buys an upgrade, serves with both heroes, adds up in the week report and goes on into Day 8', () => {
    for (let seed = 0; seed < 5; seed++) {
      let state = createGameState(seed);
      const pause = createPauseController();
      const cooks = new Set<string>();
      let sales = 0;
      let bought = 0;
      for (let day = 1; day <= 8; day++) {
        const note = `seed ${seed} day ${day}`;
        const played = play(seed, true, false, state);
        state = reload(played.state);
        expect(state, note).toMatchObject({ day, phase: 'evening' });
        for (const event of played.events) if (event.type === 'WALK_ORDERED' || event.type === 'TASK_ASSIGNED') cooks.add(event.characterId);
        const paid = played.events.filter(e => e.type === 'ORDER_PAID');
        expect(paid.length, note).toBeGreaterThan(0);
        if (day <= 7) sales += paid.reduce((sum, e) => sum + e.priceMinor, 0);
        if (day === 7) {
          const week = weekReport(state)!;
          expect(week.tally.paid, note).toBeGreaterThanOrEqual(40);
          expect(week, note).toMatchObject({ openingMinor: 90_000, closingMinor: state.cashMinor, revenueMinor: sales, equipmentMinor: bought, upkeepMinor: 70_000,
            resultMinor: week.revenueMinor - week.cogsMinor - week.wasteMinor - week.upkeepMinor });
          expect(week.openingMinor + week.revenueMinor + week.resaleMinor + week.loanMinor - week.upkeepMinor - week.purchasesMinor - week.equipmentMinor - week.repaymentMinor, note)
            .toBe(week.closingMinor);
          expect(week.tally.arrived, note).toBe(week.tally.paid + Object.values(week.tally.lost).reduce((sum, count) => sum + count, 0));
          expect(adviceOf(state)!.choices.length, note).toBeGreaterThan(1);
        } else expect(weekReport(state), note).toBeNull();
        if (day === 8) break;
        expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted, note).toBe(true);
        if (day === 1) {
          expect(dispatch(state, pause, { type: 'BUY_ITEM', itemId: 'comfy-chairs' }).accepted, note).toBe(true);
          bought = 25_000;
        }
        const needed = new Set(dishes.filter(dish => state.menu.includes(dish.id)).flatMap(dish => dish.ingredients));
        const lines = ingredients.filter(({ id }) => needed.has(id)).flatMap(({ id }) => {
          const count = 12 - state.batches.reduce((sum, b) => b.ingredientId === id ? sum + b.count : sum, 0);
          return count > 0 ? [{ ingredientId: id, count }] : [];
        });
        expect(dispatch(state, pause, { type: 'BUY_STOCK', supplierId: 'market', lines }).accepted, note).toBe(true);
        expect(dispatch(state, pause, { type: 'START_NEXT_DAY' }).accepted, note).toBe(true);
        state = reload(state);
      }
      expect([...cooks].sort(), `seed ${seed}`).toEqual(['hero-1', 'hero-2']);
    }
  });
});

type GuestPhase = Guest['phase'];
const { seats, desk, door, queue } = startLayout.guestCells;
const route = (from: Cell, to: Cell) => roomOf({ built: [] }).paths.findPath(from, to)!.slice(1);
const ORDERED: readonly GuestPhase[] = ['waiting-food', 'eating', 'to-desk', 'paying'];

/** A house with one guest in that phase, one tick before the end of service or of closing. */
function house(phase: GuestPhase, boundary: 'service' | 'closing'): GameState {
  const state = createGameState(1);
  state.tick = 10_000;
  state.phase = boundary;
  state.phaseStartTick = state.tick - (boundary === 'service' ? 6000 : 600) + 1;
  const guest: Guest = { id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 2000,
    phase, sinceTick: 0, quality: null, ware: null, tableId: null, cell: { ...seats['table-1']! }, path: [], stepTicks: 0 };
  if (['to-table', 'ordering', 'waiting-food', 'eating'].includes(phase)) guest.tableId = 'table-1';
  if (phase === 'queue') guest.cell = { ...queue[0]! };
  if (phase === 'to-table') Object.assign(guest, { cell: { ...door }, path: route(door, seats['table-1']!) });
  if (phase === 'eating') Object.assign(guest, { sinceTick: state.tick, quality: 79, ware: 'plate' });
  if (phase === 'to-desk') Object.assign(guest, { quality: 79, ware: 'plate', path: [...route(guest.cell, HATCH_CELL), ...route(HATCH_CELL, desk)] });
  if (phase === 'paying') Object.assign(guest, { sinceTick: state.tick, quality: 79, cell: { ...desk } });
  if (phase === 'leaving') Object.assign(guest, { cell: { ...desk }, path: route(desk, door) });
  state.guests = [guest];
  if (ORDERED.includes(phase)) state.orders = [{ id: guest.id, guestId: guest.id, dishId: 'fried-eggs', priceMinor: 7000 }];
  return takeWares(state);
}

function tick(state: GameState) {
  const events: StepEvent[] = [];
  expect(step(state, createPauseController(), events)).toBe(true);
  return events;
}

const phases: readonly GuestPhase[] = ['queue', 'to-table', 'ordering', 'waiting-food', 'eating', 'to-desk', 'paying', 'leaving'];

describe('closing', () => {
  it.each(phases)('begins with a guest in %s', (phase) => {
    const state = reload(house(phase, 'service'));
    state.arrivals = [{ id: 'g1-2', tick: state.tick + 500, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2700 }];
    const events = tick(state);
    expect(state).toMatchObject({ phase: 'closing', phaseStartTick: state.tick, arrivals: [] });
    const sentHome = ['queue', 'to-table', 'ordering'].includes(phase);
    expect(events.filter(event => event.type === 'GUEST_LEFT')).toEqual(sentHome ? [{ type: 'GUEST_LEFT', guestId: 'g1-1', reason: 'closed' }] : []);
    expect(state.tally.lost).toEqual(sentHome ? { closed: 1 } : {});
    expect(state.guests).toMatchObject([{ phase: sentHome ? 'leaving' : phase }]);
    expect(state.orders).toHaveLength(ORDERED.includes(phase) ? 1 : 0);
    reload(state);
  });

  it.each(phases)('calls time on a guest in %s', (phase) => {
    const state = reload(house(phase, 'closing'));
    const events = tick(state);
    expect(state).toMatchObject({ phase: 'evening', phaseStartTick: state.tick, guests: [], orders: [] });
    const pays = phase === 'eating' || phase === 'to-desk' || phase === 'paying';
    expect(events.filter(event => event.type === 'ORDER_PAID')).toEqual(pays
      ? [{ type: 'ORDER_PAID', orderId: 'g1-1', guestId: 'g1-1', characterId: null, priceMinor: 7000 }] : []);
    expect(state.cashMinor).toBe(90_000 + (pays ? 7000 : 0) - 10_000);
    // A seated guest leaves the plate on the table; a guest on the way returns it to the rack.
    const held = phase === 'eating' || phase === 'to-desk' ? 1 : 0;
    expect([state.wares.plate.clean, state.rack.plate, state.tableWares['table-1']]).toEqual([6 - held, phase === 'to-desk' ? 1 : 0, phase === 'eating' ? 'plate' : null]);
    expect(state.tally.paid).toBe(pays ? 1 : 0);
    expect(state.tally.lost).toEqual(pays || phase === 'leaving' ? {} : { closed: 1 });
    reload(state);
  });

  it('still counts a dish served on the last tick', () => {
    const state = house('waiting-food', 'closing');
    const server = state.characters[1]!;
    server.cell = { x: 7, y: 3 };
    server.walk = { targetId: 'table-1', path: [{ x: 7, y: 2 }], stepTicks: 2 };
    server.carrying = plated();
    takeWares(Object.assign(state, { wares: createGameState(0).wares }));
    const types = tick(reload(state) && state).map(event => event.type);
    expect(types).toEqual(expect.arrayContaining(['FOOD_SERVED', 'ORDER_PAID', 'EVENING_STARTED']));
    expect(state.tally).toMatchObject({ paid: 1, served: { 'fried-eggs': 1 } });
    expect([state.wares.plate, state.tableWares['table-1']]).toEqual([{ clean: 5, dirty: 0 }, 'plate']);
  });

  it('gives way to the evening on the tick the last guest is gone', () => {
    const state = house('leaving', 'closing');
    state.phaseStartTick = state.tick;
    let ticks = 0;
    while (state.guests.length) {
      expect(state.phase).toBe('closing');
      tick(state);
      reload(state);
      ticks += 1;
    }
    expect(state).toMatchObject({ phase: 'evening', phaseStartTick: state.tick });
    expect(ticks).toBeLessThan(600);
  });

  it('is over at once when the house is empty at the end of service', () => {
    const state = house('leaving', 'service');
    state.guests = [];
    expect(tick(state).map(event => event.type)).toEqual(['CLOSING_STARTED', 'BOOKS_CLOSED', 'STORY_REWARD', 'EVENING_STARTED']);
    expect(state.phase).toBe('evening');
  });
});

describe('closing boundaries', () => {
  it('keeps the closing deadline and the final report unchanged on repeat entry', () => {
    const state = house('paying', 'service');
    const events: StepEvent[] = [];
    beginClosing(state, events);
    const started = state.phaseStartTick;
    state.tick += 50;
    beginClosing(state, events);
    expect(state.phaseStartTick).toBe(started);
    expect(events.filter(event => event.type === 'CLOSING_STARTED')).toHaveLength(1);
    lastCall(state, events);
    lastCall(state, events);
    beginEvening(state, events);
    const after = structuredClone(state);
    beginEvening(state, events);
    beginClosing(state, events);
    expect(state).toEqual(after);
    expect(events.filter(event => event.type === 'ORDER_PAID')).toHaveLength(1);
    expect(events.filter(event => event.type === 'EVENING_STARTED')).toHaveLength(1);
  });

  it('waits for a payer at the till and settles the other guest at the deadline', () => {
    const state = house('paying', 'closing');
    state.phaseStartTick = state.tick;
    const seated = house('eating', 'closing').guests[0]!;
    Object.assign(seated, { id: 'g1-2', tableId: 'table-2', cell: { ...seats['table-2']! }, sinceTick: state.tick });
    state.guests.push(seated);
    state.orders.push({ id: 'g1-2', guestId: 'g1-2', dishId: 'fried-eggs', priceMinor: 7000 });
    takeWares(state);
    for (let i = 0; i < 10; i++) tick(state);
    expect(state.phase).toBe('closing');
    expect(state.tally.paid).toBe(0);
    state.phaseStartTick = state.tick - 599;
    const events = tick(state);
    expect(events.filter(event => event.type === 'ORDER_PAID')).toHaveLength(2);
    expect(state.tally.paid).toBe(2);
    expect(state.orders).toEqual([]);
    expect(state.tableWares['table-2']).toBe('plate');
    expect(waresWhole(state)).toBe(true);
  });

  it('writes off food in every holder and returns held ware while preserving overnight stock', () => {
    const state = house('paying', 'closing');
    state.phase = 'night';
    state.skills = ['D03', 'D11'];
    expect(dispatch(state, createPauseController(), { type: 'HIRE_WORKER', workerId: 'helper-1' }).accepted).toBe(true);
    state.phase = 'closing';
    const worker = state.staff[0]!;
    state.stations.stove = pan(state.tick);
    state.stations.stove2 = pan(state.tick, 'tea');
    state.characters[0]!.carrying = plated();
    state.characters[1]!.carrying = plated(100, 'tea');
    worker.carrying = plated();
    state.pass = [plated()];
    state.aside = pan(state.tick).food;
    worker.load = ['plate'];
    state.wares.cup.dirty = 1;
    state.drainer.plate = 1;
    state.dishwasher = { plate: 1, cup: 0, remaining: 20 };
    takeWares(state);
    const batches = structuredClone(state.batches);
    const expectedWaste = [state.stations.stove.food, state.stations.stove2.food, ...state.characters.map(h => h.carrying!), worker.carrying, ...state.pass, state.aside].reduce((sum, food) => sum + food.costMinor, 0);
    const events = tick(state);
    expect(state.phase).toBe('evening');
    expect(state.tally).toMatchObject({ paid: 1, wasted: { unsold: expectedWaste } });
    expect(state.ledger.entries.filter(e => e.kind === 'waste').reduce((sum, e) => sum + e.amountMinor, 0)).toBe(expectedWaste);
    expect(state).toMatchObject({ stations: { stove: null, stove2: null }, pass: [], aside: null, batches, dishwasher: { plate: 1, cup: 0, remaining: 19 }, drainer: { plate: 1 }, wares: { cup: { dirty: 1 } } });
    expect(worker).toMatchObject({ carrying: null, task: null });
    expect(worker.load).toBeUndefined();
    expect(waresWhole(state)).toBe(true);
    expect(events.filter(e => e.type === 'ORDER_PAID')).toHaveLength(1);
  });
});

describe('evening, night and the next day', () => {
  /** An evening reached with work under way everywhere. */
  function evening() {
    const state = house('waiting-food', 'closing');
    const [cook, server] = [state.characters[0]!, state.characters[1]!];
    state.stations.stove = pan(state.tick - 10);
    state.pass = [plated()];
    cook.carrying = plated(100, 'tea');
    cook.walk = { targetId: 'fridge', path: [{ x: 2, y: 2 }, { x: 1, y: 2 }, { x: 1, y: 1 }], stepTicks: 0 };
    server.task = { operationId: 'clear', targetId: 'table-2', stage: 'working', mode: 'passive', progress: 5, boostTicks: 0, boosted: 0, dishId: null };
    server.cell = { x: 7, y: 5 };
    state.tableWares['table-2'] = 'plate';
    state.wares.plate.dirty = 1;
    takeWares(Object.assign(state, { wares: { plate: { clean: 5, dirty: 1 }, cup: { clean: 2, dirty: 0 } } }));
    // The batch of tea is used up.
    state.batches.find(batch => batch.ingredientId === 'tea')!.count = 0;
    state.batches.find(batch => batch.ingredientId === 'water')!.count = 5;
    tick(reload(state) && state);
    return state;
  }

  it('drops the work and closes the books once', () => {
    const state = evening();
    expect(state.phase).toBe('evening');
    expect(state.characters.map(({ walk, task, carrying }) => [walk, task, carrying])).toEqual([[null, null, null], [null, null, null]]);
    expect(state).toMatchObject({ pass: [], stations: { stove: null }, tableWares: { 'table-2': 'plate' } });
    expect(state.ledger.entries.map(entry => entry.kind)).toEqual(['waste', 'waste', 'waste', 'upkeep']);
    expect(state.cashMinor).toBe(80_000);
    const restored = reload(state);
    expect(step(restored, createPauseController())).toBe(false);
    expect(closeBooks(restored)).toEqual([]);
    expect(restored).toEqual(state);
  });

  it('takes each transition once, in its own phase and not while paused', () => {
    let state = evening();
    const pause = createPauseController();
    const send = (type: 'GO_TO_NIGHT' | 'START_NEXT_DAY' | 'OPEN_BISTRO') => dispatch(state, pause, { type });
    const refused = (type: Parameters<typeof send>[0], reason = 'wrong-phase') => {
      const before = structuredClone(state);
      expect(send(type)).toMatchObject({ accepted: false, reason });
      expect(state).toEqual(before);
    };
    refused('START_NEXT_DAY');
    refused('OPEN_BISTRO');
    dispatch(state, pause, { type: 'PAUSE' });
    refused('GO_TO_NIGHT', 'paused');
    dispatch(state, pause, { type: 'RESUME' });
    expect(send('GO_TO_NIGHT')).toMatchObject({ accepted: true, events: [{ type: 'NIGHT_STARTED' }] });
    refused('GO_TO_NIGHT');
    state = reload(state);
    expect(state.phase).toBe('night');
    dispatch(state, pause, { type: 'PAUSE' });
    refused('START_NEXT_DAY', 'paused');
    dispatch(state, pause, { type: 'RESUME' });
    expect(send('START_NEXT_DAY')).toMatchObject({ accepted: true, events: [{ type: 'DAY_STARTED' }] });
    refused('START_NEXT_DAY');
    refused('GO_TO_NIGHT');
    state = reload(state);
    expect(state).toMatchObject({ phase: 'morning', day: 2, phaseStartTick: state.tick });
    expect(send('OPEN_BISTRO').accepted).toBe(true);
    refused('OPEN_BISTRO');
    expect(state.arrivals.map(arrival => arrival.id)).toContain('g2-1');
    expect(reload(state).phase).toBe('service');
  });

  it('keeps the finished day and opens the next one in one change', () => {
    const state = evening();
    const pause = createPauseController();
    dispatch(state, pause, { type: 'GO_TO_NIGHT' });
    dispatch(state, pause, { type: 'BUY_STOCK', supplierId: 'market', lines: [{ ingredientId: 'tea', count: 2 }] });
    const spent = state.cashMinor;
    const today = todayRecord(state);
    dispatch(state, pause, { type: 'START_NEXT_DAY' });
    expect(state.history).toEqual([today]);
    expect(today).toMatchObject({ day: 1, openingMinor: 90_000, closingMinor: 79_000, purchasesMinor: 1000, upkeepMinor: 10_000, revenueMinor: 0 });
    expect(dayReport(today).resultMinor).toBe(-today.wasteMinor - 10_000);
    expect(state.ledger).toEqual({ openingMinor: spent, entries: [] });
    expect(state.tally).toEqual({ arrived: 0, paid: 0, lost: {}, served: {}, servedByStaff: {}, tipsMinor: 0, missing: {}, wasted: {}, helped: {} });
    expect(state.batches.every(batch => batch.count > 0)).toBe(true);
    expect(state.batches.filter(batch => batch.ingredientId === 'tea')).toHaveLength(1);
    expect(state.characters.map(hero => hero.cell)).toEqual([heroStartCells['hero-1'], heroStartCells['hero-2']]);
    expect(state.tableWares['table-2']).toBe('plate');
    reload(state);
  });

  it('keeps the last 30 days', () => {
    const state = createGameState(1);
    for (let day = 1; day <= 32; day += 1) {
      state.phase = 'night';
      expect(dispatch(state, createPauseController(), { type: 'START_NEXT_DAY' }).accepted).toBe(true);
    }
    expect(state.history.map(record => record.day)).toEqual(Array.from({ length: 30 }, (_, i) => i + 3));
    reload(state);
  });
});

describe('the rating', () => {
  /** A closing whose last guest is about to run out of time with the food still to come. */
  function lastGuest() {
    const state = house('waiting-food', 'closing');
    state.reviews = [{ guestId: 'g1-2', type: 'student', scores: { speed: 100 }, score: 100 }];
    return state;
  }

  it('moves once, on entering the evening, with the last guest counted', () => {
    let state = reload(lastGuest());
    tick(state);
    // The last guest has 2000 of 2700 left: (15*100 + 10*70 + 10*50 + 10*0) / 45 = 60.
    expect(state.reviews.map(review => review.score)).toEqual([100, 60]);
    // 0.75 * 65 + 0.25 * 80 = 68.75
    expect(state).toMatchObject({ phase: 'evening', reputation: 6875 });
    for (let i = 0; i < 3; i += 1) {
      state = reload(state);
      expect(step(state, createPauseController())).toBe(false);
    }
    const pause = createPauseController();
    dispatch(state, pause, { type: 'GO_TO_NIGHT' });
    state = reload(state);
    expect(state.reputation).toBe(6875);
    dispatch(state, pause, { type: 'START_NEXT_DAY' });
    state = reload(state);
    expect(state).toMatchObject({ reputation: 6875, reviews: [], history: [{ reputation: 6875, reviewCount: 2 }] });
  });

  it('stays without reviews', () => {
    const state = house('leaving', 'service');
    state.reputation = 7100;
    state.guests = [];
    tick(state);
    expect(state).toMatchObject({ phase: 'evening', reputation: 7100, reviews: [] });
    expect(todayRecord(state)).toMatchObject({ reputation: 7100, reviewCount: 0 });
  });

  it('follows from the reviews of a whole played day', () => {
    for (let seed = 0; seed < 5; seed++) {
      const { state } = play(seed, true);
      expect(state.reviews.length, `seed ${seed}`).toBeGreaterThanOrEqual(state.tally.paid);
      expect(state.reputation, `seed ${seed}`).toBe(reputationAfter(6500, state.reviews));
    }
  });
});


describe('the spending of a day and what earns the equipment back (D06)', () => {
  const report = (paid: number, ...entries: [LedgerKind, number][]) => {
    const state = createGameState(1);
    state.cashMinor = 1_000_000;
    entries.forEach(([kind, amount], index) => expect(post(state, kind, amount, String(index))).toBe(true));
    state.tally.paid = paid;
    return spendingReport(state);
  };

  it('adds up the money paid out by category, without food already bought', () => {
    expect(report(1, ['sale', 7000], ['cogs', 2000], ['waste', 900], ['purchase', 2400], ['equipment', 25_000], ['upkeep', 10_000], ['wages', 12_000]))
      .toEqual({ purchasesMinor: 2400, equipmentMinor: 25_000, upkeepMinor: 10_000, repairMinor: 0, wagesMinor: 12_000, totalMinor: 49_400, paid: 1, salesToCover: 5 });
  });

  it('rounds a fraction of a sale up and leaves an exact count alone', () => {
    // Two orders brought 10 000 after COGS: 5 000 each.
    const sold: [LedgerKind, number][] = [['sale', 14_000], ['cogs', 4000]];
    expect(report(2, ...sold, ['equipment', 25_000]).salesToCover).toBe(5);
    expect(report(2, ...sold, ['equipment', 25_001]).salesToCover).toBe(6);
  });

  it('is zero when no equipment was bought, even with nothing sold', () => {
    expect(report(0).salesToCover).toBe(0);
    expect(report(0, ['purchase', 2400]).salesToCover).toBe(0);
    expect(report(1, ['sale', 7000], ['cogs', 9000]).salesToCover).toBe(0);
  });

  it('gives no estimate without a sale, or when sales do not beat their COGS', () => {
    expect(report(0, ['equipment', 25_000]).salesToCover).toBeNull();
    expect(report(1, ['sale', 2000], ['cogs', 2000], ['equipment', 25_000]).salesToCover).toBeNull();
    expect(report(1, ['sale', 2000], ['cogs', 3000], ['equipment', 25_000]).salesToCover).toBeNull();
  });

  it('still estimates on a day whose result is a loss after waste and upkeep', () => {
    expect(report(1, ['sale', 7000], ['cogs', 2000], ['waste', 4000], ['upkeep', 10_000], ['equipment', 8000]).salesToCover).toBe(2);
  });
});

it('keeps a full rack and then a running dishwasher through two nights and reloads', () => {
  let state = createGameState(1);
  const pause = createPauseController();
  state.items.push('dishwasher');
  state.skills.push('F05', 'F14');
  state.wares.plate.clean = 0;
  state.wares.cup.clean = 0;
  state.rack = { plate: 6, cup: 2 };
  const close = () => {
    state.phase = 'closing';
    state.phaseStartTick = state.tick;
    state.guests = [];
    step(state, pause);
    expect(state.phase).toBe('evening');
    expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted).toBe(true);
    state = reload(state);
  };
  const morning = () => {
    expect(dispatch(state, pause, { type: 'START_NEXT_DAY' }).accepted).toBe(true);
    state = reload(state);
    expect(wareCount(state)).toEqual({ plate: 6, cup: 2 });
  };
  close();
  expect(dirtyWareCount(state)).toBe(8);
  morning();
  expect(state.rack).toEqual({ plate: 6, cup: 2 });

  state.rack = { plate: 0, cup: 0 };
  state.wares.plate.dirty = 4;
  state.wares.cup.dirty = 1;
  expect(loadDishwasher(state)).toBe(true);
  state.tableWares['table-1'] = 'plate';
  state.rack.plate = 1;
  state.drainer.cup = 1;
  close();
  const remaining = state.dishwasher!.remaining;
  expect(dirtyWareCount(state)).toBe(7);
  morning();
  expect(state).toMatchObject({ tableWares: { 'table-1': 'plate' }, rack: { plate: 1, cup: 0 }, drainer: { plate: 0, cup: 1 }, dishwasher: { plate: 4, cup: 1, remaining } });
  step(state, pause);
  expect(state.dishwasher!.remaining).toBe(remaining - 1);
  expect(dirtyWareCount(state)).toBe(7);
  state.dishwasher!.remaining = 0;
  expect(dirtyWareCount(state)).toBe(2);
});

describe('the night loan', () => {
  type Stock = Partial<Record<(typeof ingredients)[number]['id'], number>>;
  const batchesOf = (stock: Stock) => ingredients.filter(({ id }) => stock[id])
    .map(({ id, unitCostMinor }) => ({ id: `test-${id}`, ingredientId: id, count: stock[id]!, unitCostMinor, expiresDay: expiryOf(id, 1) }));

  /** A night with this much in the till and in the stock. */
  function night(cashMinor: number, stock: Stock = {}, menu = ['tea', 'toast', 'fried-eggs']) {
    const state = createGameState(1);
    Object.assign(state, { phase: 'night', cashMinor, menu, batches: batchesOf(stock) });
    state.ledger.openingMinor = cashMinor;
    return state;
  }
  const send = (state: GameState, command: Parameters<typeof dispatch>[2]) => dispatch(state, createPauseController(), command);
  const borrow = (state: GameState) => send(state, { type: 'TAKE_LOAN' });

  /** The next day takes this much, is closed, and its night begins. */
  function nextNight(state: GameState, salesMinor: number) {
    expect(startNextDay(state)).toBe(true);
    if (salesMinor) post(state, 'sale', salesMinor, `g${state.day}-1`);
    closeBooks(state);
    state.phase = 'night';
  }
  const repaid = (state: GameState) => state.ledger.entries.filter(entry => entry.kind === 'repayment').map(entry => entry.amountMinor);

  it('is offered below 200 ₴ with fewer than six portions, and only at night', () => {
    const five = { tea: 5, water: 5 };
    expect(loanOffered(night(19_999, five))).toBe(true);
    expect(loanOffered(night(20_000, five))).toBe(false);
    expect(loanOffered(night(19_999, { tea: 6, water: 6 }))).toBe(false);
    // Three of one and three of another make six.
    expect(loanOffered(night(19_999, { tea: 3, water: 3, eggs: 3, butter: 3 }))).toBe(false);
    // Bread and cheese serve either dish, not both.
    expect(loanOffered(night(19_999, { bread: 5, butter: 5, cheese: 5, tomato: 5 }, ['toast', 'hot-sandwich']))).toBe(true);

    const morning = night(0);
    morning.phase = 'morning';
    expect(loanOffered(morning)).toBe(false);
    expect(borrow(morning)).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    expect(borrow(night(20_000))).toMatchObject({ accepted: false, reason: 'loan-unavailable' });
  });

  it('comes with a purchase that empties the till and leaves too little food', () => {
    const state = night(25_000);
    expect(loanOffered(state)).toBe(false);
    expect(send(state, { type: 'BUY_STOCK', supplierId: 'market', lines: [{ ingredientId: 'bread', count: 8 }] }).accepted).toBe(true);
    expect(state.cashMinor).toBe(19_400);
    expect(loanOffered(state)).toBe(true);
    expect(send(state, { type: 'BUY_STOCK', supplierId: 'market', lines: [{ ingredientId: 'butter', count: 6 }, { ingredientId: 'cheese', count: 6 }] }).accepted).toBe(true);
    expect(loanOffered(state)).toBe(false);
  });

  it('comes and goes with the menu', () => {
    const state = night(10_000, { tea: 6, water: 6 });
    expect(loanOffered(state)).toBe(false);
    expect(send(state, { type: 'SET_MENU', dishIds: ['toast'] }).accepted).toBe(true);
    expect(loanOffered(state)).toBe(true);
    expect(send(state, { type: 'SET_MENU', dishIds: ['toast', 'tea'] }).accepted).toBe(true);
    expect(loanOffered(state)).toBe(false);
  });

  it('is offered again the next night to a player who went to the morning without it, after an empty day', () => {
    const state = night(0, { cream: 4 });
    expect(loanOffered(state)).toBe(true);
    nextNight(state, 0);
    expect(loanOffered(state)).toBe(true);
    expect(borrow(state).accepted).toBe(true);
    expect(send(state, { type: 'BUY_STOCK', supplierId: 'market', lines: [{ ingredientId: 'bread', count: 6 }, { ingredientId: 'butter', count: 6 }, { ingredientId: 'cheese', count: 6 }] }).accepted).toBe(true);
    expect(menuPortions(state)).toBe(6);
  });

  it('pays 400 ₴ once, replays the same from a save and stays out of the result', () => {
    const state = night(10_000);
    const loaded = reload(state);
    expect(borrow(state)).toMatchObject({ accepted: true, events: [{ type: 'LOAN_TAKEN', amountMinor: 40_000 }] });
    borrow(loaded);
    expect(loaded).toEqual(state);
    expect(state).toMatchObject({ cashMinor: 50_000, loan: { borrowedDay: 1, owedMinor: 40_000, repaidDay: null } });
    expect(dayReport(todayRecord(state))).toMatchObject({ revenueMinor: 0, resultMinor: 0, loanMinor: 40_000 });
    expect(spendingReport(state)).toMatchObject({ totalMinor: 0 });
    // Short again, but still owing.
    post(state, 'purchase', 45_000, 'drain');
    const again = reload(state);
    expect(borrow(again)).toMatchObject({ accepted: false, reason: 'loan-unavailable' });
    expect(again).toEqual(state);
    startNextDay(again);
    expect(eveningReport(again)).toMatchObject({ lastNight: { loanMinor: 40_000 }, debtMinor: 40_000 });
  });

  it('takes 50 ₴ from the third open day, never below 200 ₴, and carries the rest', () => {
    let state = night(10_000);
    borrow(state);
    for (const day of [2, 3]) {
      nextNight(state, 30_000);
      expect([state.day, repaid(state)]).toEqual([day, []]);
    }
    nextNight(state, 30_000);
    expect([state.day, repaid(state), state.loan!.owedMinor]).toEqual([4, [5_000], 35_000]);
    // Replayed after a load, the closing takes nothing more.
    state = reload(state);
    expect(closeBooks(state)).toEqual([]);
    expect(repaid(state)).toEqual([5_000]);
    // Financing is apart from what the day earned: 300 ₴ of sales less 100 ₴ of upkeep.
    expect(dayReport(todayRecord(state))).toMatchObject({ resultMinor: 20_000, repaymentMinor: 5_000 });

    // Upkeep leaves 220 ₴: only 20 ₴ is above the floor.
    post(state, 'purchase', state.cashMinor - 12_000, 'drain');
    nextNight(state, 20_000);
    expect([state.cashMinor, repaid(state), state.loan!.owedMinor]).toEqual([20_000, [2_000], 33_000]);
    nextNight(state, 0);
    expect([state.cashMinor, repaid(state), state.loan!.owedMinor]).toEqual([10_000, [], 33_000]);
    expect(reload(state)).toEqual(state);
  });

  it('lends again only after seven full open days without debt', () => {
    let state = night(10_000);
    borrow(state);
    while (state.loan!.owedMinor) {
      nextNight(state, 30_000);
      state = reload(state);
    }
    expect(state.loan).toEqual({ borrowedDay: 1, owedMinor: 0, repaidDay: 11 });
    post(state, 'purchase', state.cashMinor - 10_000, 'drain');
    state.batches = [];
    for (let day = 11; day < 18; day += 1) {
      expect([state.day, borrow(state).accepted]).toEqual([day, false]);
      // Upkeep and the sales cancel out, so the till stays low.
      nextNight(state, 10_000);
    }
    state = reload(state);
    expect(state.day).toBe(18);
    expect(borrow(state).accepted).toBe(true);
    expect(state.loan).toEqual({ borrowedDay: 18, owedMinor: 40_000, repaidDay: null });
  });

  describe('and the emergency menu when there is none', () => {
    const take = (state: GameState) => send(state, { type: 'TAKE_SUPPLIES' });
    const free = (state: GameState) => state.batches.filter(batch => batch.emergency).map(({ ingredientId, count }) => [ingredientId, count]);
    const sixOfEach = [['tea', 6], ['water', 6], ['bread', 6], ['butter', 6], ['cheese', 6]];
    /** A short night with a loan still owed. */
    function owing(cashMinor = 10_000, stock: Stock = {}, menu?: string[]) {
      const state = night(cashMinor, stock, menu);
      state.day = 2;
      state.loan = { borrowedDay: 1, owedMinor: 40_000, repaidDay: null };
      return state;
    }

    it('is offered only on a short night without a loan', () => {
      expect(suppliesOffered(owing())).toBe(true);
      expect(suppliesOffered(owing(20_000))).toBe(false);
      expect(suppliesOffered(owing(10_000, { tea: 6, water: 6 }))).toBe(false);
      expect(suppliesOffered(night(10_000))).toBe(false);
      expect(take(night(10_000))).toMatchObject({ accepted: false, reason: 'supplies-unavailable' });
      // Paid off, a loan rests for seven days; then it is the loan that is offered.
      const resting = owing();
      Object.assign(resting, { day: 10, loan: { borrowedDay: 1, owedMinor: 0, repaidDay: 4 } });
      expect([suppliesOffered(resting), loanOffered(resting)]).toEqual([true, false]);
      resting.day = 11;
      expect([suppliesOffered(resting), loanOffered(resting)]).toEqual([false, true]);
      const morning = owing();
      morning.phase = 'morning';
      expect(take(morning)).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    });

    it('comes on the night of the loan too, once the money is spent again', () => {
      const state = night(10_000);
      borrow(state);
      expect(suppliesOffered(state)).toBe(false);
      expect(send(state, { type: 'BUY_ITEM', itemId: 'record-player' }).accepted).toBe(true);
      expect(suppliesOffered(state)).toBe(true);
    });

    it('gives six teas and six toasts once, free, and keeps both on the menu', () => {
      const state = owing(10_000, {}, ['fried-eggs']);
      expect(take(state)).toMatchObject({ accepted: true, events: [{ type: 'SUPPLIES_TAKEN' }] });
      expect(free(state)).toEqual(sixOfEach);
      expect(state.batches.every(batch => batch.unitCostMinor === 0)).toBe(true);
      expect(state.menu).toEqual(['fried-eggs', 'tea', 'toast']);
      expect([state.cashMinor, state.ledger.entries]).toEqual([10_000, []]);
      const taken = reload(state);
      expect(take(taken)).toMatchObject({ accepted: false, reason: 'supplies-unavailable' });
      for (const dishIds of [['tea'], ['toast', 'fried-eggs']]) expect(send(taken, { type: 'SET_MENU', dishIds })).toMatchObject({ accepted: false, reason: 'emergency-menu' });
      expect(taken).toEqual(state);
      expect(send(taken, { type: 'SET_MENU', dishIds: ['toast', 'tea'] }).accepted).toBe(true);
    });

    it('lets a penniless morning sell six toasts, and no seventh', () => {
      const state = owing(0, {}, ['fried-eggs']);
      take(state);
      for (const type of ['START_NEXT_DAY', 'OPEN_BISTRO'] as const) expect(send(state, { type }).accepted).toBe(true);
      const pause = createPauseController();
      const [cook, server] = state.characters as [GameState['characters'][number], GameState['characters'][number]];
      const walk = (characterId: HeroId, targetId: string) => dispatch(state, pause, { type: 'WALK', characterId, targetId });
      const assemble = () => dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: cook.id, operationId: 'assemble', targetId: 'counter' });
      const events: (StepEvent | DomainEvent)[] = [];
      for (let n = 1; n <= 6; n++) {
        // One guest at a time, in place of the day's own.
        state.arrivals = [];
        state.guests = [];
        state.tableWares = {};
        takeWares(awaitToast(state));
        state.guests[0]!.id = state.orders[0]!.id = state.orders[0]!.guestId = `g2-${n}`;
        const paid = () => events.filter(event => event.type === 'ORDER_PAID').length;
        for (let tick = 0; paid() < n; tick++) {
          expect(tick, `toast ${n}`).toBeLessThan(2000);
          if (!cook.task && !cook.walk) {
            const food = cook.carrying;
            const stove = state.stations.stove;
            if (!food) {
              if (stove) { if (heatOf(stove, state.tick).stage !== 'heating') walk(cook.id, 'stove'); }
              else if (!state.pass.length && !server.carrying && state.orders.length) dispatch(state, pause, { type: 'PICKUP', characterId: cook.id, targetId: 'fridge' });
            } else if (nextStep(food) === 'heat') walk(cook.id, 'stove');
            else if (nextStep(food) === 'plate' || nextStep(food) === 'assemble') assemble();
            else walk(cook.id, 'pass');
          }
          if (!server.task && !server.walk) {
            if (state.guests[0]?.phase === 'paying') walk(server.id, 'cash-desk');
            else if (server.carrying) walk(server.id, state.guests[0]!.tableId!);
            else if (state.pass.length) walk(server.id, 'pass');
          }
          const tickEvents: StepEvent[] = [];
          expect(step(state, pause, tickEvents)).toBe(true);
          events.push(...tickEvents);
        }
      }
      expect(state.cashMinor).toBe(6 * 5500);
      expect(events.filter(event => event.type === 'FOOD_SERVED').map(event => event.dishId)).toEqual(Array(6).fill('toast'));
      // Teas are left, but nothing for another toast.
      expect(free(state).filter(([, count]) => count)).toEqual([['tea', 6], ['water', 6]]);
      expect(assemble().accepted).toBe(false);
    });

    it('expires at closing without waste, and leaves what was bought', () => {
      const state = owing(10_000, { tea: 2, bread: 1 });
      take(state);
      expect(startNextDay(state)).toBe(true);
      expect(free(state)).toEqual(sixOfEach);
      // A toast made of them is on the stove when the day ends.
      state.stations.stove = { food: { ...startFood(state, 'toast'), stepsDone: 2, worked: 180 }, startTick: state.tick };
      expect(closeBooks(state)).toMatchObject([{ type: 'BOOKS_CLOSED', wasteMinor: 0 }]);
      expect(free(state)).toEqual([]);
      expect(state.batches.map(({ ingredientId, count }) => [ingredientId, count])).toEqual([['tea', 2], ['bread', 1]]);
      state.phase = 'night';
      expect(send(state, { type: 'SET_MENU', dishIds: ['fried-eggs'] }).accepted).toBe(true);
      // Still short and still owing, so it is offered again.
      expect(suppliesOffered(state)).toBe(true);
    });
  });
});
