// The hired cook and Lev's second job (TR §3.3 «T26 staff», F09, F10).
import { describe, expect, it } from 'vitest';
import { findDish } from '../../src/content/dishes';
import { COOK_WAIT_TICKS, findWorker, LESSON_MINOR } from '../../src/content/staff';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { burnerOf, heatOf } from '../../src/core/heat';
import { eveningReport } from '../../src/core/day';
import { fullPatience } from '../../src/core/guests';
import { closeBooks, daySums } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { heldDishes } from '../../src/core/recipes';
import { serviceTicks, shiftAllowed } from '../../src/core/shift';
import { createGameState, type GameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';
import { followUps } from '../../src/core/tasks';
import { waresInUse } from '../../src/core/wares';
import { orderTickets } from '../../src/core/orders';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, costOf, takeWares } from './waiting';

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
    send(both, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' });
    until(both, () => both.characters[0]!.task?.stage === 'working');
    const before = units(both, 'bread');
    for (let i = 0; i < 300; i += 1) step(both, pause);
    expect(cook(both)).toMatchObject({ task: null, carrying: null });
    expect(units(both, 'bread')).toBe(before - 1);
    expect(both.characters[0]!.carrying).toMatchObject({ dishId: 'toast' });
  });

  it('drops the job he is walking to when Lev gets there first', () => {
    const state = awaiting(hired(), 'tea');
    state.items = ['second-burner'];
    send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove2' });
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
    const tea = { dishId: 'toast', stepsDone: 3, boosted: 0, worked: 420, doneness: 100, platedTick: 0, costMinor: costOf('toast') };
    state.pass = [1, 2, 3].map(() => ({ ...tea }));
    takeWares(state);
    until(state, () => cook(state).carrying?.stepsDone === 2);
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

/** The heroes do the next thing a hint would name. */
function playHeroes(state: GameState, kitchen = true): void {
  const { learned } = state.story;
  state.story.learned = kitchen ? [] : ['load', 'chop', 'take', 'plate'];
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
      const used = waresInUse(state);
      for (const [kind, supply] of [['plate', 6], ['cup', 2]] as const) expect(state.wares[kind].clean + state.wares[kind].dirty + used[kind]).toBe(supply);
      const held = [...state.characters, ...state.staff].flatMap(({ task }) => task ? [task.targetId] : []);
      expect(new Set(held).size).toBe(held.length);
      const waiting = count(state.orders.filter(order => state.guests.some(g => g.id === order.guestId && g.phase === 'waiting-food')).map(({ dishId }) => dishId));
      // A burnt pan is no portion any more: its order is open again and is cooked anew.
      const pans = (['stove', 'stove2'] as const).map(slot => {
        const pan = state.stations[slot];
        return pan && heatOf(pan, state.tick, state.skills, burnerOf(state, slot)).stage !== 'burnt' ? pan.food : undefined;
      });
      const existing = count([...[...state.pass, ...[...state.characters, ...state.staff].map(({ carrying }) => carrying), ...pans]
        .flatMap(food => food ? [food.dishId] : []), ...heldDishes(state).map(({ id }) => id)]);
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

  it('leaves Lev the order he is walking to the stove for, and takes the next', () => {
    const state = awaiting(hired(), 'fried-eggs', 2);
    state.tick = COOK_WAIT_TICKS;
    state.characters[0]!.walk = { targetId: 'stove', path: [{ ...state.characters[0]!.cell }], stepTicks: 0 };
    // The only burner is held by his walk, so the next one begins at the counter.
    state.orders[1]!.dishId = 'toast';
    state.menu.push('toast');
    expect(begun(state)).toBe(true);
    expect(cook(state).task!.dishId).toBe('toast');
    const alone = awaiting(hired(), 'fried-eggs');
    alone.tick = COOK_WAIT_TICKS;
    alone.characters[0]!.walk = { targetId: 'stove', path: [{ ...alone.characters[0]!.cell }], stepTicks: 0 };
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
});
