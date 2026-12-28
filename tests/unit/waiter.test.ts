import { describe, expect, it } from 'vitest';
import { findWorker } from '../../src/content/staff';
import { advanceWalks } from '../../src/core/movement';
import { orderTickets, uncoveredOrders, useTarget } from '../../src/core/orders';
import { hireWorker, advanceStaff, setWorkerJobs } from '../../src/core/staff';
import { createGameState } from '../../src/core/state';
import { assignTask } from '../../src/core/tasks';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { waresInUse } from '../../src/core/wares';
import { closeBooks } from '../../src/core/ledger';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, takeWares } from './waiting';

function setup() {
  const state = createGameState(1);
  state.phase = 'night';
  expect(hireWorker(state, 'waiter-1')).toBe('skill-locked');
  state.skills = ['D03', 'D11'];
  expect(hireWorker(state, 'waiter-1')).toEqual([{ type: 'WORKER_HIRED', workerId: 'waiter-1' }]);
  state.phase = 'service';
  awaitEggs(state);
  state.orders = [];
  state.guests[0]!.phase = 'ordering';
  return state;
}
function arrive(state: ReturnType<typeof setup>) {
  for (let i = 0; i < 100 && state.staff[0]!.walk; i++) { advanceWalks(state); advanceStaff(state); }
}

describe('waiter taking orders', () => {
  it('hires with D11, takes an order without greeting and receives the wage', () => {
    const state = setup();
    advanceStaff(state);
    expect(state.staff[0]!.task).toMatchObject({ operationId: 'order', stage: 'walking' });
    arrive(state);
    expect(state.orders).toHaveLength(1);
    expect(state.guests[0]).toMatchObject({ phase: 'waiting-food', greeted: false });
    expect(findWorker('waiter-1')!.wageMinor).toBe(22000);
    closeBooks(state);
    expect(state.ledger.entries).toContainEqual(expect.objectContaining({ kind: 'wages', amountMinor: 22000, entityId: 'waiter-1' }));
  });
  it('rechecks on arrival when Mira orders first or the guest leaves', () => {
    for (const outcome of ['hero', 'leave'] as const) {
      const state = setup();
      advanceStaff(state);
      if (outcome === 'hero') useTarget(state, state.characters[1]!, 'table-1');
      else { state.guests[0]!.phase = 'leaving'; state.guests[0]!.tableId = null; }
      arrive(state);
      expect(state.orders).toHaveLength(outcome === 'hero' ? 1 : 0);
      expect(state.staff[0]!.task).toBeNull();
    }
  });
  it('resumes the walk after a save', () => {
    let state = setup();
    advanceStaff(state);
    const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    state = read.snapshot.state;
    arrive(state);
    expect(state.orders).toHaveLength(1);
  });
});

