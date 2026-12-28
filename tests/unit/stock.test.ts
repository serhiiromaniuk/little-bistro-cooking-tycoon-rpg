import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ingredients } from '../../src/content/ingredients';
import { dishes, findDish } from '../../src/content/dishes';
import { startLayout } from '../../src/content/layout';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { orderTickets, reservedIngredients } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { addSupplies, consumeIngredients, coveredPortions, startingBatches, type BasketLine, expiryOf } from '../../src/core/stock';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, takeWares, binLoad } from './waiting';

describe('stock batches', () => {
  it('starts with six portions at the GDD costs, toast and eggs sharing the butter', () => {
    // Tea, toast and fried eggs; both of the last two cost 24 ₴.
    for (const [dish, cost] of [[dishes[0]!, 600], [dishes[1]!, 2400], [dishes[2]!, 2400]] as const) {
      const batches = startingBatches();
      for (let n = 0; n < 6; n++) expect(consumeIngredients(batches, dish.ingredients)).toBe(cost);
      expect(consumeIngredients(batches, dish.ingredients)).toBeNull();
      if (dish !== dishes[0]) for (const other of [dishes[1]!, dishes[2]!]) expect(consumeIngredients(batches, other.ingredients)).toBeNull();
      expect(batches.every(batch => batch.count >= 0)).toBe(true);
    }
  });

  it('takes older batches first, sums their prices and makes an unavailable request atomic', () => {
    const batches = [
      { id: 'old', ingredientId: 'tea' as const, count: 1, unitCostMinor: 125, expiresDay: null },
      { id: 'new', ingredientId: 'tea' as const, count: 3, unitCostMinor: 275, expiresDay: null },
    ];
    expect(consumeIngredients(batches, ['tea', 'tea'])).toBe(400);
    expect(batches.map(batch => batch.count)).toEqual([0, 2]);
    const before = structuredClone(batches);
    expect(consumeIngredients(batches, ['tea', 'water'])).toBeNull();
    expect(batches).toEqual(before);
  });

  it('persists batches and rejects damaged batches', () => {
    const state = createGameState(1);
    consumeIngredients(state.batches, ['tea']);
    const save = createSnapshot(state, 1);
    const result = readSnapshot(save);
    expect(result.ok && result.snapshot.state.batches).toEqual(state.batches);
    save.state.batches[0]!.count = -1;
    expect(readSnapshot(save)).toEqual({ ok: false, reason: 'corrupt' });
  });
});

const pause = createPauseController();
/** A service phase with a student waiting for each of these dishes, and nothing else going on. */
function waiting(...dishIds: string[]): GameState {
  const state = awaitEggs(createGameState(1), dishIds.length);
  state.orders.forEach((order, i) => { order.dishId = dishIds[i]!; });
  state.phase = 'service';
  return state;
}
/** A guest at a table who is about to order. */
function ordering(state: GameState, tableId: 'table-1' | 'table-2', budgetMinor = 9000): void {
  state.phase = 'service';
  state.guests.push({ id: 'g1-8', tick: 0, type: 'student', budgetMinor, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 2700, phase: 'ordering',
    sinceTick: 0, quality: null, ware: null, tableId, cell: { ...startLayout.guestCells.seats[tableId] }, path: [], stepTicks: 0 });
}
const left = (state: GameState, ingredientId: string) =>
  state.batches.reduce((sum, batch) => batch.ingredientId === ingredientId ? sum + batch.count : sum, 0);
