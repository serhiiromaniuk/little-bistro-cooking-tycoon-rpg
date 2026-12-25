import { describe, expect, it } from 'vitest';
import { findDish } from '../../src/content/dishes.ts';
import { substitutes, type Substitute } from '../../src/content/substitutes.ts';
import type { IngredientId } from '../../src/content/ingredients.ts';
import { recipeFor } from '../../src/core/substitutes.ts';
import type { Batch } from '../../src/core/stock.ts';
import { validateSubstitutes } from '../../scripts/validate-content.ts';

const stock = (...ids: IngredientId[]): Batch[] => ids.map((ingredientId, index) => ({
  id: String(index), ingredientId, count: 1, unitCostMinor: 1, expiresDay: null,
}));

describe('substitute recipe', () => {
  it('quotes two swaps and their total quality loss without changing stock', () => {
    const batches = stock('flour', 'eggs', 'cream', 'oil');
    const before = structuredClone(batches);
    const result = recipeFor(findDish('pancakes')!, batches)!;
    expect(result.ingredients).toEqual(['flour', 'eggs', 'cream', 'oil']);
    expect(result.swaps.map(({ ingredient, replacement }) => [ingredient, replacement])).toEqual([['milk', 'cream'], ['butter', 'oil']]);
    expect(result.loss).toBe(10);
    expect(batches).toEqual(before);
  });

  it('reserves the last shared unit for its own ingredient', () => {
    const soup = findDish('soup')!;
    expect(recipeFor(soup, stock('carrot', 'potato', 'water'))).toBeNull();
    const result = recipeFor(soup, stock('carrot', 'potato', 'water', 'water'))!;
    expect(result.ingredients.filter(id => id === 'water')).toHaveLength(2);
    expect(result.swaps[0]?.ingredient).toBe('broth');
    expect(recipeFor(soup, stock('carrot', 'potato', 'water', 'broth'))?.swaps).toEqual([]);
  });

  it('returns null when an irreplaceable ingredient is missing', () => {
    expect(recipeFor(findDish('pizza')!, stock('cheese', 'tomato', 'basil'))).toBeNull();
  });
});

describe('substitute content', () => {
  it('validates references, duplicate pairs and loss', () => {
    expect(validateSubstitutes(substitutes)).toEqual([]);
    const invalid = { ...substitutes[0]!, replacement: 'unknown', loss: 0 } as unknown as Substitute;
    expect(validateSubstitutes([invalid, invalid]).length).toBeGreaterThan(1);
  });
});
