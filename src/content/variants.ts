// Family lab tasting combinations (GDD §5 «Variations»): one product swapped in a known dish. Steps and ware
// come from the base dish; the tags are the variant's own, because the direction of the swap sets them. TUNE.
import type { Tag } from './dishes.ts';
import type { IngredientId } from './ingredients.ts';

export interface Variant {
  /** Stable ID, kept in the saved family book. */
  id: string;
  /** The base dish in `dishes.ts`. */
  base: string;
  removes: IngredientId;
  adds: IngredientId;
  tags: readonly Tag[];
  /** Ukrainian tasting note, shown after the trial. */
  note: string;
  /** `good` may enter the family book; `failed` is only a lesson, with no reputation penalty. */
  quality: 'good' | 'failed';
  /** Recommended price of a saved variation, in minor units; a failed one is never sold. */
  priceMinor?: number;
}

export const variants: readonly Variant[] = [
  { id: 'salad-cucumber-basil', base: 'salad', removes: 'cucumber', adds: 'basil', tags: ['light'], note: 'Базилік замість огірка дає свіжий пряний присмак.', quality: 'good', priceMinor: 8000 },
  { id: 'salad-oil-milk', base: 'salad', removes: 'oil', adds: 'milk', tags: ['light'], note: 'Молоко замість олії робить салат водянистим.', quality: 'failed' },
  { id: 'soup-water-milk', base: 'soup', removes: 'water', adds: 'milk', tags: ['homely'], note: 'Молоко замість води дає м’якший, трохи солодкуватий суп.', quality: 'good', priceMinor: 9500 },
  { id: 'soup-carrot-mushrooms', base: 'soup', removes: 'carrot', adds: 'mushrooms', tags: ['hearty'], note: 'Печериці замість моркви перебивають овочевий смак.', quality: 'failed' },
  { id: 'toast-cheese-mozzarella', base: 'toast', removes: 'cheese', adds: 'mozzarella', tags: ['hearty', 'homely'], note: 'Моцарела рівно плавиться й тягнеться, тост ніжніший.', quality: 'good', priceMinor: 7500 },
  { id: 'toast-bread-tomato', base: 'toast', removes: 'bread', adds: 'tomato', tags: ['light'], note: 'Без хліба томат розмокає і псує тост.', quality: 'failed' },
  { id: 'pancakes-milk-cream', base: 'pancakes', removes: 'milk', adds: 'cream', tags: ['homely', 'hearty'], note: 'Вершки замість молока роблять млинці ніжнішими й густішими.', quality: 'good', priceMinor: 11000 },
  { id: 'pancakes-eggs-cheese', base: 'pancakes', removes: 'eggs', adds: 'cheese', tags: ['hearty'], note: 'Сир замість яєць: тісто не зв’язується, млинці ламаються.', quality: 'failed' },
];
