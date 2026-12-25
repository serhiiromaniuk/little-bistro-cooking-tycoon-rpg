import { expect, it } from 'vitest';
import { dishes, findDish } from '../../src/content/dishes';
import { startLayout } from '../../src/content/layout';
import { findOperation } from '../../src/content/operations';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { levelCost } from '../../src/core/growth';
import { isPlated, nextStep } from '../../src/core/recipes';
import { startingBatches } from '../../src/core/stock';
import { createGameState, WARE_SUPPLY, type GameState, type HeroId } from '../../src/core/state';
import { waresInUse } from '../../src/core/wares';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { costOf } from './waiting';

const heroes: HeroId[] = ['hero-1', 'hero-2'];
const targets = startLayout.entries.map(({ id }) => id);

// A separate deterministic input stream: saving the game must not consume or change it.
function random(seed: number) {
  let value = seed;
  return (limit: number) => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return Math.floor(value / 0x1_0000_0000 * limit);
  };
}

// Where the guests are served; aimed at more often than the rest of the room.
const serviceTargets = ['stove', 'pass', 'table-1', 'table-2', 'cash-desk'];

function command(next: (limit: number) => number, state: GameState): Command {
  // After closing there is little to do but to move on, sometimes by the wrong button.
  if ((state.phase === 'evening' || state.phase === 'night') && next(2)) {
    const onward = state.phase === 'evening' ? 'GO_TO_NIGHT' : 'START_NEXT_DAY';
    return { type: next(4) ? onward : onward === 'GO_TO_NIGHT' ? 'START_NEXT_DAY' : 'GO_TO_NIGHT' };
  }
  const characterId = heroes[next(2)];
  // Pure chance rarely takes a dish through every step, so half of the time the hero moves it on.
  const hero = state.characters.find(({ id }) => id === characterId)!;
  const { carrying } = hero;
  if (carrying && next(2)) {
    const step = nextStep(carrying);
    if (step === 'plate') return { type: 'ASSIGN_TASK', characterId, operationId: 'assemble' };
    if (step === 'heat') return { type: 'WALK', characterId, targetId: 'stove' };
    const order = state.orders.find(({ dishId }) => dishId === carrying.dishId);
    const tableId = state.guests.find(({ id }) => id === order?.guestId)?.tableId;
    if (tableId) return { type: 'WALK', characterId, targetId: tableId };
  }
  // And mostly lets the counter finish.
  if (hero.task?.operationId === 'assemble' && next(4)) return { type: 'SELECT_CHARACTER', characterId };
  const dirtyTable = Object.keys(state.tableWares).find(tableId => state.tableWares[tableId]);
  if (dirtyTable && next(4) === 0) return { type: 'ASSIGN_TASK', characterId, operationId: 'clear', targetId: dirtyTable };
  switch (next(19)) {
    case 18: return { type: 'ASSIGN_TASK', characterId, operationId: 'wash' };
    case 0: case 1: return { type: 'WALK', characterId, targetId: targets[next(targets.length)] };
    case 2: case 11: case 12: case 13: return { type: 'WALK', characterId, targetId: serviceTargets[next(serviceTargets.length)] };
    case 14: return { type: 'DISCARD_FOOD', characterId };
    case 15: return { type: 'REFUSE_ORDER', orderId: state.orders[0]?.id ?? 'none' };
    case 3: return { type: 'ASSIGN_TASK', characterId, operationId: 'chop' };
    case 16: return { type: 'ASSIGN_TASK', characterId, operationId: 'assemble' };
    case 4: case 17: return { type: 'GESTURE_PROGRESS', characterId };
    case 5: return { type: 'SELECT_CHARACTER', characterId };
    case 6: return { type: 'TOGGLE_OVERVIEW' };
    case 7: return { type: 'CANCEL_TASK', characterId };
    case 8: return { type: 'CANCEL_WALK', characterId };
    case 9: return { type: 'SET_PASSIVE', characterId };
    default: return { type: next(2) ? 'PAUSE' : 'RESUME' };
  }
}

