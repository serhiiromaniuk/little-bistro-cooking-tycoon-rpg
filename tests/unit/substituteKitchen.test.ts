// F06 in play (TR §3.3 «T29 substitutes»): who gets which unit, what it costs and what is saved.
import { describe, expect, it } from 'vitest';
import { ingredients, type IngredientId } from '../../src/content/ingredients';
import { COOK_WAIT_TICKS } from '../../src/content/staff';
import { assistantPrepCount } from '../../src/core/assistantPrep';
import { writeBoard } from '../../src/core/board';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { menuPortions } from '../../src/core/day';
import { orderTickets, reservedIngredients, serveAtTable } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { prepQuote, qualityOf } from '../../src/core/recipes';
import { createGameState, type GameState } from '../../src/core/state';
import { expiryOf, removeExpired, type Batch } from '../../src/core/stock';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated } from './waiting';

const pause = createPauseController();
const send = (state: GameState, command: Command) => dispatch(state, pause, command);
const price = (id: IngredientId) => ingredients.find(item => item.id === id)!.unitCostMinor;
/** Bought on the night before Day 2 unless it says otherwise. */
const batch = (ingredientId: IngredientId, count: number, expiresDay = expiryOf(ingredientId, 1)): Batch =>
  ({ id: `test-${ingredientId}`, ingredientId, count, unitCostMinor: price(ingredientId), expiresDay });
const units = (state: GameState) => Object.fromEntries(state.batches.filter(({ count }) => count).map(({ ingredientId, count }) => [ingredientId, count]));
const hero = (state: GameState) => state.characters[0]!;
const swaps = (state: GameState) => orderTickets(state).map(({ swapped }) => swapped ?? []);
const cogs = (state: GameState) => state.ledger.entries.filter(entry => entry.kind === 'cogs').reduce((sum, entry) => sum + entry.amountMinor, 0);

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw new Error(`rejected: ${result.reason}`);
  expect(result.snapshot.state).toStrictEqual(state);
  return result.snapshot.state;
}
const loads = (state: GameState) => readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).ok;

function until(state: GameState, done: () => boolean) {
  for (let i = 0; !done(); i++) {
    expect(i).toBeLessThan(3000);
    step(state, pause);
  }
}

/** A day in service with F06, these orders and only this stock. */
function service(dishIds: string[], batches: Batch[], skills = ['F05', 'F06']): GameState {
  const state = awaitEggs(createGameState(1), dishIds.length);
  state.orders.forEach((order, i) => { order.dishId = dishIds[i]!; });
  Object.assign(state, { day: 2, phase: 'service', skills, batches, menu: [...new Set(dishIds)] });
  state.guests.forEach((guest, i) => { guest.id = state.orders[i]!.id = state.orders[i]!.guestId = `g2-${i + 1}`; });
  return state;
}

/** The dish off the stove and plated by hand of the test, ready for the table. */
function finish(state: GameState) {
  const food = hero(state).carrying!;
  Object.assign(food, { stepsDone: 3, worked: 210, platedTick: state.tick });
  state.wares.plate.clean -= 1;
}

