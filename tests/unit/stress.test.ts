import { expect, it } from 'vitest';
import { dishes, findDish } from '../../src/content/dishes';
import { isShared } from '../../src/content/heroes';
import { startLayout } from '../../src/content/layout';
import { findOperation } from '../../src/content/operations';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { standApart } from '../../src/core/movement';
import { createPauseController } from '../../src/core/pause';
import { levelCost } from '../../src/core/growth';
import { heatOf } from '../../src/core/heat';
import { levCall, miraCall, offersShelf, orderTickets, ticketFor, uncoveredOrders, waitingLine } from '../../src/core/orders';
import { guestTypes } from '../../src/content/guests';
import { competingKeystone, skills } from '../../src/content/skills';
import { staff } from '../../src/content/staff';
import { fullPatience } from '../../src/core/guests';
import { breakLeftTicks } from '../../src/core/shift';
import { hintOf } from '../../src/core/story';
import { followUps, workOf } from '../../src/core/tasks';
import { wareCount } from '../../src/core/wares';
import type { LessonId } from '../../src/content/story';
import { nextMove, stranded } from './player';
import { isPlated, nextStep } from '../../src/core/recipes';
import { ingredients } from '../../src/content/ingredients';
import { createGameState, inHomeZone, worksAt, type GameState, type HeroId } from '../../src/core/state';
import { hasWashedWare, toWash, WARE_KINDS, wareOf, waresWhole } from '../../src/core/wares';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, costOf, washMove } from './waiting';
import { expiryOf } from '../../src/core/stock';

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

// Where the guests are served; each hero aims at their own more often than at the rest of the room.
const serviceTargets: Record<HeroId, string[]> = { 'hero-1': ['stove', 'pass'], 'hero-2': ['pass', 'table-1', 'table-2', 'cash-desk'] };

function command(next: (limit: number) => number, state: GameState): Command {
  // After closing there is little to do but to move on, sometimes by the wrong button.
  if ((state.phase === 'evening' || state.phase === 'night') && next(2)) {
    const onward = state.phase === 'evening' ? 'GO_TO_NIGHT' : 'START_NEXT_DAY';
    return { type: next(4) ? onward : onward === 'GO_TO_NIGHT' ? 'START_NEXT_DAY' : 'GO_TO_NIGHT' };
  }
  const characterId = heroes[next(2)];
  // Pure chance rarely takes a dish through every step, so mostly the hero moves it on.
  const hero = state.characters.find(({ id }) => id === characterId)!;
  const { carrying } = hero;
  if (hero.task?.mode === 'manual' && next(2)) return { type: 'GESTURE_PROGRESS', characterId };
  if (characterId === 'hero-1' && !carrying && !hero.task && !hero.walk && state.orders.length && next(4)) {
    const pan = state.stations.stove;
    if (pan && heatOf(pan, state.tick).stage !== 'heating') return { type: 'WALK', characterId, targetId: 'stove' };
    const dish = uncoveredOrders(state)[0]?.dishId;
    if (dish && !pan) return { type: 'PICKUP', characterId, targetId: dish === 'tea' ? 'tea-corner' : 'fridge' };
  }
  if (carrying && next(4)) {
    const step = nextStep(carrying);
    if (step === 'chop') return { type: 'ASSIGN_TASK', characterId, operationId: 'chop' };
    if (step === 'plate' || step === 'assemble') return { type: 'ASSIGN_TASK', characterId, operationId: 'assemble' };
    if (step === 'heat') return { type: 'WALK', characterId, targetId: 'stove' };
    if (characterId === 'hero-1') return { type: 'WALK', characterId, targetId: 'pass' };
    const order = state.orders.find(({ dishId }) => dishId === carrying.dishId);
    const tableId = state.guests.find(({ id }) => id === order?.guestId)?.tableId;
    if (tableId) return { type: 'WALK', characterId, targetId: tableId };
  }
  // A dish crosses to the hall only if the daughter goes for it.
  if (!carrying && characterId === 'hero-2' && state.pass.length && next(4)) return { type: 'WALK', characterId, targetId: 'pass' };
  // And mostly lets the counter finish.
  if ((hero.task?.operationId === 'assemble' || hero.task?.operationId === 'chop') && next(4)) return { type: 'SELECT_CHARACTER', characterId };
  const dirtyTable = Object.keys(state.tableWares).find(tableId => state.tableWares[tableId]);
  if (dirtyTable && next(4) === 0) return { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'clear', targetId: dirtyTable };
  // What was set aside is rarely fetched by pure chance.
  if (characterId === 'hero-1' && state.aside && !carrying && !hero.task && next(4) === 0) return { type: 'WALK', characterId, targetId: 'shelf' };
  switch (next(19)) {
    case 18: return { type: 'ASSIGN_TASK', characterId: next(4) ? 'hero-1' : characterId, operationId: 'wash' };
    case 0: case 1: return { type: 'WALK', characterId, targetId: targets[next(targets.length)] };
    case 2: case 11: case 12: case 13: return { type: 'WALK', characterId, targetId: serviceTargets[characterId][next(serviceTargets[characterId].length)]! };
    case 14: return { type: 'DISCARD_FOOD', characterId };
    case 15: return { type: 'REFUSE_ORDER', orderId: state.orders[0]?.id ?? 'none' };
    case 3: return { type: 'PICKUP', characterId, targetId: next(2) ? 'fridge' : 'tea-corner' };
    case 16: return { type: 'ASSIGN_TASK', characterId: next(4) ? 'hero-1' : characterId, operationId: 'assemble' };
    case 4: case 17: return { type: 'GESTURE_PROGRESS', characterId };
    case 5: return { type: 'SELECT_CHARACTER', characterId };
    case 6: return { type: 'TOGGLE_OVERVIEW' };
    case 7: return { type: 'CANCEL_TASK', characterId };
    case 8: return { type: 'CANCEL_WALK', characterId };
    case 9: return { type: 'SET_PASSIVE', characterId };
    default: return { type: next(2) ? 'PAUSE' : 'RESUME' };
  }
}

