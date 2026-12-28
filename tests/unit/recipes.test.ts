import { describe, expect, it } from 'vitest';
import { allDishes, dishes, findDish } from '../../src/content/dishes';
import { ingredients, type IngredientId } from '../../src/content/ingredients';
import { startLayout } from '../../src/content/layout';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { fullPatience, type Guest } from '../../src/core/guests';
import { heatOf } from '../../src/core/heat';
import { knownDishes } from '../../src/core/items';
import { orderTickets, reservedIngredients } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { chooseDish, nextStep, qualityOf } from '../../src/core/recipes';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, cooked, costOf, pan, plated, wantDish } from './waiting';
import { expiryOf } from '../../src/core/stock';

const pause = createPauseController();

/** A game in service; `count` guests already wait for eggs. */
function service(count = 0) {
  const state = awaitEggs(createGameState(1), count);
  state.phase = 'service';
  return state;
}

/** A guest who has just sat down at table 1 and can afford everything. */
function seated(state = service()) {
  state.guests.push({ id: `g${state.day}-2`, tick: 0, type: 'student', budgetMinor: 8000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: fullPatience('student', 1),
    phase: 'ordering', sinceTick: 0, quality: null, ware: null, tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0 });
  return state;
}

/** Puts two portions' worth of these in stock. */
function supply(state: GameState, ids: readonly IngredientId[]) {
  for (const id of ids) state.batches.push({ id: `test-${id}`, ingredientId: id, count: 2, unitCostMinor: ingredients.find(item => item.id === id)!.unitCostMinor, expiresDay: expiryOf(id, 0) });
  return state;
}

/** From Day 2 the salad is on the menu too. */
function withSalad(state: GameState) {
  state.day = 2;
  state.menu = ['tea', 'toast', 'fried-eggs', 'salad'];
  return supply(state, ['tomato', 'cucumber', 'oil']);
}

/** By Day 5, with both books bought, every recipe is on the menu. */
function withEveryRecipe(state: GameState) {
  state.day = 5;
  state.menu = dishes.map(dish => dish.id);
  state.skills.push('F05'); state.items.push('breakfast-book', 'italian-book');
  return supply(state, ['tomato', 'cucumber', 'oil', 'pasta', 'carrot', 'potato', 'broth', 'flour', 'milk', 'mozzarella', 'basil', 'mushrooms', 'cream']);
}

/** The game as a save of this moment brings it back. */
function reloaded(state: GameState) {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(result.reason);
  return result.snapshot.state;
}

function kitchen(state: GameState) {
  const events: StepEvent[] = [];
  const send = (command: Command) => {
    const result = dispatch(state, pause, command);
    events.push(...result.events as StepEvent[]);
    return result;
  };
  const hero = (id: HeroId = 'hero-1') => state.characters.find(character => character.id === id)!;
  const walk = (targetId: string, characterId: HeroId = 'hero-1') => send({ type: 'WALK', characterId, targetId });
  const pickup = () => send({ type: 'PICKUP', characterId: 'hero-1', targetId: state.orders[0]!.dishId === 'tea' ? 'tea-corner' : 'fridge' });
  const collect = () => {
    expect(pickup().accepted).toBe(true);
    until(() => !hero().task);
  };
  const assemble = (characterId: HeroId = 'hero-1') => send({ type: 'ASSIGN_TASK', characterId, operationId: 'assemble' });
  const tick = (count = 1) => { for (let i = 0; i < count; i++) step(state, pause, events); };
  const until = (done: () => boolean) => {
    for (let i = 0; !done(); i++) { expect(i).toBeLessThan(2000); tick(); }
  };
  /** Sends the hero and waits for the arrival. */
  const go = (targetId: string, id: HeroId = 'hero-1') => { expect(walk(targetId, id).accepted).toBe(true); until(() => !hero(id).walk); };
  /** Assembles or plates to the end, working by hand if asked. */
  const counter = (byHand = false, id: HeroId = 'hero-1') => {
    expect(assemble(id).accepted).toBe(true);
    until(() => {
      if (byHand) send({ type: 'GESTURE_PROGRESS', characterId: id });
      return !hero(id).task;
    });
  };
  /** Cuts at the board to the end, working by hand if asked. */
  const chop = (byHand = false) => {
    expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' }).accepted).toBe(true);
    until(() => {
      if (byHand) send({ type: 'GESTURE_PROGRESS', characterId: 'hero-1' });
      return !hero().task;
    });
  };
  /** Takes the dish off as soon as it is ready. */
  const takeOff = (id: HeroId = 'hero-1') => {
    until(() => heatOf(state.stations.stove!, state.tick).stage === 'ready');
    go('stove', id);
  };
  return { state, events, send, hero, walk, pickup, collect, assemble, tick, until, go, counter, chop, takeOff };
}

