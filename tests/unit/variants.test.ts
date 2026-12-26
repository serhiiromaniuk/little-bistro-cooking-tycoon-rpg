import { describe, expect, it } from 'vitest';
import { findDish, tagNames } from '../../src/content/dishes.ts';
import { ingredients } from '../../src/content/ingredients.ts';
import { variants } from '../../src/content/variants.ts';

const BASES = ['salad', 'soup', 'toast', 'pancakes'];
const known = new Set(ingredients.map(ingredient => ingredient.id));

/** The dish a variant would cook: the base with one product swapped, keeping its steps and ware. */
function resultOf(variant: (typeof variants)[number]) {
  const base = findDish(variant.base)!;
  return {
    ...base,
    id: variant.id,
    ingredients: base.ingredients.map(id => (id === variant.removes ? variant.adds : id)),
    tags: variant.tags,
  };
}

describe('family lab combinations', () => {
  it('has two swaps per base, and each base has a good and a failed one', () => {
    for (const base of BASES) {
      const own = variants.filter(variant => variant.base === base);
      expect(own).toHaveLength(2);
      expect(own.map(variant => variant.quality).sort()).toEqual(['failed', 'good']);
    }
    expect(variants.map(variant => variant.base).sort()).toEqual(BASES.flatMap(base => [base, base]).sort());
  });

  it('keeps IDs and pairs unique', () => {
    expect(new Set(variants.map(variant => variant.id)).size).toBe(variants.length);
    const pairs = variants.map(({ base, removes, adds }) => `${base}:${removes}>${adds}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it('uses known products only', () => {
    for (const variant of variants) {
      expect(known.has(variant.removes)).toBe(true);
      expect(known.has(variant.adds)).toBe(true);
    }
  });

  it('builds valid recipes from the base dish', () => {
    for (const variant of variants) {
      const base = findDish(variant.base)!;
      const result = resultOf(variant);
      expect(base.ingredients).toContain(variant.removes);
      expect(base.ingredients).not.toContain(variant.adds);
      expect(result.ingredients).toHaveLength(base.ingredients.length);
      expect(new Set(result.ingredients).size).toBe(result.ingredients.length);
      expect(result.steps).toEqual(base.steps);
      expect(result.ware).toBe(base.ware);
      expect(variant.tags.length).toBeGreaterThan(0);
      for (const tag of variant.tags) expect(Object.keys(tagNames)).toContain(tag);
    }
  });

  it('gives every variant a Ukrainian tasting note', () => {
    for (const variant of variants) {
      expect(variant.note).toMatch(/[іїєґ]|[а-я]/i);
      expect(variant.note).not.toMatch(/[a-z]/i);
    }
  });
});
