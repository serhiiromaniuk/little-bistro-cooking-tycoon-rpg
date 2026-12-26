import { dishes, findDish } from '../content/dishes.ts';
import { variants } from '../content/variants.ts';
import { knownDishes } from './items.ts';
import { post } from './ledger.ts';
import { consumeIngredients, goodOn } from './stock.ts';
import type { GameState } from './state.ts';

export interface LabResult { sequence: number; variantId: string; costMinor: number }
export interface LabBookEntry { variantId: string; name: string }
export interface LabState { sequence: number; latest: LabResult | null; book: LabBookEntry[] }
export type LabRejection = 'wrong-phase' | 'skill-locked' | 'unknown-variant' | 'no-stock' | 'stale-trial' | 'invalid-name' | 'already-saved';
export type LabEvent = { type: 'LAB_TRIED' | 'LAB_NAMED' };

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
  return [{ type: 'LAB_TRIED' }];
}
export function validLabName(name: string, book: readonly LabBookEntry[]): boolean {
  const trimmed = name.trim();
  const key = trimmed.toLocaleLowerCase('uk-UA');
  return trimmed === name && [...name].length <= 24 && /^[А-ЩЬЮЯҐЄІЇа-щьюяґєіїʼ’' -]+$/u.test(name) && /[А-ЩЬЮЯҐЄІЇа-щьюяґєії]/u.test(name)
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