it.each([false, true])('runs every recipe and family variation from source to guest, once per portion (hand work %s)', byHand => {
  for (const dish of allDishes) {
    const state = awaitEggs(withEveryRecipe(service()));
    state.menu.push(dish.id);
    state.batches = ingredients.map(({ id, unitCostMinor }) => ({ id, ingredientId: id, count: 1, unitCostMinor, expiresDay: expiryOf(id, state.day) }));
    Object.assign(state.orders[0]!, { dishId: dish.id, priceMinor: dish.priceMinor });
    const game = kitchen(state);
    expect(dish.steps[0], dish.id).toBe('take');
    game.collect();
    expect(game.hero().carrying).toMatchObject({ stepsDone: 1, worked: 0, costMinor: costOf(dish.id) });
    for (const step of dish.steps.slice(1)) {
      const food = game.hero().carrying!;
      expect(nextStep(food), dish.id).toBe(step);
      if (step === 'heat') {
        game.go('stove');
        expect(state.stations.stove?.food.stepsDone).toBe(food.stepsDone);
        game.takeOff();
      } else if (step === 'chop') game.chop(byHand);
      else game.counter(byHand);
    }
    expect(game.hero().carrying?.stepsDone).toBe(dish.steps.length);
    game.go('pass');
    game.go('pass', 'hero-2');
    game.go('table-1', 'hero-2');
    expect(state.guests[0]!.phase, dish.id).toBe('eating');
    expect(state.ledger.entries).toMatchObject([{ kind: 'cogs', amountMinor: costOf(dish.id) }]);
    expect(state.batches.filter(batch => batch.count === 0).map(batch => batch.ingredientId).sort()).toEqual([...dish.ingredients].sort());
  }
});

describe.each(dishes.map(dish => [dish.id, dish] as const))('%s from order to table', (dishId, dish) => {
  const heated = dish.steps.includes('heat');
  it.each([{ byHand: false, quality: heated ? 79 : 68 }, { byHand: true, quality: 100 }])('gives quality $quality with hand work $byHand', ({ byHand, quality }) => {
    const game = kitchen(seated(withEveryRecipe(service())));
    const { state, hero, go, counter, chop, takeOff } = game;
    const { id } = state.guests[0]!;
    // No guest of the two types can afford the pasta yet, so this one is richer while choosing.
    const budget = state.guests[0]!.budgetMinor;
    state.guests[0]!.budgetMinor = 20_000;
    wantDish(state, state.guests[0]!, dishId);
    go('table-1', 'hero-2');
    state.guests[0]!.budgetMinor = budget;
    expect(state.orders).toEqual([{ id, guestId: id, dishId, priceMinor: dish.priceMinor }]);

    dish.steps.forEach((step, index) => {
      if (step === 'take') game.collect();
      else if (step === 'chop') chop(byHand);
      else if (step !== 'heat') counter(byHand);
      else {
        go('stove');
        expect(hero().carrying).toBeNull();
        takeOff();
      }
      const following = dish.steps[index + 1];
      if (following) {
        expect(nextStep(hero().carrying!)).toBe(following);
        const next = { chop: 'Нарізати на дошці', mix: 'Перемішати на стільниці', heat: 'Поставити на плиту', assemble: 'Зібрати на стільниці', plate: 'Викласти на стільниці', take: 'Взяти продукти' };
        expect(orderTickets(state)[0]!.next).toBe(dish.words?.[following]?.[1] ?? next[following]);
      }
    });
    expect(hero().carrying).toMatchObject({ dishId, doneness: heated ? 100 : null, stepsDone: dish.steps.length, platedTick: state.tick });
    expect(orderTickets(state)[0]).toMatchObject({ state: 'ready', next: 'Подати гостю' });

    go('pass');
    go('pass', 'hero-2');
    go('table-1', 'hero-2');

    expect(game.events).toContainEqual({ type: 'FOOD_SERVED', orderId: id, guestId: id, characterId: 'hero-2', dishId: expect.any(String), quality });
    expect(state.guests[0]).toMatchObject({ phase: 'eating', quality });
    expect(state.ledger.entries).toMatchObject([{ kind: 'cogs', amountMinor: costOf(dishId) }]);
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state } });

    game.until(() => state.guests[0]!.phase === 'paying');
    const cash = state.cashMinor;
    go('cash-desk', 'hero-2');
    expect(state.cashMinor).toBe(cash + dish.priceMinor);
    expect(state.orders).toEqual([]);
  });
});

