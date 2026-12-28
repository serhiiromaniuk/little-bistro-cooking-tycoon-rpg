import { describe, expect, it } from 'vitest';
import { assistantPrepCount } from '../../src/core/assistantPrep';
import { createGameState } from '../../src/core/state';
import { waitingLine } from '../../src/core/orders';
import { awaitEggs } from './waiting';

function setup() {
  const state = createGameState(1);
  state.items = ['containers'];
  state.menu = ['salad', 'pasta'];
  state.batches = (['tomato', 'cucumber', 'oil', 'pasta'] as const).map(ingredientId => ({ id: ingredientId, ingredientId, count: 5, unitCostMinor: 1, expiresDay: null }));
  return state;
}

describe('assistant preparation planning', () => {
  it('respects the target, all container contents and available ingredients without changing state', () => {
    const state = setup();
    state.preps = [{ id: 'one', dishId: 'salad', costsMinor: [1, 1], worked: 1, boosted: 0, lastDay: 2 },
      { id: 'two', dishId: 'pasta', costsMinor: [1, 1, 1], worked: 1, boosted: 0, lastDay: 2 }];
    const before = structuredClone(state);
    expect(assistantPrepCount(state, 'salad', 5)).toBe(1);
    expect(assistantPrepCount(state, 'salad', 2)).toBe(0);
    state.preps[1]!.costsMinor.push(1);
    expect(assistantPrepCount(state, 'salad', 5)).toBe(0);
    state.preps[1]!.costsMinor.pop();
    expect(state).toEqual(before);
  });

  it('keeps shared stock for waiting orders, including orders of the chosen dish', () => {
    const state = setup();
    awaitEggs(state).orders.at(-1)!.dishId = 'pasta';
    expect(assistantPrepCount(state, 'salad', 6)).toBe(4);
    state.orders[0]!.dishId = 'salad';
    expect(assistantPrepCount(state, 'salad', 6)).toBe(4);
    state.batches.find(batch => batch.ingredientId === 'tomato')!.count = 1;
    expect(assistantPrepCount(state, 'salad', 6)).toBe(0);
  });

  it('refuses invalid choices and requires containers', () => {
    const state = setup();
    expect(assistantPrepCount(state, 'tea', 2)).toBe(0);
    expect(assistantPrepCount(state, 'salad', 1.5)).toBe(0);
    expect(assistantPrepCount(state, 'salad', 0)).toBe(0);
    state.items = [];
    expect(assistantPrepCount(state, 'salad', 2)).toBe(0);
  });
});

it('says why the helper stands with a tray while the board is taken', () => {
  const state = setup();
  state.phase = 'service';
  const worker = { works: true, xp: 0, level: 1, walk: null };
  state.staff.push({ ...worker, id: 'assistant-1', jobs: ['chop', 'wash'], cell: { x: 3, y: 5 }, task: null,
    carrying: { dishId: 'salad', stepsDone: 1, boosted: 0, worked: 0, doneness: null, platedTick: null, costMinor: 2, prep: { costsMinor: [2], swapped: [[]], lastDay: 2 } } });
  expect(waitingLine(state)).toBeNull();
  state.staff.push({ ...worker, id: 'cook-1', jobs: ['cook'], cell: { x: 3, y: 4 }, carrying: null,
    task: { operationId: 'chop', targetId: 'cutting-board', stage: 'working', progress: 0 } });
  expect(waitingLine(state)).toBe('Оля чекає: дошка зайнята');
});
