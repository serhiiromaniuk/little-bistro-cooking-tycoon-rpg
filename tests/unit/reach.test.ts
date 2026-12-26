import { describe, expect, it } from 'vitest';
import { validateReach, type Content } from '../../scripts/validate-content';
import { dishes } from '../../src/content/dishes';
import { guestTypes } from '../../src/content/guests';
import { items } from '../../src/content/items';
import { skills } from '../../src/content/skills';
import { staff } from '../../src/content/staff';
import { suppliers } from '../../src/content/suppliers';
import { variants } from '../../src/content/variants';

const content: Content = { skills, items, dishes, variants, guestTypes, staff, suppliers };

describe('content reachability', () => {
  it('lets a run have everything', () => {
    expect(validateReach()).toEqual([]);
  });

  it('follows a lost node to the books, the lab and the hires behind it', () => {
    const errors = validateReach({ ...content, skills: skills.map(skill => skill.id === 'F05' ? { ...skill, comingSoon: true } : skill) });
    expect(errors).toEqual(expect.arrayContaining(['F05: cannot be learned', 'J01: cannot be learned', 'italian-book: cannot be bought',
      'pizza: cannot be cooked', 'pancakes-milk-cream: cannot be tried', 'salad-cucumber-basil: cannot be tried']));
    expect(validateReach({ ...content, skills: skills.filter(skill => skill.effect !== 'break') })).toContain('F12: cannot be learned');
    expect(validateReach({ ...content, skills: skills.filter(skill => skill.id !== 'F10') })).toContain('cook-1: cannot be hired');
  });

  it('refuses a product nobody sells, a broken swap and a guest with no share', () => {
    expect(validateReach({ ...content, suppliers: suppliers.filter(supplier => supplier.goods) })).toContain('tea: cannot be cooked');
    const swap = variants[0]!;
    expect(validateReach({ ...content, variants: [...variants, swap] })).toContain(`${swap.id}: duplicate ID`);
    expect(validateReach({ ...content, variants: [{ ...swap, removes: 'bread' }] })).toContain(`${swap.id}: not a swap of one product in a known dish`);
    expect(validateReach({ ...content, guestTypes: [{ id: 'inspector', openingWeight: 0, weight: 0, lateWeight: 0 }] })).toContain('inspector: never comes');
  });
});
