// The hired cook and Lev's second job (TR §3.3 «T26 staff», F09, F10).
import { describe, expect, it } from 'vitest';
import { allDishes, findDish } from '../../src/content/dishes';
import { ingredients } from '../../src/content/ingredients';
import { COOK_WAIT_TICKS, findWorker, LESSON_MINOR } from '../../src/content/staff';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { burnerOf, heatOf } from '../../src/core/heat';
import { eveningReport } from '../../src/core/day';
import { fullPatience } from '../../src/core/guests';
import { closeBooks, daySums } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { serviceTicks, shiftAllowed } from '../../src/core/shift';
import { createGameState, type GameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';
import { followUps, startQueued } from '../../src/core/tasks';
import { waresWhole, wareOf } from '../../src/core/wares';
import { orderTickets } from '../../src/core/orders';
import { cookWaits } from '../../src/core/staff';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, costOf, pan, raw, takeWares } from './waiting';

const ID = 'cook-1';
const { wageMinor } = findWorker(ID)!;
const pause = createPauseController();
const send = (state: GameState, command: Command) => dispatch(state, pause, command);
const SKILLS = ['F01', 'F07', 'F09', 'F10'];

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick} in ${state.phase}: ${JSON.stringify(state.staff)}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

/** A game with the cook hired, standing at the start of `phase`. */
function hired(phase: GameState['phase'] = 'service', seed = 1): GameState {
  const state = createGameState(seed);
  state.skills = [...SKILLS];
  state.wroteOff = true;
  state.phase = 'night';
  expect(send(state, { type: 'HIRE_WORKER', workerId: ID }).accepted).toBe(true);
  state.phase = phase;
  return state;
}

/** As many guests at the tables waiting for this dish. */
function awaiting(state: GameState, dishId: string, count = 1): GameState {
  awaitEggs(state, count);
  for (const order of state.orders) {
    order.dishId = dishId;
    order.priceMinor = findDish(dishId)!.priceMinor;
  }
  if (!state.menu.includes(dishId)) state.menu.push(dishId);
  return state;
}

/** What the player has bought: more of an ingredient, as a batch of its own. */
function stock(state: GameState, ...ids: ('tomato' | 'cucumber' | 'oil')[]): void {
  const shelf = { tomato: 4, cucumber: 4, oil: null };
  for (const id of ids) state.batches.push({ id: `test-${id}`, ingredientId: id, count: 4, unitCostMinor: 100, expiresDay: shelf[id] });
}

/** Steps the game, with nobody coming in, until `done`. */
function until(state: GameState, done: () => boolean, events: StepEvent[] = []): StepEvent[] {
  for (let i = 0; i < 2000 && !done(); i += 1) expect(step(state, pause, events)).toBe(true);
  expect(done()).toBe(true);
  return events;
}

const cook = (state: GameState) => state.staff[0]!;
const units = (state: GameState, ingredientId: string) => state.batches.reduce((sum, batch) => batch.ingredientId === ingredientId ? sum + batch.count : sum, 0);

/** The money in the stock, in the food there is and in what was booked as used or thrown away. */
function value(state: GameState): number {
  const stocked = state.batches.reduce((sum, { count, unitCostMinor }) => sum + count * unitCostMinor, 0);
  const prepared = state.preps.flatMap(({ costsMinor }) => costsMinor).reduce((sum, cost) => sum + cost, 0);
  const food = [...state.pass, ...[...state.characters, ...state.staff].map(({ carrying }) => carrying), state.stations.stove?.food, state.stations.stove2?.food];
  const { cogsMinor, wasteMinor } = daySums(state.ledger);
  return stocked + prepared + cogsMinor + wasteMinor + food.reduce((sum, item) => sum + (item?.costMinor ?? 0), 0);
}

