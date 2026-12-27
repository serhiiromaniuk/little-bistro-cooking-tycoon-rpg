import { describe, expect, it } from 'vitest';
import { findDish } from '../../src/content/dishes';
import { createGameState } from '../../src/core/state';
import { missingForRecipes } from '../../src/core/stock';

const salad = findDish('salad')!.ingredients;
const pasta = findDish('pasta')!.ingredients;

describe('shopping for recipes', () => {
  it('adds shared ingredients for both dishes regardless of order', () => {
    const state = createGameState(1);
    for (const recipes of [[salad, pasta], [pasta, salad]]) {
      const result = missingForRecipes(state, recipes, []);
      expect(result.find(line => line.ingredientId === 'tomato')?.count).toBe(8);
      expect(result.find(line => line.ingredientId === 'oil')?.count).toBe(8);
    }
  });

  it('subtracts usable stock, morning deliveries and the basket once', () => {
    const state = createGameState(1);
    state.batches.push({ id: 'old', ingredientId: 'tomato', count: 9, unitCostMinor: 0, expiresDay: 1 });
    state.batches.push({ id: 'fresh', ingredientId: 'tomato', count: 2, unitCostMinor: 0, expiresDay: 2 });
    state.deliveries.push({ supplierId: 'market', day: 2, batches: [{ id: 'delivery', ingredientId: 'tomato', count: 3, unitCostMinor: 0, expiresDay: 3 }] });
    state.deliveries.push({ supplierId: 'market', day: 3, batches: [{ id: 'late', ingredientId: 'tomato', count: 7, unitCostMinor: 0, expiresDay: 4 }] });
    const result = missingForRecipes(state, [salad, pasta], [{ ingredientId: 'tomato', count: 2 }]);
    expect(result.find(line => line.ingredientId === 'tomato')?.count).toBe(1);
    expect(missingForRecipes(state, [salad, pasta], [...result, { ingredientId: 'tomato', count: 2 }])).toEqual([]);
  });
});
