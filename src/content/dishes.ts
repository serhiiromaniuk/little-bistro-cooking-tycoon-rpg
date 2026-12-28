// The dishes and their recipes (TR §3.3, T14; windows and prices from GDD §5). All numbers are TUNE.
// Node runs this file directly for validate:content, so a runtime import needs its `.ts` path.
import { variants } from './variants.ts';

/** `take` collects the ingredients, `chop` is done at the board, `assemble` and `plate` at the counter, `heat` on the stove. */
export type Step = 'take' | 'chop' | 'mix' | 'assemble' | 'heat' | 'plate';
export type Tag = 'light' | 'traditional' | 'hearty' | 'homely' | 'drink';
/** Shown in the menu, so that the player can tell what a guest may like (GDD §6). */
export const tagNames: Record<Tag, string> = { light: 'легке', traditional: 'традиційне', hearty: 'ситне', homely: 'домашнє', drink: 'напій' };
export type WareKind = 'plate' | 'cup';

import type { IngredientId } from './ingredients.ts';

export interface Dish {
  id: string;
  /** Shown to the player. */
  name: string;
  /** Grammatical gender of the name, for «готова» or «готовий». */
  gender: 'f' | 'm';
  /** The name as an object, when it differs: «Яєчню викинуто». */
  accusative?: string;
  /** What a ticket asks Lev to fetch for it: «Візьми яйця». */
  take: string;
  /** In the order they are done. */
  steps: readonly Step[];
  /** Its own words for a step where the usual ones are wrong: said to Lev, and on a later ticket. A dish with its own plating is poured. */
  words?: Partial<Record<Step, readonly [now: string, later: string]>>;
  priceMinor: number;
  ingredients: readonly IngredientId[];
  /** What it is served in. */
  ware: WareKind;
  tags: readonly Tag[];
  /** The first day it can be on the menu; it is offered the night before. */
  fromDay: number;
  /** The item in the shop that holds the recipe; without a book it is Lev's own and comes by `fromDay`. */
  book?: 'breakfast-book' | 'italian-book';
  /** The known dish this family variation was made from (GDD §5); absent on the others. */
  base?: string;
  /** Ticks on the stove before it is ready. */
  heatingTicks: number;
  /** Ticks it then stays at full doneness. */
  readyTicks: number;
  /** Ticks it then loses doneness. */
  overcookingTicks: number;
  /** Whether it is lost after that; otherwise it stays at the lowest doneness. A cold dish has no
   * heat step, and all of these are zero. */
  burns: boolean;
}

const poured = (what: string) => ({ plate: [`Налий ${what} на стільниці`, `Налити ${what} на стільниці`] }) as const;