describe('the cook', () => {
  it('is hired with F10 and walks only the kitchen', () => {
    const state = createGameState(1);
    state.phase = 'night';
    expect(send(state, { type: 'HIRE_WORKER', workerId: ID })).toMatchObject({ accepted: false, reason: 'skill-locked' });
    const busy = awaiting(hired(), 'tea');
    until(busy, () => {
      expect(cook(busy).cell.x).toBeLessThan(6);
      return busy.pass.length === 1;
    });
  });

  it('brings an order from the first step to the pass, once, and adds nothing to Lev’s mastery', () => {
    let state = awaiting(hired(), 'toast');
    state.mastery.toast = 20;
    const bread = units(state, 'bread');
    const events = until(state, () => state.pass.length === 1);
    expect(events).toContainEqual({ type: 'WORKER_DONE', workerId: ID, operationId: 'cook', count: 1, dishId: 'toast' });
    expect(state.pass[0]).toMatchObject({ dishId: 'toast', byStaff: true, boosted: 0, doneness: 100 });
    for (let i = 0; i < 300; i += 1) step(state, pause);
    expect(units(state, 'bread')).toBe(bread - 1);
    expect(state.pass).toHaveLength(1);
    expect(orderTickets(state)).toMatchObject([{ state: 'pass', next: 'Подати гостю' }]);
    state = reload(state);
    // Mira serves it: no mastery, and half the XP to Lev as the mentor.
    send(state, { type: 'WALK', characterId: 'hero-2', targetId: 'pass' });
    until(state, () => state.characters[1]!.carrying !== null);
    send(state, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' });
    const served = until(state, () => state.tally.served.toast === 1);
    const quality = served.find(event => event.type === 'FOOD_SERVED')!;
    // No mastery bonus, though Lev has mastered it.
    expect(quality).toMatchObject({ byStaff: true, quality: expect.any(Number) });
    expect((quality as { quality: number }).quality).toBeLessThan(90);
    expect(state.mastery.toast).toBe(20);
    expect(state.tally.servedByStaff).toEqual({ toast: 1 });
    expect(state.growth['hero-1'].today).toBe((quality as { quality: number }).quality >= 80 ? 4 : 2);
    reload(state);
  });

  it('says on the ticket that he has it, and takes the pan that Lev cannot', () => {
    const state = awaiting(hired(), 'fried-eggs');
    until(state, () => cook(state).task?.operationId === 'heat' && state.stations.stove !== null);
    expect(orderTickets(state)).toMatchObject([{ state: 'cooking', next: 'Готує Остап' }]);
    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' })).toMatchObject({ accepted: false, reason: 'target-reserved' });
    // No hint sends Lev to it, when it is ready either.
    state.story.learned = [];
    for (let i = 0; i < 119; i += 1) {
      step(state, pause);
      expect(hintOf(state)?.targetId).not.toBe('stove');
    }
    reload(state);
  });

  it('leaves what he does not know, and what another hand has begun', () => {
    const state = awaiting(hired(), 'salad');
    stock(state, 'tomato', 'cucumber', 'oil');
    for (let i = 0; i < 100; i += 1) step(state, pause);
    expect(cook(state)).toMatchObject({ task: null, carrying: null });

    const both = awaiting(hired(), 'toast');
    send(both, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    until(both, () => !both.characters[0]!.task);
    send(both, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' });
    until(both, () => both.characters[0]!.task?.stage === 'working');
    const before = units(both, 'bread');
    for (let i = 0; i < 300; i += 1) step(both, pause);
    expect(cook(both)).toMatchObject({ task: null, carrying: null });
    expect(units(both, 'bread')).toBe(before);
    expect(both.characters[0]!.carrying).toMatchObject({ dishId: 'toast' });
  });

  it('drops the job he is walking to when Lev gets there first', () => {
    const state = awaiting(hired(), 'tea');
    state.items = ['second-burner'];
    send(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'tea-corner' });
    const water = units(state, 'water');
    for (let i = 0; i < 300; i += 1) step(state, pause);
    expect(units(state, 'water')).toBe(water - 1);
    reload(state);
  });

  it('works on when the guest has gone, so no food is lost', () => {
    const state = awaiting(hired(), 'tea');
    until(state, () => state.stations.stove !== null);
    const orderId = state.orders[0]!.id;
    send(state, { type: 'REFUSE_ORDER', orderId });
    until(state, () => state.pass.length === 1);
    reload(state);
  });

  it('waits with his dish while the pass is full, and the books write it off once', () => {
    const second = hired();
    second.day = 2;
    const state = awaiting(second, 'tea');
    const tea = { dishId: 'toast', stepsDone: 4, boosted: 0, worked: 420, doneness: 100, platedTick: 0, costMinor: costOf('toast') };
    state.pass = [1, 2, 3].map(() => ({ ...tea }));
    takeWares(state);
    until(state, () => cook(state).carrying?.stepsDone === 3);
    for (let i = 0; i < 100; i += 1) step(state, pause);
    expect(cook(state).task).toBeNull();
    reload(state);
    const before = value(state);
    closeBooks(state);
    expect(cook(state).carrying).toBeNull();
    expect(value(state)).toBe(before);
    expect(closeBooks(state)).toEqual([]);
  });

  it('cannot be saved with a dish he does not know or a pan that is nobody’s', () => {
    const state = awaiting(hired(), 'tea');
    until(state, () => cook(state).task?.operationId === 'heat' && state.stations.stove !== null);
    // oxlint-disable-next-line @typescript-eslint/no-explicit-any
    const damaged: ((data: any) => void)[] = [
      data => { data.stations.stove.food.dishId = 'soup'; },
      data => { delete data.stations.stove.food.byStaff; },
      data => { data.staff[0].task = null; },
      data => { data.staff[0].works = false; },
      data => { data.staff[0].task.dishId = 'tea'; },
      data => { data.staff[0].cell = { x: 8, y: 3 }; data.staff[0].task = null; },
      data => { data.training.taught = ['tea']; },
      data => { data.training.learning = 'toast'; },
      data => { data.training.learning = 'nothing'; },
      data => { data.skills = ['F01', 'F07', 'F09']; },
    ];
    for (const damage of damaged) {
      const snapshot = JSON.parse(JSON.stringify(createSnapshot(state, 1)));
      damage(snapshot.state);
      expect(readSnapshot(snapshot), String(damage)).toMatchObject({ ok: false });
    }
    reload(state);
  });

  it('opens the longest shift while he is on it, and no longer', () => {
    const state = hired('night');
    expect(shiftAllowed(state, 10)).toBe(true);
    expect(send(state, { type: 'SET_SHIFT_HOURS', hours: 10 }).accepted).toBe(true);
    state.day = 2;
    expect(serviceTicks(state)).toBe(10 * 1200);
    expect(send(state, { type: 'SET_SHIFT', workerId: ID, works: false }).accepted).toBe(true);
    expect(serviceTicks(state)).toBe(6 * 1200);
    reload(state);
  });

  it('keeps a day closed early when a short till takes him off the long shift', () => {
    let state = hired('service');
    state.skills.push('D03', 'D04', 'D05');
    state.shiftHours = 10;
    state.day = 2;
    state.tick = 9000;
    send(state, { type: 'CLOSE_EARLY' });
    state.cashMinor = 0;
    state.ledger.openingMinor = 0;
    until(state, () => state.phase === 'evening');
    expect(cook(state).works).toBe(false);
    expect(eveningReport(state).shifts).toEqual([{ workerId: ID, short: true }]);
    state = reload(state);
  });
});

describe('teaching him', () => {
  it('takes a mastered dish, one at a time, and finishes once after a day on the shift', () => {
    const state = hired('night');
    const teach = (dishId: string) => send(state, { type: 'TEACH_DISH', dishId });
    state.phase = 'service';
    expect(teach('salad')).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    state.phase = 'night';
    expect(teach('gruel')).toMatchObject({ accepted: false, reason: 'unknown-dish' });
    expect(teach('tea')).toMatchObject({ accepted: false, reason: 'already-known' });
    state.mastery.salad = 14;
    expect(teach('salad')).toMatchObject({ accepted: false, reason: 'not-mastered' });
    state.mastery.salad = 15;
    state.mastery.pasta = 15;
    const cash = state.cashMinor;
    expect(teach('salad').accepted).toBe(true);
    expect(state.cashMinor).toBe(cash - LESSON_MINOR);
    expect(teach('pasta')).toMatchObject({ accepted: false, reason: 'already-learning' });
    expect(state.training).toEqual({ taught: [], learning: 'salad' });

    // A day off the shift teaches nothing.
    send(state, { type: 'SET_SHIFT', workerId: ID, works: false });
    closeBooks(state);
    expect(state.training.learning).toBe('salad');
    send(state, { type: 'SET_SHIFT', workerId: ID, works: true });
    send(state, { type: 'START_NEXT_DAY' });
    reload(state);
    state.phase = 'service';
    closeBooks(state);
    expect(state.training).toEqual({ taught: ['salad'], learning: null });
    closeBooks(state);
    expect(state.training).toEqual({ taught: ['salad'], learning: null });
    state.phase = 'night';
    expect(teach('salad')).toMatchObject({ accepted: false, reason: 'already-known' });
    reload(state);

    send(state, { type: 'DISMISS_WORKER', workerId: ID });
    expect(teach('pasta')).toMatchObject({ accepted: false, reason: 'not-hired' });
    expect(state.training.taught).toEqual(['salad']);
  });

  it('lets him cut and plate a salad once he knows it, from a prepared portion too', () => {
    const second = hired();
    second.day = 2;
    const state = awaiting(second, 'salad', 2);
    state.training.taught = ['salad'];
    state.items = ['containers'];
    state.preps = [{ id: 'prep-0', dishId: 'salad', costsMinor: [1000], boosted: 0, worked: 240, lastDay: 2 }];
    stock(state, 'tomato', 'cucumber', 'oil');
    const before = value(state);
    until(state, () => {
      expect(value(state)).toBe(before);
      reload(state);
      return state.pass.length === 2;
    });
    expect(state.preps).toEqual([]);
    expect(units(state, 'tomato')).toBe(3);
  });
});

describe('beside Lev', () => {
  const lev = (state: GameState) => state.characters[0]!;
  const done = (events: StepEvent[]) => events.filter(event => event.type === 'WORKER_DONE');
  /** Two guests, the first waiting for `first` and the second for `second`; Lev stands far from the products. */
  function pair(first: string, second: string, items: string[] = []): GameState {
    const state = awaiting(hired(), first, 2);
    state.items = items;
    Object.assign(state.orders[1]!, { dishId: second, priceMinor: findDish(second)!.priceMinor });
    state.menu = [...new Set(['tea', 'toast', 'fried-eggs', first, second])];
    lev(state).cell = { x: 4, y: 5 };
    return state;
  }
  /** Lev's eggs on these burners, still heating. */
  function levCooks(state: GameState, ...slots: ('stove' | 'stove2')[]) {
    for (const slot of slots) state.stations[slot] = pan(state.tick);
    return takeWares(state);
  }

  const chains = allDishes.flatMap(({ id, steps }) => [{ id, prepared: false }, ...steps[1] === 'chop' ? [{ id, prepared: true }] : []]);
  it.each(chains)('makes $id on his own burner and leaves Lev’s pan alone (prepared: $prepared)', ({ id, prepared }) => {
    let state = awaiting(hired(), id);
    const dish = findDish(id)!;
    Object.assign(state, { day: 9, items: ['containers', 'second-burner'] });
    if (!['tea', 'toast', 'fried-eggs'].includes(id)) state.training.taught = [id];
    state.batches = dish.ingredients.map(ingredientId => ({ id: `test-${ingredientId}`, ingredientId, count: 2, unitCostMinor: ingredients.find(item => item.id === ingredientId)!.unitCostMinor, expiresDay: null }));
    if (prepared) state.preps = [{ id: 'prep-0', dishId: id, costsMinor: [costOf(id)], boosted: 0, worked: 60, lastDay: 9 }];
    levCooks(state, 'stove');
    const mine = structuredClone(state.stations.stove);
    const total = value(state), before = state.batches.length;
    const events: StepEvent[] = [];
    const burners = new Set<string>();
    until(state, () => {
      expect(state.stations.stove).toEqual(mine);
      expect(value(state)).toBe(total);
      expect(waresWhole(state)).toBe(true);
      const { task } = cook(state);
      if (task?.operationId === 'heat') burners.add(task.targetId);
      return state.pass.length === 1;
    }, events);
    until(state, () => state.tick > 1500, events);
    expect([...burners]).toEqual(dish.steps.includes('heat') ? ['stove2'] : []);
    expect(done(events)).toEqual([{ type: 'WORKER_DONE', workerId: ID, operationId: 'cook', count: 1, dishId: id }]);
    expect(state.pass).toMatchObject([{ dishId: id, stepsDone: dish.steps.length, byStaff: true, ...(prepared && { fromPrep: true }) }]);
    expect(state.batches.every(({ count }) => count === (prepared ? 2 : 1)) && state.batches.length === before).toBe(true);
    expect(state.preps).toEqual([]);
    expect(cook(state)).toMatchObject({ carrying: null, task: null });
  });

  it.each(['stock', 'plate'])('keeps the last %s for the order Lev is walking to collect', what => {
    const race = () => {
      const state = pair('fried-eggs', 'toast');
      state.tick = COOK_WAIT_TICKS;
      if (what === 'stock') state.batches.find(({ ingredientId }) => ingredientId === 'butter')!.count = 1;
      else state.wares.plate = { clean: 1, dirty: 5 };
      // The cook is beside the dry shelf, where toast begins: he would be first.
      cook(state).cell = { x: 2, y: 2 };
      return state;
    };
    const state = race();
    send(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    until(state, () => {
      expect(cook(state).carrying).toBeNull();
      return lev(state).carrying !== null;
    });
    expect(lev(state).carrying!.dishId).toBe('fried-eggs');
    for (let i = 0; i < 100; i += 1) step(state, pause);
    expect(cook(state)).toMatchObject({ task: null, carrying: null });
    reload(state);

    // The cook set off first and Lev after him: it is still Lev's.
    const late = race();
    late.orders.reverse();
    step(late, pause);
    expect(cook(late).task).toMatchObject({ operationId: 'take', targetId: 'dry-shelf', stage: 'walking' });
    late.orders.reverse();
    expect(send(late, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' }).accepted).toBe(true);
    until(late, () => lev(late).carrying !== null);
    expect(lev(late).carrying!.dishId).toBe('fried-eggs');
    expect(cook(late).carrying).toBeNull();
  });

  it('leaves Lev the plate of the portion he is walking to the shelf for', () => {
    const state = pair('salad', 'toast', ['containers']);
    Object.assign(state, { day: 2, tick: COOK_WAIT_TICKS });
    state.preps = [{ id: 'prep-0', dishId: 'salad', costsMinor: [1000], boosted: 0, worked: 60, lastDay: 2 }];
    state.wares.plate = { clean: 1, dirty: 5 };
    cook(state).cell = { x: 2, y: 2 };
    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'shelf' }).accepted).toBe(true);
    until(state, () => lev(state).carrying !== null);
    expect(lev(state).carrying).toMatchObject({ dishId: 'salad', fromPrep: true });
    expect(cook(state).carrying).toBeNull();
  });

  it.each(['lev', 'cook'])('gives the last cup to one of them: %s first', first => {
    const state = pair('tea', 'tea', ['second-burner']);
    state.wares.cup = { clean: 1, dirty: 1 };
    state.tick = first === 'cook' ? COOK_WAIT_TICKS : 0;
    if (first === 'cook') step(state, pause);
    const pickup = () => send(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'tea-corner' });
    expect(pickup()).toMatchObject(first === 'cook' ? { accepted: false, reason: 'target-reserved' } : { accepted: true });
    until(state, () => !!lev(state).carrying || !!cook(state).carrying);
    if (first === 'cook') {
      expect(pickup()).toMatchObject({ accepted: false });
      until(state, () => state.pass.length === 1);
      expect(pickup()).toMatchObject({ accepted: false, reason: 'no-cup' });
      expect(state.pass).toMatchObject([{ dishId: 'tea', byStaff: true }]);
    } else {
      state.tick += COOK_WAIT_TICKS;
      for (let i = 0; i < 200; i += 1) step(state, pause);
      expect(lev(state).carrying).toMatchObject({ dishId: 'tea' });
      expect(cook(state)).toMatchObject({ task: null, carrying: null });
    }
    expect(waresWhole(state)).toBe(true);
    reload(state);
  });

  /** Both hold raw eggs and one burner is left, Lev's own being taken. */
  function rawBoth(): GameState {
    const state = awaiting(hired(), 'fried-eggs', 3);
    state.items = ['second-burner'];
    levCooks(state, 'stove');
    lev(state).carrying = raw();
    cook(state).carrying = { ...raw(), byStaff: true };
    return state;
  }

  it('gives the last burner to whoever sets off first', () => {
    const ostap = rawBoth();
    step(ostap, pause);
    expect(cook(ostap).task).toMatchObject({ operationId: 'heat', targetId: 'stove2' });
    expect(send(ostap, { type: 'WALK', characterId: 'hero-1', targetId: 'stove2' })).toMatchObject({ accepted: false, reason: 'target-reserved' });
    until(ostap, () => ostap.pass.length === 1);
    expect(ostap.pass[0]).toMatchObject({ byStaff: true, doneness: 100 });

    const first = rawBoth();
    expect(send(first, { type: 'WALK', characterId: 'hero-1', targetId: 'stove2' }).accepted).toBe(true);
    step(first, pause);
    expect(cook(first).task).toBeNull();
    expect(cookWaits(first)).toMatchObject({ for: 'burner' });
    until(first, () => first.stations.stove2 !== null);
    expect(first.stations.stove2!.food).not.toHaveProperty('byStaff');
  });

  it.each([
    { items: ['second-burner'], slots: ['stove', 'stove2'] as const, burnt: false, words: 'чекає: обидві конфорки зайняті' },
    { items: ['second-burner'], slots: ['stove', 'stove2'] as const, burnt: true, words: 'чекає: обидві конфорки зайняті' },
    { items: [], slots: ['stove'] as const, burnt: false, words: 'чекає: плита зайнята' },
  ])('waits with his food while Lev’s pans fill $slots, says why, and finishes once when Lev clears one (burnt: $burnt)', ({ items, slots, burnt, words }) => {
    let state = awaiting(hired(), 'fried-eggs', slots.length + 1);
    state.items = [...items];
    // His toast is the last ticket: the eggs before it are in Lev's pans.
    Object.assign(state.orders.at(-1)!, { dishId: 'toast', priceMinor: findDish('toast')!.priceMinor });
    levCooks(state, ...slots);
    const total = value(state), events: StepEvent[] = [];
    state.tick = COOK_WAIT_TICKS;
    for (const slot of slots) state.stations[slot]!.startTick = state.tick;
    until(state, () => cookWaits(state)?.for === 'burner', events);
    expect(cookWaits(state)).toEqual({ for: 'burner', name: 'Остап', words });
    expect(orderTickets(state).at(-1)).toMatchObject({ dishId: 'toast', state: 'cooking', next: `Остап ${words}` });
    // He neither lifts Lev's pans, ready or burnt, nor starts anything else.
    const pans = structuredClone(state.stations);
    for (let i = 0; i < (burnt ? 400 : 60); i += 1) {
      step(state, pause, events);
      expect(state.stations).toEqual(pans);
      expect(cook(state)).toMatchObject({ task: null, carrying: { dishId: 'toast', stepsDone: 2 } });
    }
    state = reload(state);
    expect(cookWaits(state)).toEqual({ for: 'burner', name: 'Остап', words });

    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' }).accepted).toBe(true);
    until(state, () => state.pass.length === 1, events);
    expect(events.some(({ type }) => type === (burnt ? 'DISH_DISCARDED' : 'DISH_TAKEN'))).toBe(true);
    expect(cookWaits(state)).toBeNull();
    // The orders of burnt pans are open again: without their guests nothing is left to cook.
    if (burnt) { state.orders.splice(0, 2); state.guests.splice(0, 2); }
    for (let i = 0; i < 300; i += 1) step(state, pause, events);
    expect(done(events)).toEqual([{ type: 'WORKER_DONE', workerId: ID, operationId: 'cook', count: 1, dishId: 'toast' }]);
    expect(state.pass).toMatchObject([{ dishId: 'toast', byStaff: true, doneness: 100 }]);
    expect(value(state)).toBe(total);
    expect(waresWhole(state)).toBe(true);
    reload(state);
  });
});

/** The heroes do the next thing a hint would name. */
function playHeroes(state: GameState, kitchen = true): void {
  const { learned } = state.story;
  state.story.learned = kitchen ? [] : ['tea', 'products', 'load', 'assemble', 'chop', 'take', 'plate'];
  const hint = hintOf(state);
  state.story.learned = learned;
  if (hint?.characterId && (kitchen || hint.characterId !== 'hero-1')) {
    send(state, hint.operationId
      ? { type: 'ASSIGN_TASK', characterId: hint.characterId, operationId: hint.operationId, targetId: hint.targetId! }
      : { type: 'WALK', characterId: hint.characterId, targetId: hint.targetId! });
  }
}

const count = (dishIds: readonly string[]) => dishIds.reduce<Record<string, number>>((into, id) => ({ ...into, [id]: (into[id] ?? 0) + 1 }), {});

it.each([{ seed: 3, items: [] as string[] }, { seed: 8, items: ['second-burner'] }])(
  'never cooks an order twice and loses nothing over a whole day beside Лев, reloaded at every tick (seed $seed)', ({ seed, items }) => {
    let state = hired('morning', seed);
    state.day = 2;
    state.items = ['e-queue', ...items];
    state.skills.push('D03', 'D11', 'F05', 'F14');
    // A dish he does not know is on the menu, and there is plenty of everything.
    state.menu = ['tea', 'toast', 'fried-eggs', 'salad'];
    state.batches = state.batches.map(batch => ({ ...batch, count: 40 }));
    stock(state, 'tomato', 'cucumber', 'oil');
    state.batches.forEach(batch => { batch.count = 40; });
    const total = value(state);
    const made = { cook: 0, lev: 0 };
    let ticks = 0;
    while (state.phase !== 'evening') {
      // Nobody gives up, so every dish begun has somebody to take it.
      for (const guest of state.guests) if (guest.phase !== 'leaving') guest.patience = fullPatience(guest.type, state.day);
      // Lev looks at the kitchen only now and then, so both cooks get orders.
      playHeroes(state, state.tick % 400 < 20);
      const events: StepEvent[] = [];
      expect(step(state, pause, events)).toBe(true);
      made.cook += events.filter(event => event.type === 'WORKER_DONE').length;
      made.lev += events.filter(event => event.type === 'DISH_PLATED' || (event.type === 'DISH_TAKEN' && event.characterId === 'hero-1')).length;
      expect((ticks += 1)).toBeLessThan(20_000);
      if ((state as GameState).phase === 'evening') break;
      expect(value(state), `tick ${state.tick}`).toBe(total);
      expect(waresWhole(state), `tick ${state.tick}`).toBe(true);
      const held = [...state.characters, ...state.staff].flatMap(({ task }) => task ? [task.targetId] : []);
      expect(new Set(held).size).toBe(held.length);
      const waiting = count(state.orders.filter(order => state.guests.some(g => g.id === order.guestId && g.phase === 'waiting-food')).map(({ dishId }) => dishId));
      // A burnt pan is no portion any more: its order is open again and is cooked anew.
      const pans = (['stove', 'stove2'] as const).map(slot => {
        const pan = state.stations[slot];
        return pan && heatOf(pan, state.tick, state.skills, burnerOf(state, slot)).stage !== 'burnt' ? pan.food : undefined;
      });
      const existing = count([...[...state.pass, ...[...state.characters, ...state.staff].map(({ carrying }) => carrying), ...pans]
        .flatMap(food => food ? [food.dishId] : [])]);
      for (const [dishId, amount] of Object.entries(existing)) expect(amount, `${dishId} at tick ${state.tick}`).toBeLessThanOrEqual(waiting[dishId] ?? 0);
      state = reload(state);
    }
    expect(made.cook).toBeGreaterThan(3);
    expect(made.lev).toBeGreaterThan(0);
    expect(state.tally.servedByStaff.salad).toBeUndefined();
    expect(state.ledger.entries.filter(({ kind }) => kind === 'wages')).toEqual([expect.objectContaining({ amountMinor: wageMinor, entityId: ID })]);
    reload(state);
  }, 60_000);

describe('who takes a new order', () => {
  /** A fresh order of tea; whether the cook has set off for it after that many ticks. */
  const fresh = () => awaiting(hired(), 'tea');
  const begun = (state: GameState, ticks = 1) => {
    for (let i = 0; i < ticks; i += 1) expect(step(state, pause, [])).toBe(true);
    return cook(state).task !== null;
  };
  const busy = (state: GameState) => {
    state.characters[0]!.walk = { targetId: 'sink', path: [{ ...state.characters[0]!.cell }], stepTicks: 0 };
    return state;
  };

  it('is Lev while Lev is free, until the order has waited', () => {
    const state = fresh();
    expect(begun(state, COOK_WAIT_TICKS - 1)).toBe(false);
    expect(begun(state)).toBe(true);
  });

  it('is the cook at once when Lev is busy, and he keeps to it when Lev is free again', () => {
    const state = busy(fresh());
    expect(begun(state)).toBe(true);
    expect(cook(state).task!.stage).toBe('walking');
    state.characters[0]!.walk = null;
    until(state, () => state.pass.length === 1);
    expect(state.tick).toBeLessThan(COOK_WAIT_TICKS + 300);
    expect(state.pass[0]).toMatchObject({ dishId: 'tea', byStaff: true });
  });

  it.each(['in hand', 'on the stove'])('gives Lev time to finish his dish %s before taking the next order', place => {
    const state = awaiting(hired(), 'fried-eggs', 2);
    if (place === 'in hand') state.characters[0]!.carrying = raw();
    else state.stations.stove = pan(0);
    expect(begun(state, COOK_WAIT_TICKS - 1)).toBe(false);
    expect(begun(state)).toBe(true);
  });

  it('leaves Lev the order he is walking to collect, and takes the next', () => {
    const state = awaiting(hired(), 'fried-eggs', 2);
    state.tick = COOK_WAIT_TICKS;
    send(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    state.orders[1]!.dishId = 'toast';
    state.menu.push('toast');
    expect(begun(state)).toBe(true);
    expect(cook(state).task!.dishId).toBe('toast');
    const alone = awaiting(hired(), 'fried-eggs');
    alone.tick = COOK_WAIT_TICKS;
    send(alone, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    expect(begun(alone)).toBe(false);
  });

  it('is the cook at once while Lev is on a break', () => {
    const state = fresh();
    state.skills.push('F11');
    state.breakTick = state.tick;
    expect(begun(state)).toBe(true);
  });

  it('is the cook at once when Lev has no work time left', () => {
    const state = fresh();
    // Day 1 is always a short shift.
    state.day = 2;
    state.shiftHours = 8;
    state.tick = serviceTicks(state) - 1200;
    state.guests[0]!.sinceTick = state.tick;
    expect(begun(state)).toBe(true);
  });
});

describe('Lev’s second job (F09)', () => {
  const lev = (state: GameState) => state.characters[0]!;
  const queue = (state: GameState, operationId: string, targetId: string) => send(state, { type: 'QUEUE_TASK', characterId: 'hero-1', operationId, targetId });

  it('lines up one kitchen job and starts it when the first is done', () => {
    const state = awaiting(createGameState(1), 'toast');
    state.phase = 'service';
    state.skills = ['F07'];
    state.wroteOff = true;
    state.wares.plate = { clean: 4, dirty: 2 };
    expect(queue(state, 'wash', 'sink')).toMatchObject({ accepted: false, reason: 'skill-locked' });
    state.skills.push('F09');
    expect(queue(state, 'wash', 'sink')).toMatchObject({ accepted: false, reason: 'no-task' });
    send(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    until(state, () => !lev(state).task);
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' });
    expect(queue(state, 'clear', 'table-1')).toMatchObject({ accepted: false, reason: 'other-hero' });
    expect(queue(state, 'mix', 'counter')).toMatchObject({ accepted: false, reason: 'not-kitchen-work' });
    expect(queue(state, 'assemble', 'counter')).toMatchObject({ accepted: false, reason: 'duplicate-task' });
    expect(followUps(state, lev(state))).toEqual([{ operationId: 'wash', targetId: 'sink' }]);
    expect(queue(state, 'wash', 'sink').accepted).toBe(true);
    expect(queue(state, 'wash', 'sink')).toMatchObject({ accepted: false, reason: 'queue-full' });
    const reloaded = reload(state);
    until(reloaded, () => reloaded.characters[0]!.task?.operationId === 'wash');
    expect(reloaded.characters[0]).not.toHaveProperty('queued');
    expect(reloaded.characters[0]!.carrying).toMatchObject({ dishId: 'toast' });
    reload(reloaded);
  });

  it('cuts no practice chop from the queue', () => {
    const state = createGameState(1);
    Object.assign(state, { phase: 'service', skills: ['F07', 'F09'], wroteOff: true, menu: ['tea', 'salad'] });
    state.wares.plate = { clean: 4, dirty: 2 };
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
    expect(queue(state, 'chop', 'cutting-board').accepted).toBe(true);
    until(state, () => !lev(state).task);
    expect(lev(state)).not.toHaveProperty('queued');
  });

  it('waits for a busy sink and starts the rack load just once', () => {
    const state = createGameState(1);
    Object.assign(state, { phase: 'service', skills: ['F09'], arrivals: [] });
    const hero = lev(state);
    state.rack.plate = 1;
    hero.queued = { operationId: 'wash', targetId: 'sink' };
    state.staff = [{ id: 'assistant-1', works: true, xp: 0, level: 1, jobs: ['wash'], cell: { x: 1, y: 2 }, walk: null,
      task: { operationId: 'wash', targetId: 'sink', stage: 'working', progress: 0 }, carrying: null }];
    expect(startQueued(state)).toEqual([]);
    expect(hero.queued).toBeDefined();
    state.staff = [];
    const events = until(state, () => !!hero.task && !hero.queued);
    expect(events.filter(event => event.type === 'WARE_TAKEN')).toHaveLength(1);
    expect(hero.task?.operationId).toBe('wash');
  });

  it('explains when a queued table is already clear', () => {
    const state = createGameState(1);
    state.phase = 'service';
    const mira = state.characters[1]!;
    mira.queued = { operationId: 'clear', targetId: 'table-1' };
    expect(startQueued(state)).toEqual([{ type: 'TASK_QUEUE_SKIPPED', characterId: 'hero-2', targetId: 'table-1', reason: 'nothing-to-clear' }]);
    expect(startQueued(state)).toEqual([]);
  });

  it('reports a follow-up with no food after the guest leaves, only once', () => {
    const state = awaiting(createGameState(1), 'fried-eggs');
    Object.assign(state, { phase: 'service', skills: ['F07', 'F09'], menu: ['tea', 'salad'], arrivals: [] });
    state.wares.plate.dirty = 1;
    expect(send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
    expect(queue(state, 'chop', 'cutting-board').accepted).toBe(true);
    expect(send(state, { type: 'REFUSE_ORDER', orderId: state.orders[0]!.id }).accepted).toBe(true);
    const events = until(state, () => !lev(state).task && !lev(state).queued);
    expect(events.filter(event => event.type === 'TASK_QUEUE_SKIPPED')).toEqual([
      { type: 'TASK_QUEUE_SKIPPED', characterId: 'hero-1', targetId: 'cutting-board', reason: 'take-first' },
    ]);
    expect(startQueued(state)).toEqual([]);
  });
});
