// Who sells the food (TR §3.3 «T36 district rules»). Numbers are TUNE. Not in the game yet.
// Node may run content files directly, so keep this one free of runtime imports.
import type { IngredientId } from './ingredients.ts';

export type SupplierId = 'market' | 'wholesaler' | 'farmer';

export interface Supplier {
  id: SupplierId;
  name: string;
  /** What one gains and gives up. */
  about: string;
  /** The price in percent of the market's. */
  pricePercent: number;
  /** The least a basket may cost at these prices, before D07. */
  minOrderMinor: number;
  /** Mornings it comes later than the next one. */
  delayDays: number;
  /** Days added to the shelf life of what spoils. */
  freshDays: number;
  /** What is sold; null is everything. */
  goods: readonly IngredientId[] | null;
}

export const suppliers: readonly Supplier[] = [
  { id: 'market', name: 'Ринок', about: 'Усе й одразу: привозять до ранку за звичайну ціну.',
    pricePercent: 100, minOrderMinor: 0, delayDays: 0, freshDays: 0, goods: null },
  { id: 'wholesaler', name: 'Оптова база', about: 'Дешевше, але лише великим замовленням і на день пізніше.',
    pricePercent: 85, minOrderMinor: 40_000, delayDays: 1, freshDays: 0, goods: null },
  { id: 'farmer', name: 'Фермерка Оксана', about: 'Дорожче, зате свіжіше: лежить на два дні довше. Лише своє господарство.',
    pricePercent: 125, minOrderMinor: 0, delayDays: 0, freshDays: 2,
    goods: ['eggs', 'butter', 'milk', 'cream', 'cheese', 'tomato', 'cucumber', 'carrot', 'potato', 'basil', 'mushrooms'] },
];
