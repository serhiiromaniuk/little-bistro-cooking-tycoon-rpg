import { dishes, findDish, masteryOf, tagNames, type Dish, type Step } from '../content/dishes.ts';
import { ingredients } from '../content/ingredients.ts';
import { money } from '../content/money.ts';
import { variants } from '../content/variants.ts';
import { knownDishes } from './items.ts';
import { post } from './ledger.ts';
import { consumeIngredients, goodOn } from './stock.ts';
import type { GameState } from './state.ts';

export interface LabResult { sequence: number; variantId: string; costMinor: number }
export interface LabBookEntry { variantId: string; name: string }
export interface LabState { sequence: number; latest: LabResult | null; book: LabBookEntry[] }
export type LabRejection = 'wrong-phase' | 'skill-locked' | 'unknown-variant' | 'no-stock' | 'stale-trial' | 'invalid-name' | 'already-saved';
export type LabEvent = { type: 'LAB_TRIED'; costMinor: number } | { type: 'LAB_NAMED' };

/** A dish under the name this game's family book gives it; base dishes keep their own. */
export function dishOf(book: readonly LabBookEntry[], id: string): Dish | undefined {
  const dish = findDish(id);
  const entry = dish?.base && book.find(({ variantId }) => variantId === id);
  return entry ? { ...dish, name: entry.name } : dish;
}

/** A recipe as the player does it, a tap at a time, from its source to the pass (docs/Playtest2.md §3). */
export function recipePath({ id, steps, words }: Dish): string {
  const names: Record<Step, string> = {
    take: id === 'tea' ? 'Чайний куток' : 'Продукти', chop: 'нарізати', assemble: 'зібрати',
    // A dish's own words for its mixing and pouring, without the place.
    mix: words?.mix?.[1].replace(' на стільниці', '').toLowerCase() ?? 'перемішати',
    heat: 'на плиту → зняти з плити', plate: words?.plate ? 'налити' : 'викласти',
  };
  return [...steps.map(step => names[step]), 'видача'].join(' → ');
}
const ingredientName = (id: string) => ingredients.find(i => i.id === id)!.name.toLowerCase();

/** The family book as the text Mira saves to a file: everything needed to cook from it, and no IDs. */
export function familyBookText(state: Pick<GameState, 'lab' | 'prices' | 'mastery'>): string {
  const recipes = state.lab.book.map(({ variantId }, index) => {
    const variant = variants.find(v => v.id === variantId)!;
    const dish = dishOf(state.lab.book, variantId)!;
    const servings = state.mastery[variantId] ?? 0;
    return [
      `${index + 1}. ${dish.name}`,
      `Основа: ${findDish(variant.base)!.name}`,
      `Заміна: ${ingredientName(variant.removes)} → ${ingredientName(variant.adds)}`,
      `Продукти: ${dish.ingredients.map(ingredientName).join(', ')}`,
      `Приготування: ${recipePath(dish)}`,
      `Посуд: ${dish.ware === 'cup' ? 'чашка' : 'тарілка'}`,
      `Смак: ${dish.tags.map(tag => tagNames[tag]).join(', ')}. ${variant.note}`,
      `Ціна: ${money(state.prices[variantId]!)}`,
      `Майстерність: ${masteryOf(servings).name}, подач: ${servings}`,
    ].join('\n');
  });
  return ['Сімейна книга рецептів', ...recipes].join('\n\n') + '\n';
}

/** Quote the exact FIFO cost without touching stock. */
export function labQuote(state: Pick<GameState, 'day' | 'batches'>, variantId: string): number | null {
  const variant = variants.find(v => v.id === variantId);
  if (!variant) return null;
  const dish = findDish(variant.base)!;
  const ingredients = dish.ingredients.map(id => id === variant.removes ? variant.adds : id);
  return consumeIngredients(structuredClone(goodOn(state.batches, state.day)), ingredients);
}
export function tryVariant(state: GameState, variantId: string, sequence: number): LabEvent[] | LabRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.skills.includes('J01')) return 'skill-locked';
  if (sequence !== state.lab.sequence) return 'stale-trial';
  const variant = variants.find(v => v.id === variantId);
  if (!variant || !knownDishes(state).some(d => d.id === variant.base)) return 'unknown-variant';
  const cost = labQuote(state, variantId);
  if (cost === null) return 'no-stock';
  const dish = findDish(variant.base)!;
  consumeIngredients(goodOn(state.batches, state.day), dish.ingredients.map(id => id === variant.removes ? variant.adds : id));
  post(state, 'waste', cost, `lab-${state.lab.sequence + 1}`);
  state.lab.sequence += 1;
  state.lab.latest = { sequence: state.lab.sequence, variantId, costMinor: cost };
  return [{ type: 'LAB_TRIED', costMinor: cost }];
}
/** A name the player types: Ukrainian, trimmed, at most 24 characters. */
export function validName(name: string): boolean {
  return name.trim() === name && [...name].length <= 24 && /^[А-ЩЬЮЯҐЄІЇа-щьюяґєіїʼ’' -]+$/u.test(name) && /[А-ЩЬЮЯҐЄІЇа-щьюяґєії]/u.test(name);
}

/** A dish name must also differ from every other dish's. */
export function validLabName(name: string, book: readonly LabBookEntry[]): boolean {
  const key = name.toLocaleLowerCase('uk-UA');
  return validName(name)
    && !dishes.some(d => d.name.toLocaleLowerCase('uk-UA') === key) && !book.some(e => e.name.toLocaleLowerCase('uk-UA') === key);
}
export function nameVariant(state: GameState, sequence: number, name: string): LabEvent[] | LabRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.skills.includes('J01')) return 'skill-locked';
  const latest = state.lab.latest;
  if (!latest || latest.sequence !== sequence) return 'stale-trial';
  if (variants.find(v => v.id === latest.variantId)?.quality !== 'good') return 'unknown-variant';
  if (state.lab.book.some(e => e.variantId === latest.variantId)) return 'already-saved';
  if (!validLabName(name, state.lab.book)) return 'invalid-name';
  state.lab.book.push({ variantId: latest.variantId, name });
  return [{ type: 'LAB_NAMED' }];
}