/** A cook who forgets the pan until it is burnt: only the cook can take it off, so chance rarely lets it burn. */
function forgetful(input: Command, state: GameState): Command {
  const pan = state.stations.stove;
  if (state.seed % 4 !== 1 || !pan || input.type !== 'WALK' || input.targetId !== 'stove' || heatOf(pan, state.tick).stage === 'burnt') return input;
  return { ...input, targetId: 'fridge' };
}

/** Portions begun: each must have taken its ingredients, and nothing else may take any. */
function portions(events: (DomainEvent | StepEvent)[], begun: Record<string, number>) {
  for (const event of events) {
    if (event.type === 'INGREDIENTS_TAKEN') {
      begun[event.dishId] = (begun[event.dishId] ?? 0) + event.portions;
    }
  }
}

// Which dishes take each ingredient, worked out once: the check below runs on every tick.
const usage = ingredients.map(({ id, unitCostMinor }) => ({ id, unitCostMinor, dishIds: dishes.filter(dish => dish.ingredients.includes(id)).map(dish => dish.id) }));

function stockInvariants(state: GameState, stocked: ReadonlySet<string>, supply: number, begun: Record<string, number>, expired: Record<string, number>, seed: number, tick: number) {
  let used = 0;
  const counts: Record<string, number> = {};
  for (const batch of state.batches) counts[batch.ingredientId] = (counts[batch.ingredientId] ?? 0) + batch.count;
  for (const { id, unitCostMinor, dishIds } of usage) {
    const count = counts[id] ?? 0;
    const supplied = stocked.has(id) ? supply : 0;
    let taken = 0;
    for (const dishId of dishIds) taken += begun[dishId] ?? 0;
    const gone = expired[id] ?? 0;
    if (count < 0 || count !== supplied - taken - gone) throw Error(`${id}: seed ${seed}, tick ${tick}`);
    used += (taken + gone) * unitCostMinor;
  }
  const food = [...state.pass, state.aside, state.stations.stove?.food, ...state.characters.map(({ carrying }) => carrying)];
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
    // Nobody leaves their zone, works or heads outside it, or holds in the hall what only the kitchen can finish.
    const foreign = !inHomeZone(hero.id, hero.cell) || hero.walk?.path.some(cell => !inHomeZone(hero.id, cell))
      || [hero.walk?.targetId, task?.targetId].some(target => target && !worksAt(hero.id, target));
    if (foreign || (hero.id === 'hero-2' && hero.carrying && !isPlated(hero.carrying))) throw Error(`foreign work of ${hero.id}: seed ${seed}, tick ${tick}`);
    if (task) {
      if (task.progress < 0 || task.progress >= workOf(task.operationId, state.items, task.operationId === 'chop' ? task.portions : undefined) || !Number.isInteger(task.progress)) throw Error(`progress: seed ${seed}, tick ${tick}`);
      if (task.mode === 'manual') manual++;
    }
    // A walk and task to the same station are the same owner.
    const held = new Set([hero.walk?.targetId, task?.targetId]);
    for (const station of held) {
      // Tables, the pass and the rack are held cell by cell.
      if (!station || Object.hasOwn(startLayout.guestCells.seats, station) || isShared(station)) continue;
      if (owners.has(station)) throw Error(`duplicate owner ${station}: seed ${seed}, tick ${tick}`);
      owners.add(station);
    }
  }
  if (['morning', 'service', 'closing'].includes(state.phase) && !standApart(state)) throw Error(`two in one cell: seed ${seed}, tick ${tick}`);
  if (manual > 1) throw Error(`multiple manual tasks: seed ${seed}, tick ${tick}`);
  const owing = state.guests.filter(({ phase }) => ['waiting-food', 'eating', 'to-desk', 'paying'].includes(phase)).map(({ id }) => id);
  if (owing.sort().join() !== state.orders.map(({ guestId }) => guestId).sort().join()) throw Error(`orders: seed ${seed}, tick ${tick}`);
  if (!waresWhole(state)) throw Error(`ware: seed ${seed}, tick ${tick}`);
  if (state.characters.some(({ carrying, load }) => load && (carrying || !load.length || load.length > 3))) throw Error(`hands: seed ${seed}, tick ${tick}`);
  for (const { level, xp, sp } of Object.values(state.growth)) {
    if (xp < 0 || xp >= levelCost(level) || sp < 0 || sp > level) throw Error(`growth: seed ${seed}, tick ${tick}`);
  }
  if (!Number.isInteger(state.reputation) || state.reputation < 0 || state.reputation > 10_000) throw Error(`reputation: seed ${seed}, tick ${tick}`);
  if (new Set(state.reviews.map(({ guestId }) => guestId)).size !== state.reviews.length) throw Error(`reviews: seed ${seed}, tick ${tick}`);
  if (state.pass.length > 3 || !state.pass.every(isPlated)) throw Error(`pass: seed ${seed}, tick ${tick}`);
}

