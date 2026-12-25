import { describe, expect, it } from 'vitest';
import { dishes, findDish } from '../../src/content/dishes';
import { startLayout } from '../../src/content/layout';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { fullPatience, type Guest } from '../../src/core/guests';
import { heatOf } from '../../src/core/heat';
import { orderTickets } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { chooseDish, nextStep, qualityOf } from '../../src/core/recipes';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, cooked, pan, plated, wantDish } from './waiting';

const pause = createPauseController();

/** A game in service; `count` guests already wait for eggs. */
function service(count = 0) {
  const state = awaitEggs(createGameState(1), count);
  state.phase = 'service';
  return state;
}

/** A guest who has just sat down at table 1 and can afford everything. */
function seated(state = service()) {
  state.guests.push({ id: 'g1-2', tick: 0, type: 'student', budgetMinor: 8000, returnsDishes: true, substituted: false, greeted: false, patience: fullPatience('student', 1),
    phase: 'ordering', sinceTick: 0, quality: null, ware: null, tableId: 'table-1', cell: { x: 9, y: 2 }, path: [], stepTicks: 0 });
  return state;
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
  /** Takes the dish off as soon as it is ready. */
  const takeOff = (id: HeroId = 'hero-1') => {
    until(() => heatOf(state.stations.stove!, state.tick).stage === 'ready');
    go('stove', id);
  };
  return { state, events, send, hero, walk, assemble, tick, until, go, counter, takeOff };
}

describe.each(dishes.map(dish => [dish.id, dish] as const))('%s from order to table', (dishId, dish) => {
  it.each([{ byHand: false, quality: 79 }, { byHand: true, quality: 100 }])('gives quality $quality with hand work $byHand', ({ byHand, quality }) => {
    const game = kitchen(seated());
    const { state, hero, go, counter, takeOff } = game;
    wantDish(state, state.guests[0]!, dishId);
    go('table-1', 'hero-2');
    expect(state.orders).toEqual([{ id: 'g1-2', guestId: 'g1-2', dishId, priceMinor: dish.priceMinor }]);

    const done: (string | null)[] = [];
    if (dish.steps[0] === 'assemble') {
      counter(byHand);
      expect(nextStep(hero().carrying!)).toBe('heat');
      done.push(orderTickets(state)[0]!.state);
    }
    go('stove');
    expect(hero().carrying).toBeNull();
    takeOff();
    counter(byHand);
    expect(hero().carrying).toMatchObject({ dishId, doneness: 100, stepsDone: dish.steps.length, platedTick: state.tick });
    expect(orderTickets(state)[0]!.state).toBe('ready');
    expect(done).toEqual(dish.steps[0] === 'assemble' ? ['cooking'] : []);

    go('pass');
    go('pass', 'hero-2');
    go('table-1', 'hero-2');

    expect(game.events).toContainEqual({ type: 'FOOD_SERVED', orderId: 'g1-2', guestId: 'g1-2', characterId: 'hero-2', dishId: expect.any(String), quality });
    expect(state.guests[0]).toMatchObject({ phase: 'eating', quality });
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state } });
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
    expect(qualityOf({ ...plated(), boosted: 105 }, 0)).toBe(89);
    expect(qualityOf({ ...plated(40), boosted: 210 }, 0)).toBe(79);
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
      { type: 'FOOD_DISCARDED', characterId: 'hero-1', dishId: 'fried-eggs', costMinor: 2400 },
      { type: 'TASK_CANCELLED', characterId: 'hero-1', operationId: 'assemble' },
    ]);
    expect(hero()).toMatchObject({ task: null, carrying: null });
  });

  it('refuses when there is nothing for it to do', () => {
    const { hero, assemble, state } = holding();
    hero().carrying = plated();
    expect(assemble()).toMatchObject({ accepted: false, reason: 'hands-full' });
    hero().carrying = null;
    // The waiting order for eggs does not start by assembling.
    expect(assemble()).toMatchObject({ accepted: false, reason: 'nothing-to-cook' });
    state.orders[0]!.dishId = 'toast';
    hero().carrying = { ...plated(100, 'toast'), stepsDone: 1, doneness: null, platedTick: null };
    expect(assemble()).toMatchObject({ accepted: false, reason: 'needs-heat' });
    expect(hero()).toMatchObject({ walk: null, task: null });
  });

  it('is the father\'s alone, and counts the dish being assembled', () => {
    const state = service(2);
    for (const order of state.orders) order.dishId = 'toast';
    const { assemble, walk, hero, until } = kitchen(state);
    expect(assemble().accepted).toBe(true);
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
    const { assemble, send, hero, go, until, counter, takeOff } = kitchen(state);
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
    expect(state.ledger.entries.filter(({ kind }) => kind === 'cogs')).toMatchObject([{ amountMinor: 1800, entityId: 'g1-2' }]);
    expect(state.batches.filter(({ ingredientId }) => ingredientId === 'bread' || ingredientId === 'cheese').map(({ count }) => count)).toEqual([0, 0]);
  });

  it('assembles nothing on arrival for an order that has gone', () => {
    const state = service(1);
    state.orders[0]!.dishId = 'toast';
    state.guests[0]!.patience = 2;
    const { assemble, hero, tick, events } = kitchen(state);
    assemble();
    tick(30);
    expect(events).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-1', targetId: 'counter', reason: 'nothing-to-cook' });
    expect(hero()).toMatchObject({ walk: null, task: null, carrying: null });
  });
});

describe('the stove', () => {
  it('loads the food in hands before starting another order', () => {
    const state = service(2);
    state.orders[1]!.dishId = 'toast';
    const { hero, go, counter } = kitchen(state);
    counter();
    const assembled = structuredClone(hero().carrying);
    go('stove');
    expect(state.stations.stove!.food).toEqual(assembled);
    expect(hero().carrying).toBeNull();
  });

  it('starts an order while the hands hold food that needs no heat', () => {
    const state = service(2);
    state.characters[0]!.carrying = plated();
    const { hero, go } = kitchen(state);
    go('stove');
    expect(state.stations.stove!.food.dishId).toBe('fried-eggs');
    expect(hero().carrying).toEqual(plated());
  });

  it.each([[80, 'ready', 100], [280, 'overcooking', 100], [480, 'overcooking', 40], [5000, 'overcooking', 40]])(
    'never burns tea: after %i ticks it is %s at %i', (onStove, stage, doneness) => {
      expect(heatOf(pan(7, 'tea'), 7 + onStove)).toEqual({ stage, doneness });
    });

  it('still gives the last tea off the heat into the hands', () => {
    const state = service(1);
    state.orders[0]!.dishId = 'tea';
    const { hero, go, tick } = kitchen(state);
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
    const favoured = dishes.filter(({ id }) => likes(id)).map(({ id }) => counts[id]!);
    const others = dishes.filter(({ id }) => !likes(id)).map(({ id }) => counts[id]!);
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