/** Portions begun: each must have taken its ingredients, and nothing else may take any. */
function portions(events: (DomainEvent | StepEvent)[], begun: Record<string, number>) {
  for (const event of events) {
    // Assembly is a first step; so is loading a dish that starts on the stove.
    if (event.type === 'DISH_ASSEMBLED' || (event.type === 'DISH_LOADED' && findDish(event.dishId)!.steps[0] === 'heat')) {
      begun[event.dishId] = (begun[event.dishId] ?? 0) + 1;
    }
  }
}

function stockInvariants(state: GameState, supply: number, begun: Record<string, number>, seed: number, tick: number) {
  let used = 0;
  for (const dish of dishes) {
    for (const ingredientId of dish.ingredients) {
      const count = state.batches.reduce((sum, batch) => batch.ingredientId === ingredientId ? sum + batch.count : sum, 0);
      if (count < 0 || count !== supply - (begun[dish.id] ?? 0)) throw Error(`${ingredientId}: seed ${seed}, tick ${tick}`);
      used += (supply - count) * startingBatches().find(batch => batch.ingredientId === ingredientId)!.unitCostMinor;
    }
  }
  const food = [...state.pass, state.stations.stove?.food, ...state.characters.map(({ carrying }) => carrying)];
  for (const item of food) if (item && item.costMinor !== costOf(item.dishId)) throw Error(`cost: seed ${seed}, tick ${tick}`);
  const accounted = food.reduce((sum, item) => sum + (item?.costMinor ?? 0), 0) + state.ledger.entries.reduce((sum, e) => sum + (e.kind === 'cogs' || e.kind === 'waste' ? e.amountMinor : 0), 0)
    + state.history.reduce((sum, day) => sum + day.cogsMinor + day.wasteMinor, 0);
  if (used !== accounted) throw Error(`stock ledger: seed ${seed}, tick ${tick}`);
  const cash = state.ledger.openingMinor + state.ledger.entries.reduce((sum, e) => sum + (e.kind === 'sale' ? e.amountMinor : ['purchase', 'equipment', 'upkeep'].includes(e.kind) ? -e.amountMinor : 0), 0);
  if (state.cashMinor !== cash) throw Error(`cash ledger: seed ${seed}, tick ${tick}`);
}

function invariants(state: GameState, seed: number, tick: number) {
  let manual = 0;
  const owners = new Set<string>();
  for (const hero of state.characters) {
    const task = hero.task;
    if (task) {
      if (task.progress < 0 || task.progress >= findOperation(task.operationId)!.work || !Number.isInteger(task.progress)) throw Error(`progress: seed ${seed}, tick ${tick}`);
      if (task.mode === 'manual') manual++;
    }
    // A walk and task to the same station are the same owner.
    const held = new Set([hero.walk?.targetId, task?.targetId]);
    for (const station of held) {
      if (!station || Object.hasOwn(startLayout.guestCells.seats, station)) continue;
      if (owners.has(station)) throw Error(`duplicate owner ${station}: seed ${seed}, tick ${tick}`);
      owners.add(station);
    }
  }
  if (manual > 1) throw Error(`multiple manual tasks: seed ${seed}, tick ${tick}`);
  const owing = state.guests.filter(({ phase }) => ['waiting-food', 'eating', 'to-desk', 'paying'].includes(phase)).map(({ id }) => id);
  if (owing.sort().join() !== state.orders.map(({ guestId }) => guestId).sort().join()) throw Error(`orders: seed ${seed}, tick ${tick}`);
  const used = waresInUse(state);
  for (const kind of ['plate', 'cup'] as const) {
    const { clean, dirty } = state.wares[kind];
    if (clean < 0 || dirty < 0 || clean + dirty + used[kind] !== WARE_SUPPLY[kind]) throw Error(`${kind}: seed ${seed}, tick ${tick}`);
  }
  for (const { level, xp, sp } of Object.values(state.growth)) {
    if (xp < 0 || xp >= levelCost(level) || sp < 0 || sp > level) throw Error(`growth: seed ${seed}, tick ${tick}`);
  }
  if (!Number.isInteger(state.reputation) || state.reputation < 0 || state.reputation > 10_000) throw Error(`reputation: seed ${seed}, tick ${tick}`);
  if (new Set(state.reviews.map(({ guestId }) => guestId)).size !== state.reviews.length) throw Error(`reviews: seed ${seed}, tick ${tick}`);
  if (state.pass.length > 3 || !state.pass.every(isPlated)) throw Error(`pass: seed ${seed}, tick ${tick}`);
}