/** What the father can do now to move the kitchen on. */
function fatherMove(state: GameState): Command | null {
  const father = state.characters[0]!, characterId = father.id;
  const { carrying } = father, pan = state.stations.stove;
  // Ware in his hands goes to the sink before anything else.
  if (father.load) return { type: 'ASSIGN_TASK', characterId, operationId: 'wash' };
  const walkTo = (targetId: string): Command => ({ type: 'WALK', characterId, targetId });
  const work = (operationId: string): Command => ({ type: 'ASSIGN_TASK', characterId, operationId });
  if (carrying && isPlated(carrying)) return state.pass.length < 3 ? walkTo('pass') : { type: 'DISCARD_FOOD', characterId };
  if (carrying && nextStep(carrying) === 'plate') return state.wares[wareOf(carrying.dishId)].clean ? work('assemble') : washMove(state);
  if (carrying && nextStep(carrying) === 'chop') return work('chop');
  if (carrying && nextStep(carrying) === 'assemble') return work('assemble');
  if (pan && heatOf(pan, state.tick).stage !== 'heating') return carrying && heatOf(pan, state.tick).stage !== 'burnt' ? { type: 'DISCARD_FOOD', characterId } : walkTo('stove');
  if (carrying) return pan ? null : walkTo('stove');
  if (state.aside) return walkTo('shelf');
  const wash = washMove(state);
  if (wash) return wash;
  const dish = uncoveredOrders(state)[0]?.dishId;
  if (!dish) return null;
  return pan ? null : { type: 'PICKUP', characterId, targetId: dish === 'tea' ? 'tea-corner' : 'fridge' };
}