const setStock = (state: GameState, count: number, ...ids: string[]) => {
  for (const batch of state.batches) if (ids.includes(batch.ingredientId)) batch.count = count;
};
const walk = (state: GameState, targetId: string, characterId = 'hero-1') => dispatch(state, pause, { type: 'WALK', characterId, targetId });
function go(state: GameState, targetId: string, characterId = 'hero-1') {
  const result = walk(state, targetId, characterId);
  expect(result.accepted).toBe(true);
  const events: unknown[] = [...result.events];
  const hero = state.characters.find(({ id }) => id === characterId)!;
  while (hero.walk) step(state, pause, events as StepEvent[]);
  return events;
}
const pickup = (state: GameState, targetId = 'fridge') => dispatch(state, pause, { type: 'PICKUP', characterId: 'hero-1', targetId });
function collect(state: GameState, targetId = 'fridge') {
  expect(pickup(state, targetId).accepted).toBe(true);
  finish(state);
}
const assemble = (state: GameState) => dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' });
function finish(state: GameState) { while (state.characters[0]!.task) step(state, pause); }
function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw new Error('rejected: ' + JSON.stringify(state));
  expect(result.snapshot.state).toStrictEqual(state);
  return result.snapshot.state;
}

describe('stock in the kitchen', () => {
  it('spends the emergency supplies before paid stock, at no cost', () => {
    const state = waiting('tea');
    addSupplies(state.batches, 1);
    collect(state, 'tea-corner');
    go(state, 'stove');
    expect(state.stations.stove!.food).toMatchObject({ dishId: 'tea', costMinor: 0 });
    expect(state.batches.filter(batch => batch.ingredientId === 'tea').map(batch => batch.count)).toEqual([5, 6]);
    for (let n = 0; n < 5; n += 1) expect(consumeIngredients(state.batches, findDish('tea')!.ingredients)).toBe(0);
    expect(consumeIngredients(state.batches, findDish('tea')!.ingredients)).toBe(600);
  });

  it('takes the ingredients of eggs once, at pickup, and keeps their cost on the food', () => {
    let state = waiting('fried-eggs');
    expect(reservedIngredients(state)).toEqual(['eggs', 'butter']);
    collect(state);
    go(state, 'stove');
    expect([left(state, 'eggs'), left(state, 'butter')]).toEqual([5, 5]);
    expect(reservedIngredients(state)).toEqual([]);
    state = reload(state);
    state.tick += 120;
    go(state, 'stove');
    state = reload(state);
    assemble(state);
    finish(state);
    expect(state.characters[0]!.carrying).toMatchObject({ stepsDone: 3, costMinor: 2400 });
    expect([left(state, 'eggs'), left(state, 'butter')]).toEqual([5, 5]);
  });

  it('takes the ingredients of a toast before assembly and keeps them through cancellation', () => {
    let state = waiting('toast');
    collect(state);
    assemble(state);
    for (let i = 0; i < 30; i++) step(state, pause);
    expect(state.characters[0]!.task).toMatchObject({ stage: 'working' });
    expect([left(state, 'bread'), left(state, 'cheese')]).toEqual([5, 5]);
    expect(reservedIngredients(state)).toEqual([]);
    state = reload(state);
    dispatch(state, pause, { type: 'CANCEL_TASK', characterId: 'hero-1' });
    expect([left(state, 'bread'), left(state, 'cheese')]).toEqual([5, 5]);
    assemble(state);
    finish(state);
    expect(state.characters[0]!.carrying).toMatchObject({ stepsDone: 2, costMinor: 2400 });
    state = reload(state);
    go(state, 'stove');
    expect([left(state, 'bread'), left(state, 'cheese')]).toEqual([5, 5]);
    expect(state.stations.stove!.food.costMinor).toBe(2400);
  });

  it('cooks the last portion, then rejects the station after it burns or is thrown away', () => {
    let state = waiting('fried-eggs');
    setStock(state, 1, 'eggs', 'butter');
    collect(state);
    go(state, 'stove');
    expect([left(state, 'eggs'), left(state, 'butter')]).toEqual([0, 0]);
    state.tick += 300;
    state = reload(state);
    expect(go(state, 'stove')).toContainEqual(expect.objectContaining({ type: 'DISH_DISCARDED' }));
    expect(pickup(state)).toMatchObject({ accepted: false, reason: 'no-stock' });
    expect(state.stations.stove).toBeNull();
    expect(state.orders).toHaveLength(1);

    const toast = waiting('toast');
    setStock(toast, 1, 'bread', 'cheese');
    collect(toast);
    assemble(toast);
    finish(toast);
    binLoad(toast);
    // The plate is still in his hands.
    delete toast.characters[0]!.load;
    takeWares(toast);
    expect(pickup(toast)).toMatchObject({ accepted: false, reason: 'no-stock' });
  });

  it('cooks the first order the stock still allows', () => {
    const state = waiting('fried-eggs', 'tea');
    setStock(state, 0, 'eggs');
    collect(state, 'tea-corner');
    go(state, 'stove');
    expect(state.stations.stove!.food).toMatchObject({ dishId: 'tea', costMinor: 600 });
  });

  it('gives a guest another dish when the stock of the others is reserved', () => {
    const state = waiting('fried-eggs');
    setStock(state, 1, 'eggs', 'butter', 'tea', 'water');
    setStock(state, 0, 'bread');
    ordering(state, 'table-2');
    expect(go(state, 'table-2', 'hero-2')).toContainEqual(expect.objectContaining({ type: 'ORDER_TAKEN' }));
    expect(state.orders.at(-1)).toMatchObject({ dishId: 'tea', priceMinor: 3000 });
  });

  it('sends a guest away with stockout when nothing they can afford can be made', () => {
    const state = waiting('tea');
    setStock(state, 1, 'tea');
    setStock(state, 0, 'bread');
    ordering(state, 'table-2', 6000);
    expect(go(state, 'table-2', 'hero-2')).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-8', reason: 'stockout' });
    expect(state.orders).toHaveLength(1);
    expect(state.guests.at(-1)?.substituted).toBe(true);
    expect(reload(state).guests.at(-1)).toMatchObject({ phase: 'leaving', tableId: null });
  });

  it('accepts an order that spare food already covers, without any stock', () => {
    const state = createGameState(1);
    setStock(state, 0, 'tea', 'water', 'bread', 'cheese', 'eggs', 'butter');
    state.pass = [plated(100, 'toast')];
    takeWares(state);
    ordering(state, 'table-1');
    go(state, 'table-1', 'hero-2');
    expect(state.orders).toMatchObject([{ dishId: 'toast' }]);
  });
});

