import { expect, it } from 'vitest';
import { factIds, observe, typical } from '../../src/core/book';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

it('records only with the book, awards XP once, and needs three sightings and a majority', () => {
  const state = createGameState(4);
  expect(factIds).toHaveLength(17);
  observe(state, 'student:returns'); expect(state.book.facts).toEqual({}); expect(state.growth['hero-2'].xp).toBe(0);
  state.skills.push('D01');
  observe(state, 'student:returns'); expect(state.growth['hero-2'].xp).toBe(10);
  observe(state, 'student:returns'); expect(typical(state.book, 'student:returns')).toBe(false);
  observe(state, 'student:returns'); expect(typical(state.book, 'student:returns')).toBe(true);
  expect(state.growth['hero-2'].xp).toBe(10);
  for (let i = 0; i < 3; i++) observe(state, 'student:leaves');
  expect(typical(state.book, 'student:returns')).toBe(false);
  const saved = readSnapshot(createSnapshot(state, 1)); expect(saved.ok).toBe(true);
  if (saved.ok) expect(saved.snapshot.state.book).toEqual(state.book);
});

it('records the chosen liked dish, a served visit and the actual returned or left ware', async () => {
  const { awaitEggs, plated, wantDish } = await import('./waiting');
  const { useTarget } = await import('../../src/core/orders');
  const { advanceGuests, HATCH_CELL } = await import('../../src/core/guests');
  const state = createGameState(2); state.phase = 'service'; state.skills = ['D01'];
  awaitEggs(state); const guest = state.guests[0]!; guest.id = 'g1-2'; guest.phase = 'ordering'; state.orders = [];
  wantDish(state, guest, 'fried-eggs');
  useTarget(state, state.characters[1]!, 'table-1');
  expect(state.book.facts['student:hearty']).toEqual({ count: 1, day: 1 });
  state.characters[1]!.carrying = plated(); useTarget(state, state.characters[1]!, 'table-1');
  expect(state.book.visits.student).toBe(1);
  state.tick = 400; advanceGuests(state);
  expect(state.book.facts['student:returns']).toBeUndefined();
  guest.cell = { ...HATCH_CELL }; guest.path = []; advanceGuests(state);
  expect(state.book.facts['student:returns']).toEqual({ count: 1, day: 1 });
});
