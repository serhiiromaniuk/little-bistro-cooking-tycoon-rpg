import { describe, expect, it } from 'vitest';
import { writeBoard } from '../../src/core/board';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { startNextDay } from '../../src/core/day';
import { advanceGuests } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const pause = createPauseController();
const arrival = { id: 'g1-1', tick: 1, type: 'student' as const, budgetMinor: 3000, returnsDishes: true, patience: 2700 };

describe('chalkboard', () => {
  it('refuses hero 1 and does not create a task without the item', () => {
    const state = createGameState(1);
    const assign = (characterId: string) => dispatch(state, pause, { type: 'ASSIGN_TASK', characterId, operationId: 'board' });
    expect(assign('hero-2')).toMatchObject({ accepted: false, reason: 'no-board' });
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'entrance' }).accepted).toBe(true);
    expect(state.characters[1]!.task).toBeNull();
    state.items.push('chalkboard');
    expect(assign('hero-1')).toMatchObject({ accepted: false, reason: 'daughter-writes' });
  });

  it('writes current availability on completion and preserves a stale board through reload', () => {
    const state = createGameState(1);
    state.phase = 'night';
    dispatch(state, pause, { type: 'BUY_ITEM', itemId: 'chalkboard' });
    startNextDay(state);
    state.characters[1]!.cell = { x: 10, y: 3 };
    state.batches.find(b => b.ingredientId === 'tea')!.count = 0;
    expect(dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'board' }).accepted).toBe(true);
    for (let i = 0; i < 40; i++) step(state, pause);
    const midTask = readSnapshot(createSnapshot(state, 1));
    expect(midTask.ok && midTask.snapshot.state.characters[1]!.task?.progress).toBe(120);
    for (let i = 0; i < 39; i++) step(state, pause);
    expect(state.stopList).toEqual([]);
    step(state, pause);
    expect(state.stopList).toEqual(['tea']);
    state.batches.find(b => b.ingredientId === 'tea')!.count = 1;
    const loaded = readSnapshot(createSnapshot(state, 1));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.snapshot.state.stopList).toEqual(['tea']);
    writeBoard(state);
    expect(state.stopList).toEqual([]);
  });

  it('turns an informed guest away before the queue without order or ware, even if stock changed', () => {
    const state = createGameState(1);
    state.items.push('chalkboard');
    state.menu = ['tea'];
    state.stopList = ['tea'];
    state.tick = 1;
    state.arrivals = [arrival];
    const wares = structuredClone(state.wares);
    expect(advanceGuests(state)).toEqual([{ type: 'GUEST_ARRIVED', guestId: arrival.id }, { type: 'GUEST_LEFT', guestId: arrival.id, reason: 'informed' }]);
    expect(state.guests).toEqual([]);
    expect(state.orders).toEqual([]);
    expect(state.wares).toEqual(wares);
    state.items = [];
    state.arrivals = [arrival];
    expect(advanceGuests(state)).not.toContainEqual({ type: 'GUEST_LEFT', guestId: arrival.id, reason: 'informed' });
    expect(state.guests).toHaveLength(1);
  });

  it('wipes the board on the next morning', () => {
    const state = createGameState(1);
    state.stopList = ['tea'];
    state.phase = 'night';
    expect(startNextDay(state)).toBe(true);
    expect(state.stopList).toEqual([]);
  });
});
