import { describe, expect, it } from 'vitest';
import { createGameState } from '../../src/core/state';
import type { Guest } from '../../src/core/guests';
import { takeOrderAtTable, useTarget } from '../../src/core/orders';

function seated() {
  const state = createGameState(1);
  state.phase = 'service';
  const guest: Guest = { id: 'g1-2', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true,
    substituted: false, greeted: false, warned: false, patience: 1000, phase: 'ordering', tableId: 'table-1',
    cell: { x: 8, y: 1 }, path: [], stepTicks: 0, sinceTick: 0, quality: null, ware: null };
  state.guests = [guest];
  return state;
}

describe('order without a greeting', () => {
  it('shares Mira’s choice, price and stock rules without greeting', () => {
    const worker = seated();
    const hero = structuredClone(worker);
    const events = takeOrderAtTable(worker, 'table-1');
    useTarget(hero, hero.characters[1]!, 'table-1');
    expect(worker.orders).toEqual(hero.orders);
    expect(events).toContainEqual(expect.objectContaining({ type: 'ORDER_TAKEN', characterId: null }));
    expect(worker.guests[0]!.greeted).toBe(false);
  });

  it('checks the budget and unavailable stock just like Mira', () => {
    for (const reason of ['budget', 'stock'] as const) {
      const worker = seated();
      if (reason === 'budget') worker.guests[0]!.budgetMinor = 0;
      else worker.batches = [];
      const hero = structuredClone(worker);
      takeOrderAtTable(worker, 'table-1');
      useTarget(hero, hero.characters[1]!, 'table-1');
      expect(worker.orders).toEqual(hero.orders);
      expect(worker.orders).toHaveLength(0);
      expect(worker.guests[0]!.phase).toBe(hero.guests[0]!.phase);
    }
  });

  it('does nothing if Mira ordered first or the guest left the table', () => {
    const state = seated();
    useTarget(state, state.characters[1]!, 'table-1');
    expect(takeOrderAtTable(state, 'table-1')).toEqual([]);
    expect(state.orders).toHaveLength(1);
    const departed = seated();
    departed.guests[0]!.tableId = null;
    departed.guests[0]!.phase = 'leaving';
    expect(takeOrderAtTable(departed, 'table-1')).toEqual([]);
    expect(departed.orders).toEqual([]);
  });
});