function collect(state: GameState) {
  expect(send(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' })).toMatchObject({ accepted: true });
  until(state, () => !hero(state).task);
}

describe('competing orders', () => {
  const eggs = () => service(['fried-eggs', 'fried-eggs'], [batch('eggs', 2), batch('butter', 1), batch('oil', 1)]);

  it('gives the original to the first ticket and the substitute to the next', () => {
    const state = eggs();
    expect(swaps(state)).toEqual([[], ['butter']]);
    expect(reservedIngredients(state)).toEqual(['eggs', 'butter', 'eggs', 'oil']);
    // Without the skill the second order has nothing.
    state.skills = ['F05'];
    expect(orderTickets(state).map(({ next }) => next)).toEqual(['Взяти продукти', 'Немає продуктів']);
  });

  it('holds no substitute for a dish that still cannot be made', () => {
    const state = service(['pancakes', 'salad'], [batch('flour', 1), batch('eggs', 1), batch('oil', 1), batch('tomato', 1), batch('cucumber', 1)]);
    state.items = ['breakfast-book'];
    // No milk and no cream, so the oil is not put by for the butter and stays for the salad.
    expect(swaps(state)).toEqual([[], []]);
    expect(orderTickets(state).map(({ next }) => next)).toEqual(['Немає продуктів', 'Взяти продукти']);
  });

  it('uses each unit once and books its real cost and quality', () => {
    const state = eggs();
    for (const [i, fat] of (['butter', 'oil'] as const).entries()) {
      collect(state);
      expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' })).toMatchObject({ accepted: true });
      until(state, () => !!state.stations.stove);
      const food = state.stations.stove!.food;
      expect(food.costMinor).toBe(price('eggs') + price(fat));
      expect(food.swapped).toEqual(i ? ['butter'] : undefined);
      reload(state);
      until(state, () => state.tick >= state.stations.stove!.startTick + 130);
      expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' })).toMatchObject({ accepted: true });
      until(state, () => !state.stations.stove);
      finish(state);
      const plain = qualityOf({ ...hero(state).carrying!, swapped: undefined }, state.tick);
      expect(serveAtTable(state, hero(state), state.guests[i]!.tableId!)).not.toEqual([]);
      expect(state.guests[i]!.quality).toBe(plain - (i ? 5 : 0));
    }
    expect(units(state)).toEqual({});
    expect(cogs(state)).toBe(2 * price('eggs') + price('butter') + price('oil'));
  });

  it('takes the loss off a quality that mastery had filled up', () => {
    expect(qualityOf({ ...plated(), boosted: 210 }, 0, 10)).toBe(100);
    expect(qualityOf({ ...plated(), boosted: 210, swapped: ['butter'] }, 0, 10)).toBe(95);
  });
});

describe('work in progress', () => {
  const pancakes = () => Object.assign(service(['pancakes', 'pancakes'], [batch('flour', 2), batch('eggs', 2), batch('milk', 1), batch('cream', 1), batch('butter', 1), batch('oil', 1)]),
    { items: ['breakfast-book'] });
  const mix = (state: GameState) => send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'mix' });

  it('holds its units, consumes nothing when cancelled and survives a reload', () => {
    const state = pancakes();
    collect(state);
    expect(mix(state)).toMatchObject({ accepted: true });
    until(state, () => hero(state).task!.stage === 'working');
    const before = units(state);
    expect(reservedIngredients(state)).toEqual(['flour', 'eggs', 'cream', 'oil']);
    expect(swaps(state)).toEqual([[], ['milk', 'butter']]);
    reload(state);
    expect(send(state, { type: 'CANCEL_TASK', characterId: 'hero-1' })).toMatchObject({ accepted: true });
    expect([units(state), swaps(state)]).toEqual([before, [[], ['milk', 'butter']]]);
    expect(mix(state)).toMatchObject({ accepted: true });
    until(state, () => !hero(state).task);
    expect(hero(state).carrying).toMatchObject({ costMinor: price('flour') + price('eggs') + price('milk') + price('butter') });
    expect(units(state)).toEqual({ flour: 1, eggs: 1, cream: 1, oil: 1 });
    reload(state);
  });

  it('gives a hired cook the substitute and keeps the original for whoever is ahead', () => {
    const state = service(['toast', 'toast'], [batch('bread', 2), batch('butter', 2), batch('cheese', 1), batch('mozzarella', 1)]);
    state.phase = 'night';
    state.skills.push('F07', 'F09', 'F10');
    state.wroteOff = true;
    expect(send(state, { type: 'HIRE_WORKER', workerId: 'cook-1' })).not.toMatchObject({ accepted: false });
    state.phase = 'service';
    const cook = state.staff[0]!;
    until(state, () => cook.task?.stage === 'working' && cook.task.operationId === 'assemble');
    expect(swaps(state)).toEqual([[], ['cheese']]);
    reload(state);
    until(state, () => cook.carrying?.stepsDone === 2);
    // The cook was alone at it, so the only cheese went to the first toast.
    expect(cook.carrying!.swapped).toBeUndefined();
    until(state, () => cook.carrying?.swapped !== undefined);
    expect(cook.carrying).toMatchObject({ byStaff: true, swapped: ['cheese'], costMinor: price('bread') + price('butter') + price('mozzarella') });
    expect(units(state)).toEqual({});
  });

  it('shares scarce units between a hero and a cook at once', () => {
    const state = service(['fried-eggs', 'toast'], [batch('eggs', 1), batch('butter', 2), batch('bread', 1), batch('mozzarella', 1)]);
    state.staff = [{ id: 'cook-1', works: true, xp: 0, level: 1, jobs: ['cook'], cell: { x: 3, y: 4 }, walk: null, carrying: null,
      task: { operationId: 'assemble', targetId: 'counter', stage: 'working', progress: 0, dishId: 'toast' } }];
    expect(swaps(state)).toEqual([[], ['cheese']]);
    expect(reservedIngredients(state)).toEqual(['eggs', 'butter', 'bread', 'butter', 'mozzarella']);
  });

  it('keeps two paid trays when the last fat leaves stock', () => {
    const state = service(['salad', 'pancakes'], [
      batch('tomato', 1), batch('cucumber', 1), batch('flour', 1), batch('eggs', 1),
      batch('milk', 1), batch('butter', 1), batch('oil', 1),
    ]);
    state.skills.push('F07', 'F09', 'F10');
    state.wroteOff = true;
    state.items = ['breakfast-book'];
    state.training.taught = ['pancakes'];
    state.phase = 'night';
    send(state, { type: 'HIRE_WORKER', workerId: 'cook-1' });
    state.phase = 'service';
    // Long enough for Ostap to begin beside a busy Lev.
    state.tick = COOK_WAIT_TICKS;
    collect(state);
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' });
    until(state, () => hero(state).task?.stage === 'working' && state.staff[0]!.task?.stage === 'working');
    reload(state);
    expect(state.batches.find(b => b.ingredientId === 'butter')!.count).toBe(0);
    expect(loads(state)).toBe(true);
  });

  it('has the assistant cut from originals only', () => {
    const state = service([], [batch('tomato', 3), batch('cucumber', 3), batch('butter', 3)]);
    Object.assign(state, { items: ['containers'], menu: ['salad'] });
    expect(assistantPrepCount(state, 'salad', 3)).toBe(0);
    state.batches.push(batch('oil', 2));
    expect(assistantPrepCount(state, 'salad', 3)).toBe(2);
  });
});

