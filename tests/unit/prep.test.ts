// Portions cut ahead and kept in the containers (TR §3.3 «T25 prep»).
import { describe, expect, it } from 'vitest';
import { ingredients, type IngredientId } from '../../src/content/ingredients';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { countEvents, lastCall, menuPortions, todayRecord } from '../../src/core/day';
import { fullPatience } from '../../src/core/guests';
import { orderTickets, reservedIngredients, serveAtTable, takeSeatedOrders, useTarget } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { createGameState, PASS_PLACES, type GameState, type HeroId } from '../../src/core/state';
import { createSession, type PrepOffer } from '../../src/app/session';
import { prepQuote } from '../../src/core/recipes';
import { PREP_PLACES } from '../../src/core/stock';
import type { Batch } from '../../src/core/stock';
import { hintOf } from '../../src/core/story';
import { lessons, type LessonId } from '../../src/content/story';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, binLoad } from './waiting';

const pause = createPauseController();

/** A guest at table 1 who waits for this dish. */
function ordered(state: GameState, dishId: string): GameState {
  awaitEggs(state).orders.at(-1)!.dishId = dishId;
  return state;
}

const batch = (ingredientId: IngredientId, count: number, expiresDay: number | null, id = `test-${ingredientId}`): Batch =>
  ({ id, ingredientId, count, unitCostMinor: ingredients.find(item => item.id === ingredientId)!.unitCostMinor, expiresDay });

/** The morning of Day 5 with every chop dish of Lev's own on the menu and plenty for each. */
function morning(containers = true, batches?: Batch[]): GameState {
  const state = createGameState(1);
  Object.assign(state, {
    day: 5,
    menu: ['tea', 'salad', 'pasta', 'soup', 'hot-sandwich'],
    batches: batches ?? [batch('tomato', 20, 8), batch('cucumber', 20, 8), batch('oil', 20, null), batch('pasta', 20, null), batch('bread', 20, 6), batch('cheese', 20, 11)],
  });
  if (containers) Object.assign(state, { wroteOff: true, skills: ['F07'], items: ['containers'] });
  return state;
}

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw new Error(`rejected: ${result.reason}`);
  expect(result.snapshot.state).toStrictEqual(state);
  return result.snapshot.state;
}

const send = (state: GameState, command: Command) => dispatch(state, pause, command);
const prep = (state: GameState, dishId: string, portions: number) => send(state, { type: 'PREP', characterId: 'hero-1', dishId, portions });
const hero = (state: GameState, id: HeroId = 'hero-1') => state.characters.find(character => character.id === id)!;
const units = (state: GameState, ingredientId: IngredientId) => state.batches.reduce((sum, item) => item.ingredientId === ingredientId ? sum + item.count : sum, 0);
const waste = (state: GameState) => state.ledger.entries.filter(entry => entry.kind === 'waste').map(entry => [entry.entityId, entry.amountMinor]);

function until(state: GameState, done: () => boolean, events: StepEvent[] = []): StepEvent[] {
  for (let i = 0; !done(); i++) {
    expect(i).toBeLessThan(3000);
    step(state, pause, events);
  }
  return events;
}

/** Cuts these portions to the end. */
function prepped(state: GameState, dishId: string, portions: number): StepEvent[] {
  expect(prep(state, dishId, portions)).toMatchObject({ accepted: true });
  return until(state, () => !hero(state).task);
}

function go(state: GameState, targetId: string, characterId: HeroId = 'hero-1') {
  const result = send(state, { type: 'WALK', characterId, targetId });
  expect(result).toMatchObject({ accepted: true });
  until(state, () => !hero(state, characterId).walk);
  return result;
}