/** What the daughter can do now to move the hall on. */
function daughterMove(state: GameState): Command | null {
  const daughter = state.characters[1]!, characterId = daughter.id;
  const walkTo = (targetId: string): Command => ({ type: 'WALK', characterId, targetId });
  const waiting = (dishId: string) => state.guests.find(guest => guest.phase === 'waiting-food' && state.orders.some(order => order.guestId === guest.id && order.dishId === dishId));
  // A cancelled walk leaves the ware in her hands.
  if (daughter.load) return walkTo('rack');
  if (daughter.carrying) {
    const guest = waiting(daughter.carrying.dishId);
    return guest ? walkTo(guest.tableId!) : { type: 'DISCARD_FOOD', characterId };
  }
  if (state.guests.some(guest => guest.phase === 'paying')) return walkTo('cash-desk');
  const ordering = state.guests.find(guest => guest.phase === 'ordering');
  if (ordering) return walkTo(ordering.tableId!);
  if (state.pass.length) return walkTo('pass');
  const tableId = Object.keys(state.tableWares).find(id => state.tableWares[id]);
  return tableId ? { type: 'ASSIGN_TASK', characterId, operationId: 'clear', targetId: tableId } : null;
}

/**
 * No dead end (TR §3.3 «T19 roles»): with patient guests and nobody new, the two of them empty the
 * room, the pass, the pan and the sink from wherever random play left them.
 */
function drain(state: GameState): boolean {
  const pause = createPauseController();
  state.arrivals = [];
  // Closing would end the day at the last guest, with the dishes still to wash.
  state.phase = 'service';
  const clean = () => !state.guests.length && !state.pass.length && !state.aside && !state.stations.stove && !state.characters.some(hero => hero.carrying || hero.load || hero.task)
    && !Object.values(state.tableWares).some(Boolean) && !WARE_KINDS.some(kind => toWash(state, kind)) && !hasWashedWare(state);
  for (let tick = 0; tick < 4000; tick++) {
    if (clean()) return true;
    // Neither patience nor the end of the shift may do the heroes' work for them.
    for (const guest of state.guests) if (guest.phase !== 'leaving') guest.patience = 1000;
    state.phaseStartTick = state.tick;
    for (const [index, move] of [fatherMove, daughterMove].entries()) {
      const hero = state.characters[index]!;
      if (hero.walk?.targetId || hero.task) continue;
      const command = move(state);
      if (!command) continue;
      const result = dispatch(state, pause, command);
      // Food that used up the stock leaves an order nobody can cook: it is refused from its ticket.
      if (!result.accepted && result.reason === 'no-stock') dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: uncoveredOrders(state)[0]!.id });
    }
    step(state, pause);
  }
  return false;
}