describe('buying stock', () => {
  const night = () => {
    const state = createGameState(1);
    state.phase = 'night';
    return state;
  };
  const buy = (state: GameState, lines: BasketLine[], controller = pause) => dispatch(state, controller, { type: 'BUY_STOCK', supplierId: 'market', lines });
  const basket: BasketLine[] = [{ ingredientId: 'eggs', count: 2 }, { ingredientId: 'butter', count: 99 }];

  it('adds a batch and a ledger entry for each line of the basket', () => {
    const state = night();
    expect(buy(state, basket)).toMatchObject({ accepted: true, events: [{ type: 'STOCK_BOUGHT', totalMinor: 63_000 }] });
    expect(state.cashMinor).toBe(27_000);
    expect(state.batches.slice(-2)).toEqual([
      { id: 'buy-1-1', ingredientId: 'eggs', count: 2, unitCostMinor: 1800, expiresDay: 8 },
      { id: 'buy-1-2', ingredientId: 'butter', count: 99, unitCostMinor: 600, expiresDay: 11 },
    ]);
    expect(state.ledger.entries.map(({ kind, amountMinor, entityId }) => [kind, amountMinor, entityId]))
      .toEqual([['purchase', 3600, 'buy-1-1'], ['purchase', 59_400, 'buy-1-2']]);
    // A second basket the same night gets IDs of its own.
    buy(state, [{ ingredientId: 'eggs', count: 1 }]);
    expect(state.batches.at(-1)!.id).toBe('buy-1-3');
    reload(state);
  });

  it('offers the nine new ingredients at their specified prices without adding opening stock', () => {
    const state = night();
    const costs = { tomato: 1200, cucumber: 900, oil: 500, pasta: 1800, carrot: 700, potato: 800, broth: 1300, flour: 400, milk: 400 } as const;
    expect(state.batches).toHaveLength(6);
    for (const [id, cost] of Object.entries(costs)) {
      expect(ingredients.find(ingredient => ingredient.id === id)?.unitCostMinor).toBe(cost);
      expect(state.batches.some(batch => batch.ingredientId === id)).toBe(false);
    }
    const lines = (Object.keys(costs) as (keyof typeof costs)[]).map(ingredientId => ({ ingredientId, count: 1 }));
    expect(buy(state, lines)).toMatchObject({ accepted: true, events: [{ type: 'STOCK_BOUGHT', totalMinor: 8000 }] });
    expect(reload(state).batches.slice(-9).map(({ ingredientId, unitCostMinor }) => [ingredientId, unitCostMinor])).toEqual(Object.entries(costs));
  });

  it('spends the whole till', () => {
    const state = night();
    state.cashMinor = state.ledger.openingMinor = 3600;
    expect(buy(state, [basket[0]!]).accepted).toBe(true);
    expect(state.cashMinor).toBe(0);
  });

  it('uses old batches before new ones, each at its own price', () => {
    const state = night();
    for (const batch of state.batches) if (batch.ingredientId === 'eggs') Object.assign(batch, { count: 1, unitCostMinor: 1500 });
    buy(state, [{ ingredientId: 'eggs', count: 2 }]);
    expect(consumeIngredients(state.batches, ['eggs', 'eggs'])).toBe(1500 + 1800);
    expect(consumeIngredients(state.batches, ['eggs'])).toBe(1800);
    expect(consumeIngredients(state.batches, ['eggs'])).toBeNull();
  });

  it('takes 5% off a D07 line of ten but not of nine, and keeps each batch at what it cost', () => {
    const state = night();
    state.skills = ['D06', 'D07'];
    for (const batch of state.batches) if (batch.ingredientId === 'eggs') batch.count = 1;
    expect(buy(state, [{ ingredientId: 'bread', count: 9 }, { ingredientId: 'eggs', count: 10 }]))
      .toMatchObject({ accepted: true, events: [{ type: 'STOCK_BOUGHT', totalMinor: 6300 + 17_100 }] });
    expect(state.cashMinor).toBe(90_000 - 23_400);
    const restored = reload(state);
    expect(restored.batches.slice(-2).map(({ count, unitCostMinor }) => [count, unitCostMinor])).toEqual([[9, 700], [10, 1710]]);
    expect(consumeIngredients(restored.batches, ['eggs'])).toBe(1800);
    expect(consumeIngredients(restored.batches, ['eggs'])).toBe(1710);
  });

  it('counts D07 by each purchase and affords a basket at its discounted price', () => {
    const state = night();
    state.skills = ['D06', 'D07'];
    state.cashMinor = state.ledger.openingMinor = 17_100;
    expect(buy(state, [{ ingredientId: 'eggs', count: 5 }]).accepted).toBe(true);
    expect(state.batches.at(-1)!.unitCostMinor).toBe(1800);
    state.cashMinor = state.ledger.openingMinor = 26_100;
    expect(buy(state, [{ ingredientId: 'eggs', count: 10 }]).accepted).toBe(true);
    expect(state.cashMinor).toBe(9000);
  });

  const rejections: [string, BasketLine[]][] = [
    ['empty-basket', []],
    ['bad-basket', [{ ingredientId: 'eggs', count: 0 }]],
    ['bad-basket', [{ ingredientId: 'tea', count: 1 }, { ingredientId: 'eggs', count: 100 }]],
    ['bad-basket', [{ ingredientId: 'eggs', count: 1.5 }]],
    ['bad-basket', [{ ingredientId: 'eggs', count: 1 }, { ingredientId: 'eggs', count: 1 }]],
    ['bad-basket', [{ ingredientId: 'unknown' as 'eggs', count: 1 }]],
    // Each line alone is affordable.
    ['not-enough-money', [{ ingredientId: 'eggs', count: 30 }, { ingredientId: 'cheese', count: 40 }]],
  ];
  it.each(rejections)('refuses with %s and changes nothing: %j', (reason, lines) => {
    const state = night();
    const before = structuredClone(state);
    expect(buy(state, lines)).toMatchObject({ accepted: false, reason });
    expect(state).toStrictEqual(before);
  });

  it.each(['morning', 'service', 'closing', 'evening'] as const)('refuses in the %s', phase => {
    const state = night();
    state.phase = phase;
    const before = structuredClone(state);
    expect(buy(state, basket)).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    expect(state).toStrictEqual(before);
  });

  it('refuses while paused', () => {
    const state = night();
    const paused = createPauseController();
    dispatch(state, paused, { type: 'PAUSE' });
    const before = structuredClone(state);
    expect(buy(state, basket, paused)).toMatchObject({ accepted: false, reason: 'paused' });
    expect(state).toStrictEqual(before);
  });
});