function counter(state: GameState) {
  expect(send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' })).toMatchObject({ accepted: true });
  until(state, () => !hero(state).task);
}

describe('cutting ahead', () => {
  it('is one portion into his hands without the containers', () => {
    const state = morning(false);
    expect(prep(state, 'salad', 2)).toMatchObject({ accepted: false, reason: 'no-containers' });
    prepped(state, 'salad', 1);
    expect(hero(state).carrying).toMatchObject({ dishId: 'salad', stepsDone: 2, costMinor: 2600 });
    expect([units(state, 'tomato'), state.preps]).toEqual([19, []]);
    expect(prep(state, 'salad', 1)).toMatchObject({ accepted: false, reason: 'hands-full' });
  });

  it('takes only chop dishes on the menu, only from Lev, and only while the day runs', () => {
    const state = morning();
    expect(prep(state, 'tea', 1)).toMatchObject({ reason: 'unknown-dish' });
    expect(prep(state, 'bruschetta', 1)).toMatchObject({ reason: 'unknown-dish' });
    expect(prep(state, 'salad', 0)).toMatchObject({ reason: 'bad-count' });
    expect(send(state, { type: 'PREP', characterId: 'hero-2', dishId: 'salad', portions: 1 })).toMatchObject({ reason: 'other-hero' });
    state.phase = 'evening';
    expect(prep(state, 'salad', 1)).toMatchObject({ reason: 'wrong-phase' });
  });

  it('costs half the work for each further portion and pays the ingredients once, at first touch', () => {
    const state = morning();
    expect(prep(state, 'salad', 6)).toMatchObject({ accepted: true });
    until(state, () => hero(state).task?.operationId === 'chop' && hero(state).task?.stage === 'working');
    let ticks = 0;
    for (; hero(state).task; ticks++) {
      expect(units(state, 'tomato')).toBe(14);
      step(state, pause);
      // Passive again after a tap away, so that the pace is the plain one.
      if (hero(state).task?.mode === 'manual') send(state, { type: 'SET_PASSIVE', characterId: 'hero-1' });
    }
    // 180 for the first and 90 for each of five more, at 3.6 a tick.
    expect(ticks).toBe(175);
    expect([units(state, 'tomato'), units(state, 'cucumber'), units(state, 'oil')]).toEqual([14, 14, 14]);
    expect(state.preps).toEqual([{ id: expect.any(String), dishId: 'salad', costsMinor: Array(6).fill(2600), boosted: 0, worked: 180, lastDay: 6 }]);
    // Nothing moves but the stock: the money is food until it is served or thrown away.
    expect(state.ledger.entries).toEqual([]);
    expect(prep(state, 'pasta', 1)).toMatchObject({ reason: 'containers-full' });
    reload(state);
  });

  it('keeps the share of work done by hand', () => {
    const state = morning();
    expect(prep(state, 'salad', 3)).toMatchObject({ accepted: true });
    until(state, () => {
      send(state, { type: 'GESTURE_PROGRESS', characterId: 'hero-1' });
      return !hero(state).task;
    });
    expect(state.preps[0]).toMatchObject({ worked: 180 });
    expect(state.preps[0]!.boosted).toBe(180);
  });

  it('keeps one paid tray when cancelled, walked away from or reloaded halfway', () => {
    let state = morning();
    prep(state, 'salad', 4);
    until(state, () => (hero(state).task?.progress ?? 0) > 100);
    expect(send(state, { type: 'CANCEL_TASK', characterId: 'hero-1' }).accepted).toBe(true);
    expect([units(state, 'tomato'), state.preps]).toEqual([16, []]);
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' });
    until(state, () => (hero(state).task?.progress ?? 0) > 100);
    go(state, 'shelf');
    expect([hero(state).task, units(state, 'tomato'), state.preps]).toEqual([null, 16, []]);
    go(state, 'shelf');
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' });
    state = reload(state);
    until(state, () => (hero(state).task?.progress ?? 0) > 100);
    state = reload(state);
    until(state, () => !hero(state).task);
    state = reload(state);
    expect([units(state, 'tomato'), state.preps.map(({ costsMinor }) => costsMinor.length)]).toEqual([16, [4]]);
  });

  it('lines up no second cut behind the fetching, which goes on to this one, so that every save loads', () => {
    const state = morning();
    state.skills.push('F09');
    prep(state, 'salad', 2);
    const queue = (operationId: string, targetId: string) => send(state, { type: 'QUEUE_TASK', characterId: 'hero-1', operationId, targetId });
    expect(queue('chop', 'cutting-board')).toMatchObject({ accepted: false, reason: 'duplicate-task' });
    until(state, () => !!hero(state).carrying);
    expect(queue('chop', 'cutting-board')).toMatchObject({ accepted: false, reason: 'duplicate-task' });
    until(state, () => hero(state).task?.operationId === 'chop' && hero(state).task!.stage === 'working');
    reload(state);
  });

  it('covers an order with every portion of a tray, in his hands and on the shelf', () => {
    const state = morning();
    ordered(ordered(state, 'salad'), 'salad');
    prep(state, 'salad', 2);
    until(state, () => hero(state).task?.operationId === 'chop');
    expect(orderTickets(state).map(({ next }) => next)).toEqual(['Нарізати на дошці', 'Нарізати на дошці']);
    go(state, 'shelf');
    expect(state.aside).toMatchObject({ dishId: 'salad', prep: { costsMinor: [2600, 2600] } });
    expect(orderTickets(state).map(({ next }) => next)).toEqual(['Забрати з полиці', 'Забрати з полиці']);
    expect(reservedIngredients(state)).toEqual([]);
    expect(send(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' })).toMatchObject({ reason: 'nothing-to-cook' });
  });

  it('takes the last day of what went into it, and no more than one day further', () => {
    const state = morning(true, [batch('tomato', 1, 5, 'old'), batch('tomato', 9, 8), batch('cucumber', 9, 8), batch('oil', 9, null)]);
    prepped(state, 'salad', 2);
    expect(state.preps[0]!.lastDay).toBe(5);
    prepped(state, 'salad', 1);
    expect(state.preps[1]!.lastDay).toBe(6);
  });

  it('leaves alone what an order for another dish is waiting on', () => {
    const state = morning(true, [batch('tomato', 2, 8), batch('cucumber', 9, 8), batch('oil', 9, null), batch('pasta', 9, null)]);
    ordered(state, 'pasta');
    expect(prep(state, 'salad', 2)).toMatchObject({ reason: 'no-stock' });
    expect(prep(state, 'salad', 1)).toMatchObject({ accepted: true });
    // Its own orders are what it is for.
    send(state, { type: 'CANCEL_TASK', characterId: 'hero-1' });
    expect(prep(state, 'pasta', 2)).toMatchObject({ accepted: true });
  });
});

describe('tips for quick service from the containers', () => {
  function served(containers: boolean, elapsed: number, future = false) {
    const state = morning(containers);
    if (future) state.day = 8;
    prepped(state, 'salad', 1);
    state.phase = 'service';
    state.menu = ['salad'];
    state.guests.push({ id: `g${state.day}-1`, tick: 0, type: 'student', budgetMinor: 7500, returnsDishes: true, substituted: false, greeted: false, warned: false,
      patience: fullPatience('student', 5), phase: 'ordering', sinceTick: 0, quality: null, ware: null, tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0 });
    state.items.push('e-queue');
    takeSeatedOrders(state);
    const start = state.tick;
    if (containers) go(state, 'shelf');
    counter(state);
    go(state, 'pass');
    go(state, 'pass', 'hero-2');
    const ready = reload(state);
    expect(ready.guests[0]!.sinceTick).toBe(start);
    ready.tick = start + elapsed;
    if (future) ready.skills = ['F01', 'F05', 'F14', 'F07', 'D01', 'D02', 'D06', 'D08', 'D09', 'D10', 'J04'];
    serveAtTable(ready, hero(ready, 'hero-2'), 'table-1');
    return reload(ready);
  }

  it('adds the future kitchen tip to the preparation tip and keeps it on reload', () => {
    const state = served(true, 600, true);
    expect(state.orders[0]!.tipMinor).toBe(3500);
    const events: StepEvent[] = [];
    lastCall(state, events);
    countEvents(state.tally, events);
    expect(reload(state).tally.tipsMinor).toBe(3500);
  });

  it.each(['desk', 'closing'] as const)('adds 30 ₴ once at the %s, even after a reload', method => {
    const state = served(true, 600);
    const before = state.cashMinor;
    expect(state.orders[0]).toMatchObject({ priceMinor: 7500, tipMinor: 3000 });
    expect(todayRecord(state).revenueMinor).toBe(0);
    const events: StepEvent[] = [];
    if (method === 'desk') {
      until(state, () => state.guests[0]?.phase === 'paying');
      events.push(...useTarget(state, hero(state, 'hero-2'), 'cash-desk'));
      expect(useTarget(state, hero(state, 'hero-2'), 'cash-desk')).toEqual([]);
    } else {
      lastCall(state, events);
      lastCall(state, events);
    }
    countEvents(state.tally, events);
    expect(events).toContainEqual(expect.objectContaining({ type: 'ORDER_PAID', priceMinor: 7500, tipMinor: 3000 }));
    expect(state.cashMinor - before).toBe(10500);
    expect(todayRecord(state)).toMatchObject({ revenueMinor: 10500, cogsMinor: 2600, tally: { paid: 1, tipsMinor: 3000 } });
  });

  it('rejects a tip of the wrong amount or one attached before service', () => {
    const state = served(true, 600);
    state.orders[0]!.tipMinor = 1;
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(false);
    const waiting = ordered(morning(), 'salad');
    waiting.phase = 'service';
    waiting.orders[0]!.tipMinor = 3000;
    expect(readSnapshot(createSnapshot(waiting, 1)).ok).toBe(false);
  });

  it.each([[true, 601], [false, 600]] as const)('pays only the menu price with containers %s after %i ticks', (containers, elapsed) => {
    const state = served(containers, elapsed);
    const events: StepEvent[] = [];
    lastCall(state, events);
    countEvents(state.tally, events);
    expect(todayRecord(state)).toMatchObject({ revenueMinor: 7500, tally: { paid: 1, tipsMinor: 0 } });
  });
});

describe('using a prepared portion', () => {
  it('counts on tickets and for new orders, and needs neither board nor ingredients', () => {
    const state = morning();
    prepped(state, 'pasta', 2);
    state.batches = [];
    state.phase = 'service';
    state.menu = ['pasta'];
    state.items.push('e-queue');
    state.guests.push({ id: 'g5-1', tick: 0, type: 'student', budgetMinor: 100_000, returnsDishes: true, substituted: false, greeted: false, warned: false,
      patience: fullPatience('student', 5), phase: 'ordering', sinceTick: 0, quality: null, ware: null, tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0 });
    takeSeatedOrders(state);
    expect(state.orders.map(order => order.dishId)).toEqual(['pasta']);
    expect(orderTickets(state)[0]).toMatchObject({ state: 'prepared', next: 'Забрати порцію з полиці' });
    expect(reservedIngredients(state)).toEqual([]);
    expect(send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' })).toMatchObject({ accepted: false, reason: 'take-first' });
  });

  it('goes to the stove from the oldest prep, with its cost and technique', () => {
    const state = morning(true, [batch('tomato', 2, 8, 'cheap'), { ...batch('tomato', 2, 8, 'dear'), unitCostMinor: 5000 }, batch('oil', 9, null), batch('pasta', 9, null)]);
    prepped(state, 'pasta', 2);
    prepped(state, 'pasta', 2);
    const [old, young] = state.preps.map(item => item.costsMinor[0]!);
    expect(young).toBeGreaterThan(old!);
    state.phase = 'service';
    ordered(state, 'pasta');
    go(state, 'shelf');
    go(state, 'stove');
    expect(state.stations.stove!.food).toMatchObject({ dishId: 'pasta', stepsDone: 2, worked: 180, boosted: 0, costMinor: old });
    expect(state.preps.map(item => item.costsMinor)).toEqual([[old], [young, young]]);
    expect([units(state, 'tomato'), units(state, 'pasta')]).toEqual([0, 5]);
    reload(state);
  });

  it('goes to the counter for plating, is paid once and stays if cancelled', () => {
    let state = morning();
    prepped(state, 'salad', 1);
    state.phase = 'service';
    ordered(state, 'salad');
    go(state, 'shelf');
    expect(send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' })).toMatchObject({ accepted: true });
    until(state, () => hero(state).task?.stage === 'working');
    state = reload(state);
    send(state, { type: 'CANCEL_TASK', characterId: 'hero-1' });
    expect([state.preps.length, hero(state).carrying]).toEqual([0, expect.objectContaining({ dishId: 'salad', fromPrep: true })]);
    counter(state);
    expect(hero(state).carrying).toMatchObject({ dishId: 'salad', costMinor: 2600 });
    expect([state.preps, units(state, 'tomato')]).toEqual([[], 19]);
    expect(orderTickets(state)[0]).toMatchObject({ state: 'ready' });
    binLoad(state);
    expect(waste(state)).toEqual([['salad', 2600]]);
  });

  it('assembles a sandwich without bread or cheese left in stock', () => {
    const state = morning();
    prepped(state, 'hot-sandwich', 1);
    state.batches = [];
    state.phase = 'service';
    ordered(state, 'hot-sandwich');
    expect(orderTickets(state)[0]).toMatchObject({ state: 'prepared', next: 'Забрати порцію з полиці' });
    go(state, 'shelf');
    counter(state);
    expect(hero(state).carrying).toMatchObject({ dishId: 'hot-sandwich', stepsDone: 3 });
    go(state, 'stove');
    expect(state.stations.stove!.food).toMatchObject({ dishId: 'hot-sandwich', stepsDone: 3 });
  });

  it('cannot be plated without a clean plate', () => {
    const state = morning();
    prepped(state, 'salad', 1);
    state.phase = 'service';
    ordered(state, 'salad');
    state.wares.plate = { clean: 0, dirty: 6 };
    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'shelf' })).toMatchObject({ accepted: false, reason: 'no-plate' });
  });
});

describe('overnight', () => {
  /** Through the evening and the night into the next morning. */
  function sleep(state: GameState) {
    state.phase = 'night';
    expect(send(state, { type: 'START_NEXT_DAY' })).toMatchObject({ accepted: true });
  }

  it('keeps a prep through the next day and writes it off once afterwards', () => {
    let state = morning(true, [batch('tomato', 20, 8), batch('cucumber', 20, 8), batch('oil', 20, null)]);
    prepped(state, 'salad', 3);
    const { id } = state.preps[0]!;
    sleep(state);
    expect([state.preps.length, waste(state)]).toEqual([1, []]);
    state = reload(state);
    sleep(state);
    expect([state.preps, waste(state)]).toEqual([[], [[id, 7800]]]);
    expect(state.tally.wasted).toEqual({ expired: 7800 });
    state = reload(state);
    sleep(state);
    expect(waste(state)).toEqual([]);
    expect(units(state, 'tomato')).toBe(17);
  });

  it('counts tomorrow\'s portions at night, but not those on their last day', () => {
    const state = morning(true, [batch('tomato', 2, 8), batch('cucumber', 2, 8), batch('oil', 2, null)]);
    prepped(state, 'salad', 2);
    state.phase = 'night';
    expect(menuPortions(state)).toBe(2);
    expect(send(state, { type: 'SELL_ITEM', itemId: 'containers' })).toMatchObject({ accepted: false, reason: 'item-busy' });
    state.preps[0]!.lastDay = 5;
    expect(menuPortions(state)).toBe(0);
  });

  it('can be prepared while closing, and the deadline writes off a paid tray', () => {
    const state = morning();
    // A hundred ticks of closing are left, too few for six portions.
    Object.assign(state, { phase: 'closing', tick: 1000, phaseStartTick: 500 });
    ordered(state, 'tea');
    expect(prep(state, 'salad', 6)).toMatchObject({ accepted: true });
    until(state, () => state.phase === 'evening');
    expect([hero(state).task, state.preps, units(state, 'tomato')]).toEqual([null, [], 14]);
    expect(waste(state)).toContainEqual(['salad', 6 * 2600]);
    reload(state);
  });
});

describe('F07 and the containers', () => {
  it('open with the first real write-off, for good', () => {
    let state = createGameState(1);
    Object.assign(state, { phase: 'night' });
    state.growth['hero-1'] = { level: 2, xp: 0, sp: 1, today: 0 };
    expect(send(state, { type: 'ALLOCATE_SKILL', skillId: 'F07' })).toMatchObject({ accepted: false, reason: 'skill-locked' });
    expect(send(state, { type: 'BUY_ITEM', itemId: 'containers' })).toMatchObject({ accepted: false, reason: 'skill-locked' });
    // The bread of the start stock goes off on the morning of Day 3.
    send(state, { type: 'START_NEXT_DAY' });
    expect(state.wroteOff).toBe(false);
    state.phase = 'night';
    send(state, { type: 'START_NEXT_DAY' });
    expect([waste(state).length, state.wroteOff]).toEqual([1, true]);
    state.phase = 'night';
    send(state, { type: 'START_NEXT_DAY' });
    state.phase = 'night';
    state = reload(state);
    expect(send(state, { type: 'ALLOCATE_SKILL', skillId: 'F07' })).toMatchObject({ accepted: true });
    expect(send(state, { type: 'BUY_ITEM', itemId: 'containers' })).toMatchObject({ accepted: true });
    expect(state.cashMinor).toBe(65_000);
    reload(state);
  });

  it('are refused from a save that could not have them', () => {
    const rejects = (change: (state: GameState) => void) => {
      const state = morning();
      prepped(state, 'salad', 2);
      change(state);
      expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(false);
    };
    rejects(state => { state.wroteOff = false; });
    rejects(state => { state.items = []; });
    rejects(state => { state.preps[0]!.costsMinor = Array(7).fill(1); });
    rejects(state => { state.preps[0]!.lastDay = 4; });
    rejects(state => { state.preps[0]!.dishId = 'tea'; });
  });
});

describe('F08 «Акуратні заготовки»', () => {
  const kept = (batches?: Batch[]) => {
    const state = morning(true, batches);
    state.skills.push('F08');
    return state;
  };

  it('keeps a portion one day longer, and no longer than what went into it', () => {
    const state = kept();
    expect(prepQuote(state, hero(state), 'salad', 2)).toMatchObject({ lastDay: 7 });
    prepped(state, 'salad', 2);
    // The bread of the sandwich is good through Day 6 only.
    expect(prepQuote(state, hero(state), 'hot-sandwich', 1)).toMatchObject({ lastDay: 6 });
    prepped(state, 'hot-sandwich', 1);
    expect(state.preps.map(({ lastDay }) => lastDay)).toEqual([7, 6]);
    reload(state);
  });

  it('writes the portions off the morning after their new last day', () => {
    let state = kept();
    prepped(state, 'salad', 2);
    for (const day of [6, 7]) {
      state.phase = 'night';
      send(state, { type: 'START_NEXT_DAY' });
      expect([state.day, state.preps.length]).toEqual([day, 1]);
      state = reload(state);
    }
    state.phase = 'night';
    send(state, { type: 'START_NEXT_DAY' });
    expect([state.preps, state.tally.wasted.expired! > 0]).toEqual([[], true]);
    reload(state);
  });

  it('is the only way a save holds a portion two days ahead', () => {
    const loads = (state: GameState, lastDay: number) => {
      state.preps[0]!.lastDay = lastDay;
      return readSnapshot(createSnapshot(state, 1)).ok;
    };
    const plain = morning();
    prepped(plain, 'salad', 1);
    expect([loads(plain, 6), loads(plain, 7)]).toEqual([true, false]);
    const state = kept();
    prepped(state, 'salad', 1);
    expect([loads(state, 7), loads(state, 8)]).toEqual([true, false]);
  });
});

describe('the hint for a full pass', () => {
  const only: LessonId[] = lessons.map(({ id }) => id).filter(id => id !== 'discard');
  const hintFor = (state: GameState) => hintOf({ ...state, story: { learned: only, opened: [], hints: true } });

  /** A pass full of tea, and toast in this hero's hands. */
  function jammed(holder: HeroId) {
    const state = morning();
    state.phase = 'service';
    const food = (dishId: string) => ({ dishId, stepsDone: dishId === 'tea' ? 3 : 4, boosted: 0, worked: 210, doneness: 100, platedTick: 0, costMinor: 100 });
    state.pass = Array.from({ length: PASS_PLACES }, () => food('tea'));
    hero(state, holder).carrying = food('toast');
    return state;
  }

  it('sends Mira back to the pass with a dish whose guest has gone, and learns it', () => {
    const state = jammed('hero-2');
    state.pass = [state.pass[0]!];
    state.story.learned = lessons.map(({ id }) => id).filter(id => id !== 'return');
    const hint = hintOf(state)!;
    expect(hint).toEqual({ lessonId: 'return', characterId: 'hero-2', targetId: 'pass', operationId: null });
    expect(send(state, { type: 'WALK', characterId: 'hero-2', targetId: 'pass' }).accepted).toBe(true);
    for (let tick = 0; tick < 100 && hero(state, 'hero-2').carrying; tick++) step(state, pause);
    expect(state.pass.map(({ dishId }) => dishId)).toEqual(['tea', 'toast']);
    expect(state.story.learned).toContain('return');
  });

  it('names the hero whose food nobody waits for, and «Викинути» ends it', () => {
    for (const holder of ['hero-1', 'hero-2'] as const) {
      const state = jammed(holder);
      expect(hintFor(state)).toEqual({ lessonId: 'discard', characterId: holder, targetId: null, operationId: null });
      expect(send(state, { type: 'DISCARD_FOOD', characterId: holder }).accepted).toBe(true);
      expect(hintFor(state)).toBeNull();
    }
  });

  it('has Mira make room for a dish somebody waits for, which then goes on the pass', () => {
    const state = jammed('hero-1');
    ordered(state, 'toast');
    const all = () => hintOf({ ...state, story: { learned: [], opened: [], hints: true } });
    const until = (done: () => boolean) => { for (let tick = 0; !done(); tick++) { expect(tick).toBeLessThan(200); step(state, pause); } };
    expect(hintFor(state)).toEqual({ lessonId: 'discard', characterId: 'hero-2', targetId: 'pass', operationId: null });
    expect(send(state, { type: 'WALK', characterId: 'hero-2', targetId: 'pass' }).accepted).toBe(true);
    until(() => !!hero(state, 'hero-2').carrying && !hero(state, 'hero-2').walk);
    // The free place is Lev's: she is not sent back to it with what she took.
    expect(all()).toMatchObject({ lessonId: 'pass', characterId: 'hero-1' });
    expect(hintOf({ ...state, story: { learned: lessons.map(({ id }) => id).filter(id => id !== 'return'), opened: [], hints: true } })).toBeNull();
    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'pass' }).accepted).toBe(true);
    until(() => !hero(state, 'hero-1').carrying);
    expect(state.pass.map(({ dishId }) => dishId)).toEqual(['tea', 'tea', 'toast']);
    // With a wanted dish on the pass her own hands are what is in the way.
    expect(hintFor(state)).toEqual({ lessonId: 'discard', characterId: 'hero-2', targetId: null, operationId: null });
  });

  it('has Mira make room for the cook, who throws nothing away', () => {
    const state = jammed('hero-1');
    state.staff.push({ id: 'cook-1', works: true, xp: 0, level: 1, jobs: ['cook'], cell: { x: 3, y: 4 }, walk: null, task: null,
      carrying: { ...hero(state, 'hero-1').carrying!, byStaff: true } });
    hero(state, 'hero-1').carrying = null;
    expect(hintFor(state)).toEqual({ lessonId: 'discard', characterId: 'hero-2', targetId: 'pass', operationId: null });
  });

  it('waits while there is room or Mira can still clear the pass', () => {
    const room = jammed('hero-1');
    room.pass.pop();
    expect(hintFor(room)).toBeNull();
    const served = jammed('hero-1');
    ordered(served, 'tea');
    expect(hintFor(served)).toBeNull();
    // Her own hands are what stops her from serving it.
    const stuck = jammed('hero-2');
    ordered(stuck, 'tea');
    expect(hintFor(stuck)).toMatchObject({ characterId: 'hero-2' });
  });
});

