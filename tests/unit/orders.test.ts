import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { planDay, type Guest } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const pause = createPauseController();
function setup(patience = 1000) {
  const state = createGameState(1); state.phase = 'service';
  const guest: Guest = { id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, patience,
    phase: 'ordering', tableId: 'table-1', cell: { x: 9, y: 2 }, path: [], stepTicks: 0 };
  state.guests = [guest]; return state;
}
function walk(state: ReturnType<typeof setup>, characterId: string) {
  return dispatch(state, pause, { type: 'WALK', characterId, targetId: 'table-1' });
}
function advance(state: ReturnType<typeof setup>, count = 100) {
  const events: StepEvent[] = []; for (let i = 0; i < count; i++) step(state, pause, events); return events;
}
describe('orders', () => {
  it.each(['hero-1', 'hero-2'])('%s takes exactly one fixed price order', hero => {
    const state = setup(); expect(walk(state, hero).accepted).toBe(true);
    const events = advance(state, 30);
    expect(events.filter(e => e.type === 'ORDER_TAKEN')).toHaveLength(1);
    expect(state.orders).toEqual([{ id: 'g1-1', guestId: 'g1-1', dishId: 'fried-eggs', priceMinor: 7000 }]);
    state.guests[0].budgetMinor = 8000;
    expect(state.orders[0].priceMinor).toBe(7000);
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state: { orders: state.orders } } });
  });
  it('rejects saves with an orphan or missing order', () => {
    const state = setup(); walk(state, 'hero-2'); advance(state, 30);
    const save = createSnapshot(state, 1);
    save.state.guests = []; expect(readSnapshot(save).ok).toBe(false);
    const missing = createSnapshot(state, 1); missing.state.orders = []; expect(readSnapshot(missing).ok).toBe(false);
  });
  it('skips a table when the guest leaves before arrival', () => {
    const state = setup(2); walk(state, 'hero-1'); const events = advance(state, 30);
    expect(events).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-1', targetId: 'table-1', reason: 'nothing-to-serve' });
    expect(state.orders).toEqual([]);
  });
  it('lets both heroes approach and only takes the order once', () => {
    const state = setup(); expect(walk(state, 'hero-1').accepted).toBe(true); expect(walk(state, 'hero-2').accepted).toBe(true);
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
    const events = advance(state, 30);
    expect(events.filter(e => e.type === 'ORDER_TAKEN')).toHaveLength(1);
    expect(events.filter(e => e.type === 'ACTION_SKIPPED')).toHaveLength(1);
    expect(state.orders).toHaveLength(1);
  });
  it('refuses once and drops an order when patience runs out', () => {
    const state = setup(); walk(state, 'hero-2'); advance(state, 30);
    expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: 'g1-1' })).toMatchObject({ accepted: true, events: [{ type: 'ORDER_DROPPED' }, { type: 'GUEST_LEFT', reason: 'refused' }] });
    expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: 'g1-1' })).toMatchObject({ accepted: false, reason: 'unknown-order' });
    const next = setup(100); walk(next, 'hero-2'); advance(next, 30); next.guests[0].patience = 2;
    expect(advance(next, 1)).toContainEqual({ type: 'ORDER_DROPPED', orderId: 'g1-1', guestId: 'g1-1' });
    expect(next.orders).toEqual([]);
  });
  it('never leaves an order without its guest over 100 seeded days', () => {
    for (let seed = 0; seed < 100; seed++) {
      const state = createGameState(seed); state.phase = 'service'; planDay(state);
      for (let tick = 0; tick < 6000; tick++) {
        for (const guest of state.guests) if (guest.phase === 'ordering') walk(state, 'hero-2');
        step(state, pause);
        expect(state.orders.every(o => state.guests.some(g => g.id === o.guestId && g.phase === 'waiting-food'))).toBe(true);
      }
    }
  });
});
