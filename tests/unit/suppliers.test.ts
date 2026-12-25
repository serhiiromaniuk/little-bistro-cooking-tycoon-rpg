import { describe, expect, it } from 'vitest';
import { contentTexts, validateNames } from '../../scripts/validate-content';
import { ingredients } from '../../src/content/ingredients';
import { suppliers } from '../../src/content/suppliers';
import { createGameState } from '../../src/core/state';
import { buyStock, MAX_LINE_COUNT, type BasketLine } from '../../src/core/stock';
import { quoteFor } from '../../src/core/suppliers';

const night = { day: 10, skills: [] as string[], cashMinor: 1_000_000 };

describe('quoteFor', () => {
  const basket: BasketLine[] = [{ ingredientId: 'bread', count: 10 }, { ingredientId: 'water', count: 3 }, { ingredientId: 'eggs', count: 20 }];

  it('offers at the market exactly what the night shop sells', () => {
    for (const skills of [[], ['D07']]) {
      const state = createGameState(1);
      Object.assign(state, { phase: 'night', day: 10, skills });
      const quote = quoteFor('market', basket, state);
      const had = state.batches.length;
      expect(buyStock(state, basket)).toEqual([{ type: 'STOCK_BOUGHT', totalMinor: quote.totalMinor }]);
      expect(state.batches.slice(had).map(({ ingredientId, count, unitCostMinor, expiresDay }) => ({ ingredientId, count, unitCostMinor, expiresDay }))).toEqual(quote.lines);
      expect(quote).toMatchObject({ deliveryDay: 11, rejection: null });
    }
  });

  it('is cheaper at the wholesaler and a day later', () => {
    const quote = quoteFor('wholesaler', [{ ingredientId: 'eggs', count: 30 }], night);
    expect(quote).toMatchObject({ totalMinor: 30 * 1530, deliveryDay: 12, shortMinor: 0, rejection: null });
    // Eggs keep 7 days from the night before they arrive.
    expect(quote.lines[0]!.expiresDay).toBe(18);
  });

  it('refuses the wholesaler a basket below the minimum and says what is missing', () => {
    // A unit of water costs 85 there, so 99 of them are 8415 kopiykas.
    expect(quoteFor('wholesaler', [{ ingredientId: 'water', count: 99 }], night)).toMatchObject({ rejection: 'below-minimum', shortMinor: 40_000 - 8415 });
    const eggs = (count: number) => quoteFor('wholesaler', [{ ingredientId: 'eggs', count }], night);
    expect(eggs(26)).toMatchObject({ rejection: 'below-minimum', shortMinor: 40_000 - 26 * 1530 });
    expect(eggs(27).rejection).toBeNull();
  });

  it('counts the minimum before D07, so the skill never gets a basket refused', () => {
    const quote = quoteFor('wholesaler', [{ ingredientId: 'eggs', count: 27 }], { ...night, skills: ['D07'] });
    expect(quote.totalMinor).toBeLessThan(40_000);
    expect(quote.rejection).toBeNull();
  });

  it('is dearer at the farmer, keeps longer and sells only some goods', () => {
    const quote = quoteFor('farmer', [{ ingredientId: 'milk', count: 2 }], night);
    expect(quote).toMatchObject({ totalMinor: 1000, deliveryDay: 11, rejection: null });
    expect(quote.lines[0]!.expiresDay).toBe(quoteFor('market', [{ ingredientId: 'milk', count: 2 }], night).lines[0]!.expiresDay! + 2);
    const mixed = quoteFor('farmer', [{ ingredientId: 'milk', count: 2 }, { ingredientId: 'pasta', count: 1 }], night);
    expect(mixed).toMatchObject({ rejection: 'not-sold', notSold: ['pasta'], totalMinor: 1000 });
  });

  it('keeps every price in whole kopiykas, with D07 and without', () => {
    for (const supplier of suppliers) {
      for (const skills of [[], ['D07']]) {
        for (const { id } of ingredients.filter(({ id }) => supplier.goods?.includes(id) ?? true)) {
          for (const count of [1, 9, 10, MAX_LINE_COUNT]) {
            const { lines, totalMinor } = quoteFor(supplier.id, [{ ingredientId: id, count }], { ...night, skills });
            expect(Number.isInteger(lines[0]!.unitCostMinor), `${supplier.id} ${id} ${count}`).toBe(true);
            expect(totalMinor).toBe(count * lines[0]!.unitCostMinor);
          }
        }
      }
    }
  });

  it('refuses an empty or broken basket and one there is no money for', () => {
    expect(quoteFor('market', [], night).rejection).toBe('empty-basket');
    for (const count of [0, 1.5, MAX_LINE_COUNT + 1]) expect(quoteFor('market', [{ ingredientId: 'tea', count }], night).rejection).toBe('bad-basket');
    expect(quoteFor('market', [{ ingredientId: 'tea', count: 1 }, { ingredientId: 'tea', count: 1 }], night).rejection).toBe('bad-basket');
    expect(quoteFor('market', [{ ingredientId: 'tea', count: 2 }], { ...night, cashMinor: 999 }).rejection).toBe('not-enough-money');
  });

  it('speaks Ukrainian', () => {
    const owners = new Set<string>(suppliers.map(({ id }) => id));
    const texts = contentTexts().filter(([owner]) => owners.has(owner));
    expect(texts).toHaveLength(2 * suppliers.length);
    expect(validateNames(texts)).toEqual([]);
  });
});