describe('waiter delivering food', () => {
  function ready() {
    const state = setup();
    state.guests[0]!.phase = 'waiting-food';
    state.orders = [{ id: state.guests[0]!.id, guestId: state.guests[0]!.id, dishId: 'fried-eggs', priceMinor: 7000 }];
    state.pass = [plated()];
    takeWares(state);
    return state;
  }
  function runUntil(state: ReturnType<typeof setup>, predicate: () => boolean) {
    for (let i = 0; i < 200 && !predicate(); i++) { advanceWalks(state); advanceStaff(state); }
    expect(predicate()).toBe(true);
  }
  it('chooses orders ahead of a ready delivery when configured', () => {
    const state = ready();
    awaitEggs(state);
    state.guests[1]!.phase = 'ordering';
    state.orders.pop();
    state.phase = 'night'; state.skills.push('D12');
    expect(setWorkerJobs(state, 'waiter-1', ['order', 'deliver'])).toMatchObject([{ type: 'JOBS_SET' }]);
    state.phase = 'service';
    advanceStaff(state);
    expect(state.staff[0]!.task?.operationId).toBe('order');
    arrive(state);
    expect(state.staff[0]!.xp).toBe(2);
    expect(state.guests[0]!.phase).toBe('eating');
  });
  it('delivers once, preserving coverage, food accounting and cooking mastery', () => {
    const state = ready();
    runUntil(state, () => !!state.staff[0]!.carrying);
    expect(uncoveredOrders(state)).toHaveLength(0);
    expect(orderTickets(state)[0]!.next).toBe('Подати гостю');
    expect(waresInUse(state).plate).toBe(1);
    runUntil(state, () => state.guests[0]!.phase === 'eating');
    expect(state.mastery['fried-eggs']).toBe(1);
    expect(state.ledger.entries.filter(e => e.kind === 'cogs')).toHaveLength(1);
    expect(waresInUse(state).plate).toBe(1);
  });
  it('rechecks the pass when Mira picks up the food first', () => {
    const state = ready();
    advanceStaff(state);
    useTarget(state, state.characters[1]!, 'pass');
    arrive(state);
    expect(state.staff[0]!.carrying).toBeNull();
    expect(state.characters[1]!.carrying).not.toBeNull();
    expect(state.guests[0]!.phase).toBe('waiting-food');
  });
  it('keeps the dish when Mira serves first or the guest leaves, then returns it to the pass', () => {
    for (const outcome of ['hero', 'leave'] as const) {
      const state = ready();
      runUntil(state, () => !!state.staff[0]!.carrying);
      if (outcome === 'hero') {
        state.characters[1]!.carrying = plated();
        takeWares(state);
        useTarget(state, state.characters[1]!, 'table-1');
      } else {
        state.guests[0]!.phase = 'leaving';
        state.guests[0]!.tableId = null;
        state.orders = [];
      }
      runUntil(state, () => state.pass.length === 1);
      expect(state.staff[0]!.carrying).toBeNull();
      expect(state.ledger.entries.filter(e => e.kind === 'cogs')).toHaveLength(outcome === 'hero' ? 1 : 0);
    }
  });
  it('keeps every save valid while Mira warns the guest he is bringing food to', () => {
    const state = ready();
    state.skills = ['D03', 'D04', 'D11'];
    runUntil(state, () => state.staff[0]!.task?.operationId === 'deliver');
    expect(assignTask(state, state.characters[1]!, 'warn', 'table-1')).toMatchObject([{ type: 'TASK_ASSIGNED' }]);
    expect(state.staff[0]!.task?.targetId).toBe(state.characters[1]!.task?.targetId);
    expect(readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).ok).toBe(true);
  });
  it('starts the queued job when Sofiia serves the guest before Mira can warn them', () => {
    const state = ready(), pause = createPauseController();
    state.skills = ['D03', 'D04', 'D11'];
    state.items.push('chalkboard');
    runUntil(state, () => state.staff[0]!.task?.operationId === 'deliver');
    expect(dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'warn', targetId: 'table-1' }).accepted).toBe(true);
    expect(dispatch(state, pause, { type: 'QUEUE_TASK', characterId: 'hero-2', operationId: 'board', targetId: 'entrance' }).accepted).toBe(true);
    let servedWhileWarning = false;
    for (let i = 0; i < 200 && state.guests[0]!.phase !== 'eating'; i++) {
      const warning = state.characters[1]!.task?.operationId === 'warn';
      step(state, pause);
      if ((state.guests[0]!.phase as string) === 'eating') servedWhileWarning = warning;
      expect(readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).ok).toBe(true);
    }
    expect(state.guests[0]!.phase).toBe('eating');
    expect(servedWhileWarning).toBe(true);
    expect(state.characters[1]!.task?.operationId).toBe('board');
    expect(state.characters[1]!.queued).toBeUndefined();
  });
  it('resumes both pickup and delivery walks after reload', () => {
    let state = ready();
    advanceStaff(state);
    const reload = () => {
      const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
      expect(read.ok).toBe(true);
      if (!read.ok) throw new Error('snapshot rejected');
      state = read.snapshot.state;
    };
    reload();
    runUntil(state, () => !!state.staff[0]!.carrying && !!state.staff[0]!.walk);
    reload();
    runUntil(state, () => state.guests[0]!.phase === 'eating');
    expect(state.ledger.entries.filter(e => e.kind === 'cogs')).toHaveLength(1);
  });
});