describe.each([
  ['pasta', 10_000, 3500, 3],
  ['soup', 8500, 2900, 4],
  ['hot-sandwich', 8500, 3000, 5],
] as const)('%s', (dishId, priceMinor, cost, fromDay) => {
  const dish = findDish(dishId)!;

  it('has the GDD price and cost', () => {
    expect([dish.priceMinor, costOf(dishId), dish.fromDay]).toEqual([priceMinor, cost, fromDay]);
  });

  it('is finished after a reload in the middle of every step, for one charge', () => {
    let state = awaitEggs(withEveryRecipe(service()));
    Object.assign(state.orders[0]!, { dishId, priceMinor });
    let game = kitchen(state);
    const reload = () => {
      const restored = reloaded(game.state);
      expect(restored).toEqual(game.state);
      state = restored;
      game = kitchen(state);
    };
    for (const step of dish.steps) {
      if (step === 'heat') {
        game.go('stove');
        game.tick(dish.heatingTicks / 2);
        reload();
        game.takeOff();
        continue;
      }
      const operationId = step === 'take' ? 'take' : step === 'chop' ? 'chop' : 'assemble';
      expect(game.send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId }).accepted).toBe(true);
      game.until(() => (game.hero().task?.progress ?? 0) > 0);
      reload();
      game.until(() => !game.hero().task);
    }
    expect(game.hero().carrying).toMatchObject({ dishId, stepsDone: dish.steps.length, costMinor: cost });
    expect(state.batches.filter(batch => batch.id.startsWith('test-') && dish.ingredients.includes(batch.ingredientId)).map(batch => batch.count))
      .toEqual(dish.ingredients.filter(id => id !== 'water' && id !== 'bread' && id !== 'cheese').map(() => 1));
  });

  it('is added to the menu from the night before its day, and no sooner', () => {
    const state = createGameState(1);
    const add = () => dispatch(state, pause, { type: 'SET_MENU', dishIds: ['tea', dishId] });
    Object.assign(state, { day: fromDay - 2, phase: 'night' });
    expect(add()).toMatchObject({ accepted: false, reason: 'unknown-dish' });
    state.day = fromDay - 1;
    for (const phase of ['morning', 'service', 'closing', 'evening'] as const) {
      state.phase = phase;
      expect(knownDishes(state).map(known => known.id)).not.toContain(dishId);
    }
    state.menu = ['tea', dishId];
    state.phase = 'morning';
    expect(readSnapshot(createSnapshot(state, 1))).toEqual({ ok: false, reason: 'corrupt' });
    state.menu = ['tea'];
    state.phase = 'night';
    expect(add().accepted).toBe(true);
  });
});