describe('unavailable dishes', () => {
  it('reports the missing first choice, charges a quarter of full patience once, and offers another', () => {
    const state = createGameState(1);
    state.menu = ['tea', 'toast'];
    setStock(state, 0, 'bread');
    ordering(state, 'table-1', 7000);
    const guest = state.guests[0]!;
    const before = guest.patience;
    const events = go(state, 'table-1', 'hero-2');
    expect(events).toContainEqual({ type: 'DISH_UNAVAILABLE', guestId: guest.id, dishId: 'toast' });
    expect(state.orders[0]?.dishId).toBe('tea');
    // Walk time also costs patience; compare to the state at arrival in a direct invocation below.
    expect(guest.substituted).toBe(true);
    expect(guest.patience).toBeLessThanOrEqual(before - 675);
    expect(reload(state).guests[0]?.substituted).toBe(true);
  });

  it('takes the disappointment penalty once even if the same guest is asked again', async () => {
    const { useTarget } = await import('../../src/core/orders');
    const state = createGameState(1);
    state.menu = ['toast'];
    setStock(state, 0, 'bread');
    ordering(state, 'table-1');
    const guest = state.guests[0]!;
    const hero = state.characters[1]!;
    expect(useTarget(state, hero, 'table-1')).toContainEqual({ type: 'DISH_UNAVAILABLE', guestId: guest.id, dishId: 'toast' });
    expect(guest.patience).toBe(2025);
    expect(guest.phase).toBe('leaving');
    guest.phase = 'ordering'; guest.tableId = 'table-1';
    expect(useTarget(state, hero, 'table-1')).toContainEqual({ type: 'GUEST_LEFT', guestId: guest.id, reason: 'stockout' });
    expect(guest.patience).toBe(2025);
    expect(state.orders).toHaveLength(0);
  });
});