describe('the chooser at the board', () => {
  it('quotes the price and the last day without touching the stock', () => {
    const state = morning(true, [batch('tomato', 2, 5, 'old'), batch('tomato', 4, 8), batch('cucumber', 6, 8), batch('oil', 6, null)]);
    const before = structuredClone(state);
    const price = (id: IngredientId) => ingredients.find(item => item.id === id)!.unitCostMinor;
    const salad = price('tomato') + price('cucumber') + price('oil');
    // The old tomatoes go first and end today.
    expect(prepQuote(state, hero(state), 'salad', 3)).toEqual({ rejection: null, costMinor: 3 * salad, lastDay: 5, swapped: [[], [], []] });
    expect(prepQuote(state, hero(state), 'salad', 6)).toMatchObject({ rejection: null, lastDay: 5 });
    expect(prepQuote(state, hero(state), 'soup', 1)).toEqual({ rejection: 'no-stock', costMinor: null, lastDay: null, swapped: [] });
    expect(state).toStrictEqual(before);
    expect(prepQuote(morning(false), hero(morning(false)), 'salad', 1)).toMatchObject({ rejection: null, lastDay: null });
  });

  const board = (state = morning()) => {
    const session = createSession(() => {}, { state });
    const offer = () => JSON.parse(session.prepSnapshot()) as PrepOffer | null;
    session.frame(0);
    session.walkTo('cutting-board');
    return { session, offer };
  };

  it('opens on a tap with nothing on order, and sends Lev with the picked dish and count', () => {
    const { session, offer } = board();
    expect(offer()).toMatchObject({ dishes: ['salad', 'pasta', 'soup', 'hot-sandwich'], dishId: 'salad', portions: 1, freePlaces: PREP_PLACES, more: true, refusal: null });
    expect(session.heroes()[0]).toMatchObject({ task: null, walk: null });
    session.choosePrep('pasta');
    for (let i = 0; i < 10; i += 1) session.changePrep(1);
    expect(offer()).toMatchObject({ dishId: 'pasta', portions: PREP_PLACES, more: false });
    session.changePrep(-4);
    session.confirmPrep();
    expect(offer()).toBeNull();
    expect(session.heroes()[0]!.task).toMatchObject({ operationId: 'take', dishId: 'pasta', portions: 2 });
    // A second tap on the board during pickup leaves the route alone.
    for (let i = 1; i <= 20; i++) session.frame(i * 100);
    session.walkTo('cutting-board');
    expect(offer()).toBeNull();
    expect(session.heroes()[0]!.task).toMatchObject({ portions: 2 });
  });

  it('offers prep in quiet service, but asks for products while an order awaits pickup', () => {
    const quiet = morning();
    quiet.phase = 'service';
    const { offer } = board(quiet);
    expect(offer()).toMatchObject({ dishId: 'salad' });
    const busy = morning();
    busy.phase = 'service';
    ordered(busy, 'salad');
    const pending = board(busy);
    expect(pending.offer()).toBeNull();
    expect(pending.session.rejection()).toBe('Спершу візьми продукти');
  });

  it('names the occupied shelf on every ticket waiting for a portion', () => {
    const state = morning();
    prepped(state, 'salad', 2);
    ordered(ordered(state, 'salad'), 'salad');
    state.aside = { dishId: 'pasta', stepsDone: 1, costMinor: 100, boosted: 0, worked: 0, doneness: null, platedTick: null };
    expect(orderTickets(state).map(ticket => ticket.next)).toEqual(['Полиця зайнята', 'Полиця зайнята']);
    expect(orderTickets(state)[0]!.call?.words).toBe('Полиця зайнята');
  });

  it('closes when the player turns to something else, and is not for Mira', () => {
    const { session, offer } = board();
    session.walkTo('stove');
    expect(offer()).toBeNull();
    session.walkTo('cutting-board');
    session.selectHero('hero-2');
    expect(offer()).toBeNull();
    session.walkTo('cutting-board');
    expect(offer()).toBeNull();
    expect(session.switchPrompt()).toBe('hero-1');
  });

  it('opens on the first dish that can be cut and says why another cannot', () => {
    const { session, offer } = board(morning(true, [batch('bread', 2, 6), batch('cheese', 2, 11), batch('tomato', 2, 8)]));
    expect(offer()).toMatchObject({ dishId: 'hot-sandwich', refusal: null });
    session.choosePrep('salad');
    expect(offer()).toMatchObject({ dishId: 'salad', costMinor: null, more: false, refusal: 'Не вистачає вільних продуктів' });
  });
});
