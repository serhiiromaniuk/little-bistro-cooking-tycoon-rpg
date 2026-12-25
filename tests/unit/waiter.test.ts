import { describe, expect, it } from 'vitest';
import { findWorker } from '../../src/content/staff';
import { advanceWalks } from '../../src/core/movement';
import { useTarget } from '../../src/core/orders';
import { hireWorker, advanceStaff } from '../../src/core/staff';
import { createGameState } from '../../src/core/state';
import { closeBooks } from '../../src/core/ledger';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs } from './waiting';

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
  it('rechecks on arrival when Міра orders first or the guest leaves', () => {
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