it('preserves random sessions across saves without breaking task and station invariants', () => {
  const counts = { saves: 0, walking: 0, working: 0, boosted: 0, heating: 0, paused: 0, carrying: 0, passed: 0, eating: 0, paying: 0, dirtyTable: 0, returning: 0, clearing: 0, rack: 0, loaded: 0, atSink: 0, closing: 0, evening: 0, night: 0, nextDay: 0, office: 0, couple: 0, gourmet: 0 };
  const happened = new Set<string>();
  const accepted = new Set<Command['type']>();
  const reached: GameState[] = [];
  for (let seed = 1; seed <= 200; seed++) {
    const next = random(seed);
    const uninterrupted = createGameState(seed);
    let reloaded = createGameState(seed);
    // Every other day is short of stock, so that it runs out.
    const supply = seed % 2 ? 6 : 1;
    // A third of the days are Day 2 with the salad on the menu, and a third are Day 5 with every
    // recipe. There a guest already waits for pasta, which nobody can afford to draw yet.
    if (seed % 3 !== 2) for (const state of [uninterrupted, reloaded]) {
      const later = seed % 3 === 0 ? ['salad'] : ['salad', 'pasta', 'soup', 'hot-sandwich'];
      state.day = seed % 3 === 0 ? 2 : 5;
      state.menu.push(...later);
      for (const id of new Set(later.flatMap(dishId => findDish(dishId)!.ingredients))) {
        if (!state.batches.some(batch => batch.ingredientId === id)) state.batches.push({ id, ingredientId: id, count: 0, unitCostMinor: ingredients.find(item => item.id === id)!.unitCostMinor, expiresDay: expiryOf(id, 0) });
      }
      if (seed % 3 === 1) {
        awaitEggs(state);
        Object.assign(state.guests[0]!, { id: 'g5-99' });
        Object.assign(state.orders[0]!, { id: 'g5-99', guestId: 'g5-99', dishId: 'pasta', priceMinor: 10_000 });
      }
    }
    for (const batch of [...uninterrupted.batches, ...reloaded.batches]) batch.count = supply;
    // Half of the days are cut short, so that closing, the night and the next morning come. They
    // start late enough for the service to be moved back without going below tick 0.
    const short = seed % 4 < 2;
    if (short) for (const state of [uninterrupted, reloaded]) state.tick = state.phaseStartTick = 10_000;
    // Some begin with a table to clear: random play rarely serves a guest who leaves a dish.
    if (seed % 5 === 0) for (const state of [uninterrupted, reloaded]) { state.tableWares['table-2'] = 'plate'; state.wares.plate.clean -= 1; }
    const begun: Record<string, number> = {};
    // Empty batches are dropped overnight, so what was ever stocked is taken down now.
    const stocked = new Set<string>(uninterrupted.batches.map(batch => batch.ingredientId));
    const pauseA = createPauseController();
    const pauseB = createPauseController();
    const pending = new Set<HeroId>();
    /** Units that passed their date overnight. */
    const expired: Record<string, number> = {};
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
    for (let tick = 0; tick < 4000; tick++) {
      if (next(10) === 0) {
        const input = forgetful(command(next, uninterrupted), uninterrupted);
        // The morning after takes exactly what is past its date.
        const past = input.type === 'START_NEXT_DAY' ? uninterrupted.batches.filter(({ expiresDay }) => expiresDay !== null && expiresDay <= uninterrupted.day) : [];
        const a = dispatch(uninterrupted, pauseA, input);
        if (a.accepted) for (const { ingredientId, count } of past) expired[ingredientId] = (expired[ingredientId] ?? 0) + count;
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
      stockInvariants(uninterrupted, stocked, supply, begun, expired, seed, tick);
      stockInvariants(reloaded, stocked, supply, begun, expired, seed, tick);
      invariants(uninterrupted, seed, tick);
      invariants(reloaded, seed, tick);
      // A guest on the way to the hatch is too short a moment to leave to chance.
      const unseen = (!counts.returning && reloaded.guests.some(({ phase, ware }) => phase === 'to-desk' && ware)) || (!counts.paying && reloaded.guests.some(({ phase }) => phase === 'paying'));
      if (next(100) === 0 || unseen) {
        const saved = createSnapshot(reloaded, 1, '2026-01-01T00:00:00.000Z');
        const result = readSnapshot(JSON.parse(JSON.stringify(saved)));
        if (!result.ok) throw Error(`invalid save: seed ${seed}, tick ${tick}: ${JSON.stringify(saved.state)}`);
        reloaded = result.snapshot.state;
        counts.saves++;
        const busy = reloaded.phase === 'service' || reloaded.phase === 'closing';
        if (busy && counts.saves % 7 === 0) reached.push(structuredClone(reloaded));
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
        if (reloaded.rack.plate + reloaded.rack.cup) counts.rack++;
        if (reloaded.characters.some(({ load }) => load)) counts.loaded++;
        if (reloaded.wares.plate.dirty + reloaded.wares.cup.dirty) counts.atSink++;
        if (pauseB.latched) counts.paused++;
        if (reloaded.phase === 'closing' || reloaded.phase === 'evening' || reloaded.phase === 'night') counts[reloaded.phase]++;
        if (reloaded.day > 1) counts.nextDay++;
        for (const type of ['office', 'couple', 'gourmet'] as const) if (reloaded.guests.some(guest => guest.type === type)) counts[type]++;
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
    'ACTION_SKIPPED', 'BOOKS_CLOSED', 'CHARACTER_SELECTED', 'CLOSING_STARTED', 'DAY_STARTED', 'DISH_ASSEMBLED', 'DISH_CHOPPED', 'DISH_DISCARDED', 'DISH_LOADED', 'DISH_PLATED', 'DISH_TAKEN', 'DISH_UNAVAILABLE', 'EVENING_STARTED', 'FOOD_DISCARDED', 'FOOD_PASSED', 'FOOD_PICKED',
    'FOOD_SERVED', 'FOOD_SET_ASIDE', 'FOOD_TAKEN_BACK', 'GUEST_ARRIVED', 'GUEST_GREETED', 'GUEST_LEFT', 'GUEST_SEATED', 'INGREDIENTS_TAKEN', 'LEVEL_UP', 'NIGHT_STARTED', 'ORDER_DROPPED', 'ORDER_PAID', 'ORDER_TAKEN', 'PAUSED', 'PAYMENT_AWAITED', 'RESUMED', 'STEP_DROPPED', 'STORY_REWARD',
    'TASK_ASSIGNED', 'TASK_BOOSTED', 'TASK_CANCELLED', 'TASK_COMPLETED', 'TASK_MODE_CHANGED', 'VIEW_CHANGED', 'WALK_CANCELLED', 'WALK_ORDERED', 'WARE_PUT', 'WARE_TAKEN', 'no-stock', 'stockout',
  ]);
  expect([...accepted].sort()).toEqual(['ASSIGN_TASK', 'CANCEL_TASK', 'CANCEL_WALK', 'DISCARD_FOOD', 'GESTURE_PROGRESS', 'GO_TO_NIGHT', 'PAUSE', 'PICKUP', 'REFUSE_ORDER', 'RESUME', 'SELECT_CHARACTER', 'SET_PASSIVE', 'START_NEXT_DAY', 'TOGGLE_OVERVIEW', 'WALK']);
  expect(reached.length).toBeGreaterThan(100);
  for (const state of reached) {
    const before = JSON.stringify(state);
    if (!drain(state)) throw Error(`stuck from ${before}`);
  }
}, 60_000);

// The finished kitchen: everything bought and learned, four hired hands, 20 guests in one shift.

const STAND_TICKS = 30;
const KITCHEN_SEEDS = 12;

function send(state: GameState, pause: ReturnType<typeof createPauseController>, input: Command) {
  const result = dispatch(state, pause, input);
  if (!result.accepted) throw Error(`${input.type}: ${result.reason}`);
}

/** The morning of a late day, with a full team hired the night before. */
function fullKitchen(seed: number): GameState {
  const state = createGameState(seed);
  const pause = createPauseController();
  state.day = 11;
  state.phase = 'night';
  // Everything but the second and third keystone, which exclude each other.
  for (const { id } of skills) if (!competingKeystone(id, state.skills)) state.skills.push(id);
  state.items = ['containers', 'second-burner', 'breakfast-book', 'italian-book', 'chalkboard', ...(seed % 2 ? ['dishwasher'] : []), ...(seed % 3 ? [] : ['e-queue', 'pro-knife'])];
  state.menu = dishes.map(({ id }) => id);
  // What the hidden skills ask of the past.
  state.wroteOff = true;
  state.mastery = Object.fromEntries(dishes.map(({ id }) => [id, 100]));
  state.breaks = 3;
  for (const { id } of staff) send(state, pause, { type: 'HIRE_WORKER', workerId: id });
  state.training.taught = ['salad', 'pasta', 'soup', 'hot-sandwich'];
  send(state, pause, { type: 'SET_ASSISTANT_PREP', dishId: (['salad', 'pasta', 'soup'] as const)[seed % 3]!, count: 1 + seed % 6 });
  send(state, pause, { type: 'START_NEXT_DAY' });
  state.batches = ingredients.map(({ id, unitCostMinor }) => ({ id, ingredientId: id, count: 60, unitCostMinor, expiresDay: expiryOf(id, state.day) }));
  return state;
}

/** Twenty guests on the opening, some close together and some apart. */
function invite(state: GameState, next: (limit: number) => number) {
  let tick = state.tick;
  state.arrivals = Array.from({ length: 20 }, (_, i) => {
    tick += 1 + next(500);
    const type = guestTypes[next(guestTypes.length)]!;
    return { id: `g${state.day}-${i + 1}`, tick, type: type.id, budgetMinor: type.budgetMax, returnsDishes: next(100) < type.returnChance, patience: fullPatience(type.id, state.day) };
  });
}

/** What a busy or careless player may tap beside the sensible move. */
function stray(next: (limit: number) => number, state: GameState): Command {
  const characterId = heroes[next(2)]!;
  const hero = state.characters.find(({ id }) => id === characterId)!;
  const lev = state.characters[0]!;
  const any = <T,>(list: readonly T[]) => list[next(list.length)]!;
  if (next(3) === 0) {
    const slot = (['stove', 'stove2'] as const).find(slot => offersShelf(state, lev, slot));
    if (slot) return { type: 'SHELVE_AND_TAKE', characterId: lev.id, targetId: slot };
  }
  const queueable = followUps(state, hero);
  if (queueable.length && next(2)) return { type: 'QUEUE_TASK', characterId, ...any(queueable) };
  switch (next(16)) {
    case 0: case 1: case 2: return { type: 'PREP', characterId: 'hero-1', dishId: any(['salad', 'pasta', 'soup', 'hot-sandwich', 'caprese', 'bruschetta']), portions: 1 + next(6) };
    case 3: return { type: 'WALK', characterId, targetId: any(targets) };
    case 4: return { type: 'WALK', characterId, targetId: any(['shelf', 'stove', 'stove2', 'rack', 'pass']) };
    case 5: return { type: 'PICKUP', characterId: 'hero-1', targetId: any(['fridge', 'tea-corner']) };
    case 6: return { type: 'ASSIGN_TASK', characterId, operationId: any(['chop', 'assemble', 'wash', 'clear', 'board']), targetId: undefined };
    case 7: return { type: 'CANCEL_TASK', characterId };
    case 8: return { type: 'CANCEL_WALK', characterId };
    case 9: return { type: 'DISCARD_FOOD', characterId };
    case 10: return { type: 'REFUSE_ORDER', orderId: state.orders.length ? any(state.orders).id : 'none' };
    case 11: return { type: 'PRIORITIZE_ORDER', orderId: state.orders.length ? any(state.orders).id : 'none' };
    case 12: return { type: 'TAKE_BREAK' };
    case 13: return { type: 'START_DISHWASHER' };
    case 14: return { type: 'CANCEL_QUEUED', characterId };
    default: return { type: 'QUEUE_TASK', characterId, operationId: any(['chop', 'assemble', 'wash', 'clear', 'board']), targetId: any(targets) };
  }
}

/** Whether the hints, with the more urgent of them put aside, name a move for this hero. */
function hinted(state: GameState, heroId: HeroId): boolean {
  const learned: LessonId[] = [];
  for (;;) {
    const hint = hintOf({ ...state, story: { ...state.story, learned, hints: true } });
    if (!hint) return false;
    if (hint.characterId === heroId) return true;
    learned.push(hint.lessonId);
  }
}

/** What the player can read of why this person stands, or null. */
function reasonFor(state: GameState, id: string): string | null {
  if (state.staff.some(other => other.id === id)) {
    // Their words are on a ticket or in the line that stays up.
    const waits = `${staff.find(other => other.id === id)!.name} чекає`;
    return [...orderTickets(state).map(ticket => ticket.next), waitingLine(state)].find(words => words?.startsWith(waits)) ?? null;
  }
  const hero = state.characters.find(other => other.id === id)!;
  // Lev's portrait says where his load goes next, or why it cannot; on his break it counts it down.
  if (hero.id === 'hero-1' && (breakLeftTicks(state) || levCall(state))) return levCall(state) ?? 'break';
  if (hero.id === 'hero-2' && miraCall(state)) return miraCall(state);
  if (hinted(state, hero.id)) return 'hint';
  return hero.carrying && ticketFor(state, hero.carrying) !== null ? 'ticket' : null;
}

/** Since when each person has not moved on with what they hold or have lined up. */
function watch() {
  const since = new Map<string, { as: string; tick: number }>();
  return (state: GameState, report: (id: string, what: string) => void) => {
    if (state.phase !== 'service' && state.phase !== 'closing') return since.clear();
    for (const person of [...state.characters, ...state.staff]) {
      const { id, carrying, load, task, walk, cell } = person;
      const queued = 'queued' in person ? person.queued : undefined;
      if (!carrying && !load && !queued) { since.delete(id); continue; }
      const as = JSON.stringify([cell, walk?.stepTicks, task?.operationId, task?.progress, carrying?.dishId, carrying?.stepsDone, load, queued]);
      const last = since.get(id);
      if (last?.as !== as) since.set(id, { as, tick: state.tick });
      else if (state.tick - last.tick > STAND_TICKS && !reasonFor(state, id)) {
        report(id, `${carrying ? `${carrying.dishId}, step ${carrying.stepsDone}` : load ? 'ware' : 'a queued job'}${task ? ` at ${task.operationId} (${task.stage})` : ''}${walk ? ` walking to ${walk.targetId}` : ''}`);
      }
    }
  };
}

it('keeps a full kitchen moving, or says why not, through random taps and reloads', () => {
  const accepted = new Set<Command['type']>();
  const silent = new Map<string, string>();
  let reloads = 0, served = 0, bothBurners = 0, linedUp = 0, preppedOnShelf = 0;
  for (let seed = 1; seed <= KITCHEN_SEEDS; seed++) {
    const next = random(seed);
    const uninterrupted = fullKitchen(seed);
    let reloaded = fullKitchen(seed);
    const pauseA = createPauseController(), pauseB = createPauseController();
    const look = watch();
    let last: HeroId | undefined;
    const issue = (input: Command, tick: number) => {
      const a = dispatch(uninterrupted, pauseA, input);
      const b = dispatch(reloaded, pauseB, input);
      if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`command mismatch: seed ${seed}, tick ${tick}, ${input.type}`);
      if (a.accepted && a.changed) accepted.add(input.type);
      served += a.events.filter(({ type }) => type === 'FOOD_SERVED').length;
      return a.accepted;
    };
    issue({ type: 'OPEN_BISTRO' }, 0);
    const shift = random(seed + 1000);
    for (const state of [uninterrupted, reloaded]) invite(state, random(seed + 2000));
    for (let tick = 0; uninterrupted.phase !== 'evening'; tick++) {
      if (tick > 30_000) throw Error(`the day does not end: seed ${seed}`);
      // After the last guest has come in the player only finishes the day.
      const careless = tick < 6000;
      if (careless && shift(25) === 0) issue(stray(next, uninterrupted), tick);
      // The sensible move, a second or two after it could be seen.
      if (tick % 15 === 0) {
        const move = nextMove(uninterrupted, last);
        if (move) {
          if ('characterId' in move) {
            last = move.characterId as HeroId;
            if (move.characterId !== uninterrupted.activeCharacterId) issue({ type: 'SELECT_CHARACTER', characterId: move.characterId }, tick);
          }
          issue(move, tick);
        }
      }
      const eventsA: StepEvent[] = [], eventsB: StepEvent[] = [];
      step(uninterrupted, pauseA, eventsA);
      step(reloaded, pauseB, eventsB);
      if (JSON.stringify(eventsA) !== JSON.stringify(eventsB)) throw Error(`step mismatch: seed ${seed}, tick ${tick}`);
      served += eventsA.filter(({ type }) => type === 'FOOD_SERVED').length;
      invariants(uninterrupted, seed, tick);
      if (uninterrupted.stations.stove && uninterrupted.stations.stove2) bothBurners++;
      if (uninterrupted.characters.some(({ queued }) => queued)) linedUp++;
      if (uninterrupted.preps.length) preppedOnShelf++;
      const count = wareCount(uninterrupted);
      if (count.plate + count.cup !== 8 || !waresWhole(reloaded)) throw Error(`pieces: seed ${seed}, tick ${tick}`);
      look(uninterrupted, (id, what) => {
        const key = `${id}: ${what}`;
        if (!silent.has(key)) silent.set(key, `seed ${seed}, tick ${uninterrupted.tick}`);
      });
      if (next(200) === 0) {
        const saved = createSnapshot(reloaded, 1, '2026-01-01T00:00:00.000Z');
        const result = readSnapshot(JSON.parse(JSON.stringify(saved)));
        if (!result.ok) throw Error(`invalid save (${result.reason}): seed ${seed}, tick ${tick}: ${JSON.stringify(saved.state)}`);
        expect(result.snapshot.state).toEqual(reloaded);
        reloaded = result.snapshot.state;
        reloads++;
      }
    }
    expect(reloaded, `final state for seed ${seed}`).toEqual(uninterrupted);
    expect(stranded(uninterrupted), `left behind, seed ${seed}`).toEqual([]);
  }
  expect(Object.fromEntries(silent)).toEqual({});
  expect([...accepted]).toEqual(expect.arrayContaining(['PREP', 'QUEUE_TASK', 'SHELVE_AND_TAKE']));
  expect(reloads).toBeGreaterThan(100);
  // The kitchen was worked: guests served, both burners, lined up jobs and filled containers.
  expect(served).toBeGreaterThan(KITCHEN_SEEDS * 5);
  for (const ticks of [bothBurners, linedUp, preppedOnShelf]) expect(ticks).toBeGreaterThan(100);
}, 120_000);