it('preserves random sessions across saves without breaking task and station invariants', () => {
  const start = performance.now();
  const counts = { saves: 0, walking: 0, working: 0, boosted: 0, heating: 0, paused: 0, carrying: 0, passed: 0, eating: 0, paying: 0, dirtyTable: 0, returning: 0, clearing: 0, dirtyWare: 0, closing: 0, evening: 0, night: 0, nextDay: 0 };
  const happened = new Set<string>();
  const accepted = new Set<Command['type']>();
  for (let seed = 1; seed <= 200; seed++) {
    const next = random(seed);
    const uninterrupted = createGameState(seed);
    let reloaded = createGameState(seed);
    // Every other day is short of stock, so that it runs out.
    const supply = seed % 2 ? 6 : 1;
    for (const batch of [...uninterrupted.batches, ...reloaded.batches]) batch.count = supply;
    // Half of the days are cut short, so that closing, the night and the next morning come. They
    // start late enough for the service to be moved back without going below tick 0.
    const short = seed % 4 < 2;
    if (short) for (const state of [uninterrupted, reloaded]) state.tick = state.phaseStartTick = 10_000;
    // Some begin with a table to clear: random play rarely serves a guest who leaves a dish.
    if (seed % 5 === 0) for (const state of [uninterrupted, reloaded]) { state.tableWares['table-2'] = 'plate'; state.wares.plate.clean -= 1; }
    const begun: Record<string, number> = {};
    const pauseA = createPauseController();
    const pauseB = createPauseController();
    const pending = new Set<HeroId>();
    let paid = 0;
    const observe = (events: (DomainEvent | StepEvent)[], tick: number) => {
      for (const event of events) {
        happened.add(event.type);
        if (event.type === 'TASK_ASSIGNED') pending.add(event.characterId);
        if (event.type === 'TASK_CANCELLED') pending.delete(event.characterId);
        if (event.type === 'TASK_COMPLETED' && !pending.delete(event.characterId)) throw Error(`repeated completion: seed ${seed}, tick ${tick}`);
        if (event.type === 'ORDER_PAID') paid += event.priceMinor;
        if (event.type === 'GUEST_LEFT' && event.reason === 'stockout') happened.add('stockout');
        if (event.type === 'ACTION_SKIPPED' && event.reason === 'no-stock') happened.add('no-stock');
      }
    };
    for (let tick = 0; tick < 3000; tick++) {
      if (next(10) === 0) {
        const input = command(next, uninterrupted);
        const a = dispatch(uninterrupted, pauseA, input);
        const b = dispatch(reloaded, pauseB, input);
        if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`command mismatch: seed ${seed}, tick ${tick}`);
        if (a.accepted && a.changed) accepted.add(input.type);
        if (!a.accepted && a.reason === 'no-stock') happened.add('no-stock');
        observe(a.events, tick);
        portions(a.events, begun);
      }
      if (tick === 700 && short) for (const state of [uninterrupted, reloaded]) if (state.phase === 'service') state.phaseStartTick -= 5000;
      const eventsA: StepEvent[] = [];
      const eventsB: StepEvent[] = [];
      const advancedA = step(uninterrupted, pauseA, eventsA);
      const advancedB = step(reloaded, pauseB, eventsB);
      if (advancedA !== advancedB || JSON.stringify(eventsA) !== JSON.stringify(eventsB)) throw Error(`step mismatch: seed ${seed}, tick ${tick}`);
      observe(eventsA, tick);
      portions(eventsA, begun);
      stockInvariants(uninterrupted, supply, begun, seed, tick);
      stockInvariants(reloaded, supply, begun, seed, tick);
      invariants(uninterrupted, seed, tick);
      invariants(reloaded, seed, tick);
      if (next(100) === 0) {
        const saved = createSnapshot(reloaded, 1, '2026-01-01T00:00:00.000Z');
        const result = readSnapshot(JSON.parse(JSON.stringify(saved)));
        if (!result.ok) throw Error(`invalid save: seed ${seed}, tick ${tick}: ${JSON.stringify(saved.state)}`);
        reloaded = result.snapshot.state;
        counts.saves++;
        if (reloaded.characters.some(({ walk }) => walk)) counts.walking++;
        if (reloaded.characters.some(({ task }) => task?.stage === 'working')) counts.working++;
        if (reloaded.characters.some(({ task }) => task && task.boostTicks > 0)) counts.boosted++;
        if (reloaded.stations.stove) counts.heating++;
        if (reloaded.characters.some(({ carrying }) => carrying)) counts.carrying++;
        if (reloaded.pass.length) counts.passed++;
        if (reloaded.guests.some(({ phase }) => phase === 'eating')) counts.eating++;
        if (reloaded.guests.some(({ phase }) => phase === 'paying')) counts.paying++;
        if (Object.values(reloaded.tableWares).some(Boolean)) counts.dirtyTable++;
        if (reloaded.guests.some(({ phase, ware }) => phase === 'to-desk' && ware)) counts.returning++;
        if (reloaded.characters.some(({ task }) => task?.operationId === 'clear')) counts.clearing++;
        if (reloaded.wares.plate.dirty + reloaded.wares.cup.dirty) counts.dirtyWare++;
        if (pauseB.latched) counts.paused++;
        if (reloaded.phase === 'closing' || reloaded.phase === 'evening' || reloaded.phase === 'night') counts[reloaded.phase]++;
        if (reloaded.day > 1) counts.nextDay++;
      }
    }
    expect(reloaded, `final state for seed ${seed}`).toEqual(uninterrupted);
    const upkeep = uninterrupted.history.reduce((sum, day) => sum + day.upkeepMinor, 0)
      + uninterrupted.ledger.entries.reduce((sum, e) => sum + (e.kind === 'upkeep' ? e.amountMinor : 0), 0);
    expect(uninterrupted.cashMinor, `cash for seed ${seed}`).toBe(90_000 + paid - upkeep);
    expect(pauseB, `pause for seed ${seed}`).toEqual(pauseA);
  }
  for (const [name, count] of Object.entries(counts)) expect(count, name).toBeGreaterThan(0);
  expect([...happened].sort()).toEqual([
    'ACTION_SKIPPED', 'BOOKS_CLOSED', 'CHARACTER_SELECTED', 'CLOSING_STARTED', 'DAY_STARTED', 'DISH_ASSEMBLED', 'DISH_DISCARDED', 'DISH_LOADED', 'DISH_PLATED', 'DISH_TAKEN', 'DISH_UNAVAILABLE', 'EVENING_STARTED', 'FOOD_DISCARDED', 'FOOD_PASSED', 'FOOD_PICKED',
    'FOOD_SERVED', 'GUEST_ARRIVED', 'GUEST_GREETED', 'GUEST_LEFT', 'GUEST_SEATED', 'NIGHT_STARTED', 'ORDER_DROPPED', 'ORDER_PAID', 'ORDER_TAKEN', 'PAUSED', 'RESUMED', 'STORY_REWARD',
    'TASK_ASSIGNED', 'TASK_BOOSTED', 'TASK_CANCELLED', 'TASK_COMPLETED', 'TASK_MODE_CHANGED', 'VIEW_CHANGED', 'WALK_CANCELLED', 'WALK_ORDERED', 'no-stock', 'stockout',
  ]);
  expect([...accepted].sort()).toEqual(['ASSIGN_TASK', 'CANCEL_TASK', 'CANCEL_WALK', 'DISCARD_FOOD', 'GESTURE_PROGRESS', 'GO_TO_NIGHT', 'PAUSE', 'REFUSE_ORDER', 'RESUME', 'SELECT_CHARACTER', 'SET_PASSIVE', 'START_NEXT_DAY', 'TOGGLE_OVERVIEW', 'WALK']);
  expect(performance.now() - start).toBeLessThan(5000);
}, 10000);