/** Hero 1 at the counter with the toast paid for. */
function begin(state: GameState): GameState {
  collect(state);
  expect(assemble(state).accepted).toBe(true);
  while (state.characters[0]!.task!.stage === 'walking') step(state, pause);
  return state;
}
/** One toast's worth of stock left, and one guest waiting for it. */
function lastToast(...others: string[]): GameState {
  const state = waiting('toast', ...others);
  setStock(state, 1, 'bread', 'cheese');
  return state;
}
const refuse = (state: GameState, index = 0) =>
  expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: state.orders[index]!.id }).accepted).toBe(true);
const cancel = (state: GameState) => expect(dispatch(state, pause, { type: 'CANCEL_TASK', characterId: 'hero-1' }).accepted).toBe(true);
const nextSteps = (state: GameState) => orderTickets(state).map(({ id, next }) => [id, next]);

describe('a dish paid for at pickup', () => {
  it('keeps its ingredients after the guest has left', () => {
    const state = begin(lastToast());
    refuse(state);
    expect(reservedIngredients(state)).toEqual([]);
    expect([left(state, 'bread'), left(state, 'cheese')]).toEqual([0, 0]);
  });

  it('lets a new order claim the work without counting it twice, and only one order', () => {
    const state = begin(lastToast());
    refuse(state);
    state.menu = ['toast'];
    ordering(state, 'table-2');
    go(state, 'table-2', 'hero-2');
    expect(state.orders).toMatchObject([{ guestId: 'g1-8', dishId: 'toast' }]);
    expect(reservedIngredients(state)).toEqual([]);
    expect(nextSteps(state)).toEqual([['g1-8', 'Зібрати на стільниці']]);
    // The work is spoken for now, so the next guest finds nothing.
    ordering(state, 'table-1');
    expect(go(state, 'table-1', 'hero-2')).toContainEqual(expect.objectContaining({ type: 'DISH_UNAVAILABLE', dishId: 'toast' }));
    expect(state.orders).toHaveLength(1);
  });

  it('follows the order put first, with the same stock spoken for', () => {
    const state = begin(lastToast('toast'));
    const [first, second] = state.orders.map(({ id }) => id);
    expect(nextSteps(state)).toEqual([[first, 'Зібрати на стільниці'], [second, 'Немає продуктів']]);
    expect(dispatch(state, pause, { type: 'PRIORITIZE_ORDER', orderId: second! }).accepted).toBe(true);
    expect(nextSteps(state)).toEqual([[second, 'Зібрати на стільниці'], [first, 'Немає продуктів']]);
    expect(orderTickets(state).map(ticket => ticket.state)).toEqual(['cooking', 'waiting']);
    expect([left(state, 'bread'), left(state, 'cheese')]).toEqual([0, 0]);
  });

  it('keeps the tray when the work is cancelled', () => {
    const state = begin(lastToast());
    refuse(state);
    cancel(state);
    expect(reservedIngredients(state)).toEqual([]);
    state.menu = ['toast'];
    ordering(state, 'table-2');
    go(state, 'table-2', 'hero-2');
    expect(state.orders).toMatchObject([{ guestId: 'g1-8', dishId: 'toast' }]);
  });

  it('holds nothing while the cook is only on the way', () => {
    const state = lastToast();
    pickup(state);
    expect(state.characters[0]!.task).toMatchObject({ stage: 'walking' });
    refuse(state);
    expect(reservedIngredients(state)).toEqual([]);
  });

  it('is finished after a reload with one charge, from the oldest batch', () => {
    let state = waiting('toast');
    setStock(state, 0, 'bread', 'cheese');
    setStock(state, 1, 'butter');
    state.batches.push({ id: 'old', ingredientId: 'bread', count: 1, unitCostMinor: 650, expiresDay: 2 }, { id: 'new', ingredientId: 'bread', count: 1, unitCostMinor: 900, expiresDay: 2 },
      { id: 'cheese', ingredientId: 'cheese', count: 1, unitCostMinor: 1100, expiresDay: 7 });
    begin(state);
    refuse(state);
    state = reload(state);
    finish(state);
    expect(state.characters[0]!.carrying).toMatchObject({ dishId: 'toast', costMinor: 2350 });
    expect(state.batches.slice(-3).map(({ count }) => count)).toEqual([0, 1, 0]);
    expect(reservedIngredients(state)).toEqual([]);
    state = reload(state);
    go(state, 'stove');
    expect(left(state, 'bread')).toBe(1);
    expect(state.stations.stove!.food.costMinor).toBe(2350);
  });

  describe('and a stove recipe that needs the same bread', () => {
    // A shared last loaf for both recipes.
    const eggs = findDish('fried-eggs')!;
    const usual = eggs.ingredients;
    beforeEach(() => { Object.assign(eggs, { ingredients: ['eggs', 'bread'] }); });
    afterEach(() => { Object.assign(eggs, { ingredients: usual }); });

    it.each([false, true])('keeps the paid bread even after cancelling assembly, toast refused: %s', refused => {
      const state = begin(lastToast('fried-eggs'));
      if (refused) refuse(state);
      expect(nextSteps(state).at(-1)![1]).toBe('Немає продуктів');
      cancel(state);
      expect(left(state, 'bread')).toBe(0);
      expect(state.characters[0]!.carrying?.dishId).toBe('toast');
      expect(pickup(state)).toMatchObject({ accepted: false, reason: 'hands-full' });
      go(state, 'shelf');
      expect(pickup(state)).toMatchObject({ accepted: false, reason: 'no-stock' });
    });

    it('also protects the paid bread from the purchased second burner', () => {
      const state = begin(lastToast('fried-eggs'));
      state.items.push('second-burner');
      refuse(state);
      cancel(state);
      go(state, 'shelf');
      expect(walk(state, 'stove2')).toMatchObject({ accepted: false, reason: 'take-first' });
      expect(pickup(state)).toMatchObject({ accepted: false, reason: 'no-stock' });
      expect(left(state, 'bread')).toBe(0);
    });

    it('is not offered to a new guest', () => {
      const state = begin(lastToast());
      refuse(state);
      state.menu = ['fried-eggs'];
      ordering(state, 'table-2');
      expect(go(state, 'table-2', 'hero-2')).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-8', reason: 'stockout' });
      expect(state.orders).toEqual([]);
    });
  });
});

