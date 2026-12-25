// What a basket costs at a supplier and when it comes (TR §3.3 «T36 district rules»). Not wired in.
import { ingredients, type IngredientId } from '../content/ingredients.ts';
import { suppliers, type SupplierId } from '../content/suppliers.ts';
import type { GameState } from './state.ts';
import { bulkPrice, expiryOf, isBasket, type BasketLine } from './stock.ts';

export type QuoteRejection = 'empty-basket' | 'bad-basket' | 'not-sold' | 'below-minimum' | 'not-enough-money';

export interface QuoteLine extends BasketLine {
  unitCostMinor: number;
  /** The last day it can be used; null keeps forever. */
  expiresDay: number | null;
}

export interface Quote {
  supplierId: SupplierId;
  /** What the supplier would bring; lines it does not sell are left out. */
  lines: QuoteLine[];
  totalMinor: number;
  /** The morning it arrives. */
  deliveryDay: number;
  /** What the basket still lacks to reach the minimum order. */
  shortMinor: number;
  notSold: IngredientId[];
  /** Why the order cannot be placed, or null. */
  rejection: QuoteRejection | null;
}

/** The offer for a basket ordered on the night of `day`. It changes nothing. */
export function quoteFor(supplierId: SupplierId, basket: readonly BasketLine[],
  { day, skills, cashMinor }: Pick<GameState, 'day' | 'skills' | 'cashMinor'>): Quote {
  const supplier = suppliers.find(({ id }) => id === supplierId)!;
  const deliveryDay = day + 1 + supplier.delayDays;
  const quote: Quote = { supplierId, lines: [], totalMinor: 0, deliveryDay, shortMinor: supplier.minOrderMinor, notSold: [], rejection: null };
  if (!basket.length) return { ...quote, rejection: 'empty-basket' };
  if (!isBasket(basket)) return { ...quote, rejection: 'bad-basket' };
  let beforeBulkMinor = 0;
  for (const { ingredientId, count } of basket) {
    if (supplier.goods && !supplier.goods.includes(ingredientId)) {
      quote.notSold.push(ingredientId);
      continue;
    }
    const listMinor = Math.round(ingredients.find(({ id }) => id === ingredientId)!.unitCostMinor * supplier.pricePercent / 100);
    const unitCostMinor = bulkPrice(listMinor, count, skills);
    // The shelf life runs from the night before it arrives, as at the market.
    const expiresDay = expiryOf(ingredientId, deliveryDay - 1);
    quote.lines.push({ ingredientId, count, unitCostMinor, expiresDay: expiresDay === null ? null : expiresDay + supplier.freshDays });
    quote.totalMinor += count * unitCostMinor;
    beforeBulkMinor += count * listMinor;
  }
  quote.shortMinor = Math.max(0, supplier.minOrderMinor - beforeBulkMinor);
  quote.rejection = quote.notSold.length ? 'not-sold' : quote.shortMinor ? 'below-minimum' : quote.totalMinor > cashMinor ? 'not-enough-money' : null;
  return quote;
}
