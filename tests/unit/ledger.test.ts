import { expect, it } from 'vitest';
import { post } from '../../src/core/ledger';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

it.each(['sale', 'cogs'] as const)('refuses a second %s for an order, including after reload', kind => {
  const state = createGameState(1);
  expect(post(state, kind, 2400, 'g1-1')).toBe(true);
  const before = structuredClone(state);
  expect(post(state, kind, 2400, 'g1-1')).toBe(false);
  expect(state).toEqual(before);
  const result = readSnapshot(createSnapshot(state, 1));
  if (!result.ok) throw Error('save rejected');
  expect(post(result.snapshot.state, kind, 2400, 'g1-1')).toBe(false);
  expect(result.snapshot.state).toEqual(before);
});

it('posts waste without moving cash and rejects invalid or unaffordable entries', () => {
  const state = createGameState(1);
  expect(post(state, 'waste', 2400, 'fried-eggs')).toBe(true);
  expect(state.cashMinor).toBe(90000);
  const before = structuredClone(state);
  expect(post(state, 'purchase', 90001, 'batch')).toBe(false);
  expect(post(state, 'sale', -1, 'order')).toBe(false);
  expect(state).toEqual(before);
});