describe('cutting ahead', () => {
  function board(): GameState {
    const state = service([], [batch('tomato', 3, 15), batch('cucumber', 3, 15), batch('oil', 1), batch('butter', 2, 12)]);
    Object.assign(state, { day: 12, items: ['containers'], menu: ['salad'], skills: ['F05', 'F06', 'F07'], wroteOff: true });
    return state;
  }

  it('quotes the swaps, keeps them by portion and expires with the substitute', () => {
    const state = board(), before = structuredClone(state);
    const quote = prepQuote(state, hero(state), 'salad', 3);
    const salad = price('tomato') + price('cucumber');
    expect(quote).toEqual({ rejection: null, costMinor: 3 * salad + price('oil') + 2 * price('butter'), lastDay: 12, swapped: [[], ['oil'], ['oil']] });
    expect(state).toStrictEqual(before);
    expect(send(state, { type: 'PREP', characterId: 'hero-1', dishId: 'salad', portions: 3 })).toMatchObject({ accepted: true });
    until(state, () => !hero(state).task);
    expect(units(state)).toEqual({});
    expect(state.preps).toMatchObject([{ swapped: [[], ['oil'], ['oil']], lastDay: 12 }]);
    const saved = reload(state);
    // The first portion is plain, the next one carries its swap out of the containers.
    for (const swapped of [undefined, ['oil']]) {
      expect(send(saved, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' })).toMatchObject({ accepted: false });
      saved.orders = [];
      saved.guests = [];
      saved.wares.plate.clean = 6;
      hero(saved).carrying = null;
      awaitEggs(saved).orders[0]!.dishId = 'salad';
      expect(swaps(saved)).toEqual([swapped ?? []]);
      expect(send(saved, { type: 'WALK', characterId: 'hero-1', targetId: 'shelf' })).toMatchObject({ accepted: true });
      until(saved, () => !hero(saved).walk);
      expect(send(saved, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' })).toMatchObject({ accepted: true });
      until(saved, () => !hero(saved).task);
      expect(hero(saved).carrying!.swapped).toEqual(swapped);
    }
    saved.day = 13;
    expect(removeExpired(saved)).toBe(salad + price('butter'));
    expect(saved.preps).toEqual([]);
  });

  it('writes off an expired substitute, after which nothing can be made with it', () => {
    const state = board();
    state.batches = state.batches.filter(({ ingredientId }) => ingredientId !== 'oil');
    state.day = 13;
    removeExpired(state);
    expect(prepQuote(state, hero(state), 'salad', 1)).toMatchObject({ rejection: 'no-stock', costMinor: null, swapped: [] });
  });
});

describe('estimates, the board and saves', () => {
  it('counts substitutes among the portions for tomorrow and on the board only with F06', () => {
    const state = service([], [batch('eggs', 2), batch('butter', 1), batch('oil', 1)]);
    Object.assign(state, { menu: ['fried-eggs'], items: ['chalkboard'] });
    expect(menuPortions(state)).toBe(2);
    writeBoard(state);
    expect(state.stopList).toEqual([]);
    state.batches[1]!.count = 0;
    state.skills = ['F05'];
    expect(menuPortions(state)).toBe(0);
    writeBoard(state);
    expect(state.stopList).toEqual(['fried-eggs']);
  });

  it('loads a toast being assembled with mozzarella only with F06', () => {
    const state = service(['toast'], [batch('bread', 1), batch('butter', 1), batch('mozzarella', 1)]);
    collect(state);
    expect(send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' })).toMatchObject({ accepted: true });
    until(state, () => hero(state).task!.stage === 'working');
    reload(state);
    state.skills = ['F05'];
    expect(loads(state)).toBe(true);
    expect(hero(state).carrying?.swapped).toEqual(['cheese']);
  });

  it('rejects swaps a recipe cannot have', () => {
    const state = service(['fried-eggs'], [batch('eggs', 1), batch('oil', 1)]);
    state.pass = [{ ...plated(), swapped: ['butter'] }];
    state.wares.plate.clean -= 1;
    expect(loads(state)).toBe(true);
    for (const swapped of [[], ['eggs'], ['cheese'], ['butter', 'butter'], 'butter']) {
      state.pass[0]!.swapped = swapped as IngredientId[];
      expect(loads(state)).toBe(false);
    }
    state.pass = [];
    state.wares.plate.clean += 1;
    Object.assign(state, { items: ['containers'], skills: ['F05', 'F06', 'F07'], wroteOff: true });
    state.preps = [{ id: 'p', dishId: 'salad', costsMinor: [100, 100], swapped: [[], ['oil']], boosted: 0, worked: 240, lastDay: 2 }];
    expect(loads(state)).toBe(true);
    state.preps[0]!.swapped = [[], []];
    expect(loads(state)).toBe(false);
    state.preps[0]!.swapped = [['oil']];
    expect(loads(state)).toBe(false);
  });
});