describe('the salad', () => {
  /** A student has ordered the salad, on Day 2. */
  function ordered() {
    const game = kitchen(seated(withSalad(service())));
    wantDish(game.state, game.state.guests[0]!, 'salad');
    game.go('table-1', 'hero-2');
    return game;
  }
  const count = (state: GameState) => ['tomato', 'cucumber', 'oil'].map(id => state.batches.find(batch => batch.ingredientId === id)!.count);
  const save = (state: GameState) => {
    const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    if (!result.ok) throw Error(result.reason);
    return result.snapshot.state;
  };

  it('sells for 75 ₴ and costs 26 ₴, all of it paid through both heroes', () => {
    const { state, chop, counter, go, until, events, collect } = ordered();
    expect(orderTickets(state)[0]).toMatchObject({ state: 'waiting', next: 'Взяти продукти' });
    collect();
    chop();
    expect(events).toContainEqual({ type: 'DISH_CHOPPED', characterId: 'hero-1', dishId: 'salad' });
    expect(count(state)).toEqual([1, 1, 1]);
    counter();
    go('pass');
    go('pass', 'hero-2');
    go('table-1', 'hero-2');
    until(() => state.guests[0]!.phase === 'paying');
    const cash = state.cashMinor;
    go('cash-desk', 'hero-2');
    expect(state.cashMinor).toBe(cash + 7500);
    expect(state.ledger.entries.map(({ kind, amountMinor }) => [kind, amountMinor])).toEqual([['cogs', 2600], ['sale', 7500]]);
  });

  it('takes ingredients once and keeps the tray when cutting is cancelled', () => {
    const { state, hero, send, until, tick, collect } = ordered();
    for (const id of ['tomato', 'cucumber', 'oil']) state.batches.find(batch => batch.ingredientId === id)!.count = 1;
    expect(orderTickets(state)[0]!.state).toBe('waiting');
    collect();
    send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' });
    until(() => hero().task!.stage === 'working');
    expect(orderTickets(state)[0]).toMatchObject({ state: 'cooking', next: 'Нарізати на дошці' });
    expect(reservedIngredients(state)).toEqual([]);
    tick(10);
    const restored = save(state);
    expect(restored.characters[0]!.task).toMatchObject({ operationId: 'chop', dishId: 'salad', progress: 36 });
    expect(send({ type: 'CANCEL_TASK', characterId: 'hero-1' }).accepted).toBe(true);
    expect(count(state)).toEqual([0, 0, 0]);
    expect(hero().carrying).toMatchObject({ dishId: 'salad', stepsDone: 1 });
  });

  it('keeps the cut food through a cancelled plating and a reload', () => {
    const { state, hero, chop, assemble, send, tick, go, collect } = ordered();
    collect();
    chop();
    const cut = structuredClone(hero().carrying!);
    expect(cut).toMatchObject({ dishId: 'salad', stepsDone: 2, worked: 180, doneness: null, platedTick: null, costMinor: 2600 });
    assemble();
    tick(30);
    send({ type: 'CANCEL_TASK', characterId: 'hero-1' });
    go('fridge');
    expect(hero().carrying).toEqual(cut);
    const restored = save(state);
    expect(restored.characters[0]!.carrying).toEqual(cut);
    expect(count(restored)).toEqual([1, 1, 1]);
  });

  it('is not cut without a clean plate, and waits with the cut food when the plate has gone', () => {
    const { state, pickup, collect, chop, assemble, counter, hero } = ordered();
    state.wares.plate = { clean: 0, dirty: 6 };
    expect(pickup()).toMatchObject({ accepted: false, reason: 'no-plate' });
    state.wares.plate = { clean: 1, dirty: 5 };
    collect();
    chop();
    state.wares.plate = { clean: 0, dirty: 6 };
    expect(assemble()).toMatchObject({ accepted: false, reason: 'no-plate' });
    state.wares.plate = { clean: 1, dirty: 5 };
    counter();
    expect(nextStep(hero().carrying!)).toBeNull();
    expect(state.wares.plate.clean).toBe(0);
  });

  it('is not cut for an order that has gone, or without the stock or a free hand', () => {
    const { state, hero, send, tick, pickup } = ordered();
    const tomatoes = state.batches.find(batch => batch.ingredientId === 'tomato')!;
    tomatoes.count = 0;
    expect(pickup()).toMatchObject({ accepted: false, reason: 'no-stock' });
    tomatoes.count = 2;
    hero().carrying = plated();
    expect(pickup()).toMatchObject({ accepted: false, reason: 'hands-full' });
    hero().carrying = null;
    expect(pickup().accepted).toBe(true);
    send({ type: 'REFUSE_ORDER', orderId: state.orders[0]!.id });
    tick(60);
    expect(hero().carrying).toBeNull();
    expect(hero().task).toBeNull();
    expect(count(state)).toEqual([2, 2, 2]);
  });

  it('refuses an empty board, burner and counter without moving or charging Lev', () => {
    const { state, hero, send, walk, assemble } = ordered();
    const before = structuredClone(state);
    for (const result of [walk('stove'), assemble(), send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' })]) {
      expect(result).toMatchObject({ accepted: false, reason: 'take-first' });
    }
    expect(hero().carrying).toBeNull();
    expect(state).toEqual(before);
  });

  it('is offered on the night of Day 1 and never sooner', () => {
    const state = createGameState(1);
    const menu = (dishIds: string[]) => dispatch(state, pause, { type: 'SET_MENU', dishIds });
    expect(state.menu).toEqual(['tea', 'toast', 'fried-eggs']);
    for (const phase of ['morning', 'service', 'closing', 'evening'] as const) {
      state.phase = phase;
      expect(knownDishes(state).map(dish => dish.id)).not.toContain('salad');
    }
    state.phase = 'night';
    expect(knownDishes(state).map(dish => dish.id)).toContain('salad');
    expect(menu(['tea', 'salad']).accepted).toBe(true);
    expect(save(state).menu).toEqual(['tea', 'salad']);
    state.phase = 'morning';
    expect(readSnapshot(createSnapshot(state, 1))).toEqual({ ok: false, reason: 'corrupt' });
    state.phase = 'night';
    state.day = 2;
    expect(knownDishes(state).map(dish => dish.id)).toContain('salad');
  });
});

describe('quality', () => {
  it.each([
    // Fresh for 150 ticks, then 2 points less for every 10, never below 40.
    [0, 79], [150, 79], [159, 79], [160, 79], [180, 78], [450, 67], [5000, 67],
  ])('of passive eggs %i ticks after plating is %i', (age, quality) => {
    expect(qualityOf(plated(), age)).toBe(quality);
  });

  it('weighs the boosted share of the work and the doneness', () => {
    expect(qualityOf({ ...plated(), boosted: 90 }, 0)).toBe(89);
    expect(qualityOf({ ...plated(40), boosted: 180 }, 0)).toBe(79);
  });
});

describe('the counter', () => {
  /** Hero 1 holds eggs off the stove for the one waiting order. */
  function holding() {
    const state = service(1);
    state.characters[0]!.carrying = cooked(90);
    return kitchen(state);
  }

  it('takes plated food only, to the pass and to a guest', () => {
    const { state, walk, go, events } = holding();
    const before = structuredClone(state);
    expect(walk('pass')).toMatchObject({ accepted: false, reason: 'not-plated' });
    expect(state).toEqual(before);
    // No save or play puts unplated food in the hall, and a table would refuse it all the same.
    state.characters[1]!.carrying = state.characters[0]!.carrying;
    state.characters[0]!.carrying = null;
    go('table-1', 'hero-2');
    expect(events).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-2', targetId: 'table-1', reason: 'not-plated' });
    expect(state.guests[0]).toMatchObject({ phase: 'waiting-food', quality: null });
  });

  it('keeps the food of a cancelled or replaced plating, and plates from the start again', () => {
    const { state, hero, assemble, send, tick, until, walk, events } = holding();
    assemble();
    until(() => hero().task?.stage === 'working');
    tick(30);
    expect(send({ type: 'CANCEL_TASK', characterId: 'hero-1' }).accepted).toBe(true);
    expect(hero().carrying).toEqual(cooked(90));
    assemble();
    expect(hero().task).toMatchObject({ progress: 0, boosted: 0 });
    tick(10);
    walk('sink');
    expect(hero().task).toBeNull();
    expect(hero().carrying).toEqual(cooked(90));
    expect(events.filter(({ type }) => type === 'DISH_PLATED')).toEqual([]);
    expect(state.orders).toHaveLength(1);
  });

  it('drops the plating of food that is thrown away', () => {
    const { hero, assemble, send, tick } = holding();
    assemble();
    tick(5);
    expect(send({ type: 'DISCARD_FOOD', characterId: 'hero-1' }).events).toEqual([
      { type: 'TASK_CANCELLED', characterId: 'hero-1', operationId: 'assemble' },
      { type: 'WALK_ORDERED', characterId: 'hero-1', targetId: 'shelf' },
    ]);
    expect(hero()).toMatchObject({ task: null, walk: { targetId: 'shelf', bin: true }, carrying: cooked(90) });
    tick(40);
    expect(hero()).toMatchObject({ walk: null, carrying: null });
  });

  it('refuses when there is nothing for it to do', () => {
    const { hero, assemble, state } = holding();
    hero().carrying = plated();
    expect(assemble()).toMatchObject({ accepted: false, reason: 'hands-full' });
    hero().carrying = null;
    // The waiting order for eggs does not start by assembling.
    expect(assemble()).toMatchObject({ accepted: false, reason: 'take-first' });
    state.orders[0]!.dishId = 'toast';
    hero().carrying = { ...plated(100, 'toast'), stepsDone: 2, doneness: null, platedTick: null };
    expect(assemble()).toMatchObject({ accepted: false, reason: 'needs-heat' });
    expect(hero()).toMatchObject({ walk: null, task: null });
  });

  it('is the father\'s alone, and counts the dish being assembled', () => {
    const state = service(2);
    for (const order of state.orders) order.dishId = 'toast';
    const { assemble, walk, hero, until, pickup } = kitchen(state);
    expect(pickup().accepted).toBe(true);
    expect(assemble('hero-2')).toMatchObject({ accepted: false, reason: 'other-hero' });
    expect(walk('stove', 'hero-2')).toMatchObject({ accepted: false, reason: 'other-hero' });
    // On the way nothing is being made yet.
    expect(orderTickets(state).map(ticket => ticket.state)).toEqual(['waiting', 'waiting']);
    until(() => hero().task!.stage === 'working');
    expect(orderTickets(state).map(ticket => ticket.state)).toEqual(['cooking', 'waiting']);
  });

  it('serves the guest who claimed a dish begun for one who has left, for one charge', () => {
    const state = service(1);
    state.orders[0]!.dishId = 'toast';
    state.menu = ['toast'];
    for (const batch of state.batches) if (batch.ingredientId === 'bread' || batch.ingredientId === 'cheese') batch.count = 1;
    const { assemble, send, hero, go, until, counter, takeOff, collect } = kitchen(state);
    collect();
    expect(assemble().accepted).toBe(true);
    until(() => hero().task!.stage === 'working');
    expect(send({ type: 'REFUSE_ORDER', orderId: state.orders[0]!.id }).accepted).toBe(true);
    Object.assign(seated(state).guests.at(-1)!, { tableId: 'table-2', cell: { ...startLayout.guestCells.seats['table-2'] } });
    go('table-2', 'hero-2');
    expect(state.orders).toMatchObject([{ guestId: 'g1-2', dishId: 'toast' }]);
    until(() => !hero().task);
    go('stove');
    takeOff();
    counter();
    go('pass');
    go('pass', 'hero-2');
    go('table-2', 'hero-2');
    expect(state.ledger.entries.filter(({ kind }) => kind === 'cogs')).toMatchObject([{ amountMinor: 2400, entityId: 'g1-2' }]);
    expect(state.batches.filter(({ ingredientId }) => ingredientId === 'bread' || ingredientId === 'cheese').map(({ count }) => count)).toEqual([0, 0]);
  });

  it('assembles nothing on arrival for an order that has gone', () => {
    const state = service(1);
    state.orders[0]!.dishId = 'toast';
    state.guests[0]!.patience = 2;
    const { pickup, hero, tick } = kitchen(state);
    pickup();
    tick(30);
    expect(hero()).toMatchObject({ walk: null, task: null, carrying: null });
  });
});

describe('the stove', () => {
  it('loads the food in hands before starting another order', () => {
    const state = service(2);
    state.orders[0]!.dishId = 'toast';
    const { hero, go, counter, collect } = kitchen(state);
    collect();
    counter();
    const assembled = structuredClone(hero().carrying);
    go('stove');
    expect(state.stations.stove!.food).toEqual(assembled);
    expect(hero().carrying).toBeNull();
  });

  it('refuses to load a burner with plated food in hand', () => {
    const state = service(2);
    state.characters[0]!.carrying = plated();
    const { hero, walk } = kitchen(state);
    expect(walk('stove')).toMatchObject({ accepted: false, reason: 'hands-full' });
    expect(state.stations.stove).toBeNull();
    expect(hero().carrying).toEqual(plated());
  });

  it.each([[80, 'ready', 100], [280, 'overcooking', 100], [480, 'overcooking', 40], [5000, 'overcooking', 40]])(
    'never burns tea: after %i ticks it is %s at %i', (onStove, stage, doneness) => {
      expect(heatOf(pan(7, 'tea'), 7 + onStove)).toEqual({ stage, doneness });
    });

  it('still gives the last tea off the heat into the hands', () => {
    const state = service(1);
    state.orders[0]!.dishId = 'tea';
    const { hero, go, tick, collect } = kitchen(state);
    collect();
    go('stove');
    tick(5000);
    state.characters[0]!.cell = { x: 3, y: 1 };
    go('stove');
    expect(hero().carrying).toMatchObject({ dishId: 'tea', doneness: 40 });
  });
});

describe('the choice of a guest', () => {
  const liked = { student: ['hearty'], grandma: ['homely', 'traditional'] } as const;

  it.each(['student', 'grandma'] as const)('of a %s prefers the liked tags over 1000 draws', (type) => {
    const state = createGameState(3);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const { id } = chooseDish(state, { type, budgetMinor: 9500 })!;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    const likes = (id: string) => findDish(id)!.tags.some(tag => (liked[type] as readonly string[]).includes(tag));
    const favoured = state.menu.filter(likes).map(id => counts[id]!);
    const others = state.menu.filter(id => !likes(id)).map(id => counts[id]!);
    // Weights 3, 3 and 1: about 429 draws for each liked dish and 143 for the other.
    for (const count of favoured) expect(count).toBeGreaterThan(370);
    for (const count of others) expect(count).toBeLessThan(200);
  });

  it('is never above the budget, taken at the table', () => {
    const chosen = new Set<string>();
    for (let budgetMinor = 4000; budgetMinor <= 9500; budgetMinor += 50) {
      const state = seated();
      state.rngState = budgetMinor;
      const guest: Guest = state.guests[0]!;
      guest.budgetMinor = budgetMinor;
      state.characters[1]!.cell = { x: 7, y: 2 };
      kitchen(state).walk('table-1', 'hero-2');
      expect(state.orders[0]!.priceMinor).toBeLessThanOrEqual(budgetMinor);
      chosen.add(state.orders[0]!.dishId);
    }
    expect([...chosen].sort()).toEqual(['fried-eggs', 'tea', 'toast']);
  });
});

it('draws only dishes on the menu over 1000 choices', () => {
  const state = createGameState(123); state.menu = ['tea', 'toast'];
  for (let i = 0; i < 1000; i++) {
    expect(state.menu).toContain(chooseDish(state, { type: 'grandma', budgetMinor: 9500 })!.id);
  }
});


it('keeps the mixing task and its held ingredients across a reload', () => {
  let state = awaitEggs(withEveryRecipe(service()));
  Object.assign(state.orders[0]!, { dishId: 'pancakes', priceMinor: 9500 });
  let game = kitchen(state);
  game.collect();
  expect(game.assemble().accepted).toBe(true);
  game.until(() => game.hero().task?.stage === 'working');
  game.tick(10);
  expect(game.hero().task).toMatchObject({ operationId: 'mix', dishId: 'pancakes' });
  state = reloaded(state); game = kitchen(state);
  expect(game.hero().task).toMatchObject({ operationId: 'mix', dishId: 'pancakes' });
  game.until(() => !game.hero().task);
  expect(game.hero().carrying).toMatchObject({ dishId: 'pancakes', stepsDone: 2, costMinor: 3200 });
});