export const dishes: readonly Dish[] = [
  { id: 'tea', name: 'Чай', take: 'чайник', gender: 'm', steps: ['take', 'heat', 'plate'], words: poured('чай'), priceMinor: 3000, ingredients: ['tea', 'water'], ware: 'cup', tags: ['light', 'traditional', 'drink'], heatingTicks: 80, readyTicks: 200, overcookingTicks: 200, burns: false, fromDay: 1 },
  { id: 'toast', name: 'Тост із сиром', take: 'хліб', gender: 'm', steps: ['take', 'assemble', 'heat', 'plate'], priceMinor: 5500, ingredients: ['bread', 'butter', 'cheese'], ware: 'plate', tags: ['hearty'], heatingTicks: 100, readyTicks: 80, overcookingTicks: 80, burns: true, fromDay: 1 },
  { id: 'fried-eggs', name: 'Яєчня', take: 'яйця', gender: 'f', accusative: 'Яєчню', steps: ['take', 'heat', 'plate'], priceMinor: 7000, ingredients: ['eggs', 'butter'], ware: 'plate', tags: ['homely', 'hearty'], heatingTicks: 120, readyTicks: 80, overcookingTicks: 80, burns: true, fromDay: 1 },
  { id: 'salad', name: 'Овочевий салат', take: 'овочі', gender: 'm', steps: ['take', 'chop', 'plate'], priceMinor: 7500, ingredients: ['tomato', 'cucumber', 'oil'], ware: 'plate', tags: ['light'], heatingTicks: 0, readyTicks: 0, overcookingTicks: 0, burns: false, fromDay: 2 },
  { id: 'pasta', name: 'Паста з томатами', take: 'пасту', gender: 'f', accusative: 'Пасту з томатами', steps: ['take', 'chop', 'heat', 'plate'], priceMinor: 10000, ingredients: ['pasta', 'tomato', 'oil'], ware: 'plate', tags: ['hearty'], heatingTicks: 200, readyTicks: 120, overcookingTicks: 120, burns: true, fromDay: 3 },
  { id: 'soup', name: 'Домашній суп', take: 'овочі', gender: 'm', steps: ['take', 'chop', 'heat', 'plate'], words: poured('суп'), priceMinor: 8500, ingredients: ['carrot', 'potato', 'water', 'broth'], ware: 'plate', tags: ['homely', 'traditional'], heatingTicks: 300, readyTicks: 200, overcookingTicks: 200, burns: true, fromDay: 4 },
  { id: 'pancakes', name: 'Млинці', take: 'борошно', gender: 'm', steps: ['take', 'mix', 'heat', 'plate'], words: { mix: ['Збий тісто на стільниці', 'Збити тісто на стільниці'] }, priceMinor: 9500, ingredients: ['flour', 'eggs', 'milk', 'butter'], ware: 'plate', tags: ['homely'], heatingTicks: 140, readyTicks: 80, overcookingTicks: 80, burns: true, fromDay: 1, book: 'breakfast-book' },
  { id: 'hot-sandwich', name: 'Гарячий бутерброд', take: 'хліб', gender: 'm', steps: ['take', 'chop', 'assemble', 'heat', 'plate'], priceMinor: 8500, ingredients: ['bread', 'cheese', 'tomato'], ware: 'plate', tags: ['hearty'], heatingTicks: 120, readyTicks: 80, overcookingTicks: 80, burns: true, fromDay: 5 },
  // Italian cooking: dearer, for office guests, couples and gourmets (GDD §5).
  { id: 'caprese', name: 'Салат капрезе', take: 'моцарелу', gender: 'm', steps: ['take', 'chop', 'plate'], priceMinor: 10000, ingredients: ['mozzarella', 'tomato', 'basil', 'oil'], ware: 'plate', tags: ['light'], heatingTicks: 0, readyTicks: 0, overcookingTicks: 0, burns: false, fromDay: 1, book: 'italian-book' },
  { id: 'bruschetta', name: 'Брускета', take: 'хліб', gender: 'f', accusative: 'Брускету', steps: ['take', 'chop', 'assemble', 'heat', 'plate'], priceMinor: 9500, ingredients: ['bread', 'tomato', 'basil', 'oil'], ware: 'plate', tags: ['light', 'traditional'], heatingTicks: 100, readyTicks: 80, overcookingTicks: 80, burns: true, fromDay: 1, book: 'italian-book' },
  { id: 'mushroom-pasta', name: 'Паста з грибами', take: 'пасту', gender: 'f', accusative: 'Пасту з грибами', steps: ['take', 'chop', 'heat', 'plate'], priceMinor: 14000, ingredients: ['pasta', 'mushrooms', 'cream'], ware: 'plate', tags: ['homely', 'traditional'], heatingTicks: 220, readyTicks: 120, overcookingTicks: 120, burns: true, fromDay: 1, book: 'italian-book' },
  { id: 'pizza', name: 'Піца Маргарита', take: 'борошно', gender: 'f', accusative: 'Піцу Маргарита', steps: ['take', 'mix', 'heat', 'plate'], words: { mix: ['Заміси тісто на стільниці', 'Замісити тісто на стільниці'] }, priceMinor: 13000, ingredients: ['flour', 'mozzarella', 'tomato', 'basil'], ware: 'plate', tags: ['homely', 'traditional'], heatingTicks: 200, readyTicks: 100, overcookingTicks: 100, burns: true, fromDay: 1, book: 'italian-book' },
];

/** How well Lev knows a dish (TR §3.3 «T25 mastery»): each stage from so many servings, and what it adds to `Q`. TUNE. */
export const masteryStages = [
  { from: 0, name: 'знайомство', bonus: 0 },
  { from: 3, name: 'освоєння', bonus: 3 },
  { from: 8, name: 'стабільність', bonus: 6 },
  { from: 15, name: 'майстерність', bonus: 10 },
] as const;

/** The stage after so many servings, and the next one with what is left to it; null at the top. */
export function masteryOf(servings = 0) {
  const index = Math.max(0, masteryStages.filter(stage => servings >= stage.from).length - 1);
  const next = masteryStages[index + 1];
  return { ...masteryStages[index]!, next: next ? { name: next.name, servings: next.from - servings } : null };
}

/**
 * What the family book can hold: each good variation as a dish of its own, under the variant's ID, with
 * the steps, ware and times of its base and no book to go with. The name here is a stand-in: each game
 * has its own, so what the player reads comes from `dishOf` (core/lab.ts).
 */
export const labDishes: readonly Dish[] = variants.filter(({ quality }) => quality === 'good').map((variant): Dish => {
  const { book: _, accusative: __, ...base } = dishes.find(({ id }) => id === variant.base)!;
  return {
    ...base, id: variant.id, base: base.id, gender: 'f', fromDay: 1, priceMinor: variant.priceMinor!, tags: variant.tags,
    ingredients: base.ingredients.map(id => (id === variant.removes ? variant.adds : id)),
  };
});
/** Every dish there can be on a menu. */
export const allDishes: readonly Dish[] = [...dishes, ...labDishes];

export function findDish(id: string): Dish | undefined {
  return allDishes.find((dish) => dish.id === id);
}

/**
 * A dish as the subject of a sentence, or with `object` as what is done to. A family name can be of any
 * gender and does not decline, so «Страва» carries the grammar for it.
 */
export function dishPhrase({ name, base, accusative }: Pick<Dish, 'name' | 'base' | 'accusative'>, object = false): string {
  if (base) return `${object ? 'Страву' : 'Страва'} «${name}»`;
  return object ? accusative ?? name : name;
}

/** The word that agrees with the gender of a dish or a hero. */
export function agree(named: Pick<Dish, 'gender'>, feminine: string, masculine: string): string {
  return named.gender === 'f' ? feminine : masculine;
}
