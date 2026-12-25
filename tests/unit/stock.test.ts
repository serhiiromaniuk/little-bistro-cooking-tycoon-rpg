import { describe, expect, it } from 'vitest';
import { dishes } from '../../src/content/dishes';
import { consumeIngredients, startingBatches } from '../../src/core/stock';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

describe('stock batches', () => {
  it('starts with six portions of each dish at the GDD costs', () => {
    for (const [dish, cost] of [[dishes[0]!, 600], [dishes[1]!, 1800], [dishes[2]!, 2400]] as const) {
      const batches = startingBatches();
      for (let n = 0; n < 6; n++) expect(consumeIngredients(batches, dish.ingredients)).toBe(cost);
      expect(consumeIngredients(batches, dish.ingredients)).toBeNull();
      expect(batches.every(batch => batch.count >= 0)).toBe(true);
    }
  });

  it('takes older batches first, sums their prices and makes an unavailable request atomic', () => {
    const batches = [
      { id: 'old', ingredientId: 'tea' as const, count: 1, unitCostMinor: 125 },
      { id: 'new', ingredientId: 'tea' as const, count: 3, unitCostMinor: 275 },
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