it('does not let an order for salad use what is being cut for another', () => {
  const state = waiting('salad', 'salad');
  state.day = 2;
  for (const ingredientId of ['tomato', 'cucumber', 'oil'] as const) state.batches.push({ id: ingredientId, ingredientId, count: 1, unitCostMinor: 100, expiresDay: expiryOf(ingredientId, 0) });
  collect(state);
  state.characters[0]!.task = { operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: 'salad' };
  expect(orderTickets(state).map(({ state, next }) => [state, next])).toEqual([['cooking', 'Нарізати на дошці'], ['waiting', 'Немає продуктів']]);
});

describe('portions the stock covers', () => {
  const stock = (counts: Partial<Record<(typeof ingredients)[number]['id'], number>>) =>
    Object.entries(counts).map(([ingredientId, count]) => ({ id: ingredientId, ingredientId: ingredientId as (typeof ingredients)[number]['id'], count: count!, unitCostMinor: 100, expiresDay: null }));
  const recipes = (...ids: string[]) => ids.map(id => findDish(id)!.ingredients);

  it('spends a shared unit once, however many dishes could use it', () => {
    const batches = stock({ bread: 5, cheese: 5, tomato: 5 });
    expect(coveredPortions(batches, recipes('toast', 'hot-sandwich'), 6)).toBe(5);
    expect(batches.map(batch => batch.count)).toEqual([5, 5, 5]);
  });

  it('finds the best mix, not the first dish that fits', () => {
    const batches = stock({ bread: 1, cheese: 1 });
    expect(coveredPortions(batches, [['bread', 'cheese'], ['bread'], ['cheese']], 6)).toBe(2);
    expect(coveredPortions(batches, [['bread', 'bread']], 6)).toBe(0);
  });

  it('adds up batches and dishes, and stops at the limit', () => {
    const batches = [...stock({ tea: 2, water: 9, eggs: 3, butter: 3 }), ...stock({ tea: 1 })];
    expect(coveredPortions(batches, recipes('tea', 'fried-eggs'), 9)).toBe(6);
    expect(coveredPortions(batches, recipes('tea', 'fried-eggs'), 4)).toBe(4);
    expect(coveredPortions([], recipes('tea'), 6)).toBe(0);
  });
});
