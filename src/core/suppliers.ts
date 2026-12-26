// What a basket costs at a supplier, when it comes, and ordering it (TR §3.3 «T36 district rules»).
import { ingredients, type IngredientId } from '../content/ingredients.ts';
import { suppliers, type SupplierId } from '../content/suppliers.ts';
import { post } from './ledger.ts';
import type { GameState } from './state.ts';
import { bulkPrice, expiryOf, isBasket, type BasketLine, type Batch } from './stock.ts';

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

const supplierOf = (id: SupplierId) => suppliers.find(supplier => supplier.id === id)!;

/** What one unit costs from this supplier on a line of this many. */
export function supplierPrice(supplierId: SupplierId, ingredientId: IngredientId, count: number, skills: readonly string[]): number {
  return bulkPrice(listPrice(supplierId, ingredientId), count, skills);
}

/** The same before D07. */
export function listPrice(supplierId: SupplierId, ingredientId: IngredientId): number {
  return Math.round(ingredients.find(({ id }) => id === ingredientId)!.unitCostMinor * supplierOf(supplierId).pricePercent / 100);
}

/** The last day of what is ordered on the night of `day`; null keeps forever. */
export function supplierExpiry(supplierId: SupplierId, ingredientId: IngredientId, day: number): number | null {
  const { delayDays, freshDays } = supplierOf(supplierId);
  // The shelf life runs from the night before it arrives, as at the market.
  const expiresDay = expiryOf(ingredientId, day + delayDays);
  return expiresDay === null ? null : expiresDay + freshDays;
}

/** The offer for a basket ordered on the night of `day`. It changes nothing. */
export function quoteFor(supplierId: SupplierId, basket: readonly BasketLine[],
  { day, skills, cashMinor }: Pick<GameState, 'day' | 'skills' | 'cashMinor'>): Quote {
  const supplier = supplierOf(supplierId);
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
    const unitCostMinor = supplierPrice(supplierId, ingredientId, count, skills);
    quote.lines.push({ ingredientId, count, unitCostMinor, expiresDay: supplierExpiry(supplierId, ingredientId, day) });
    quote.totalMinor += count * unitCostMinor;
    beforeBulkMinor += count * listPrice(supplierId, ingredientId);
  }
  quote.shortMinor = Math.max(0, supplier.minOrderMinor - beforeBulkMinor);
  quote.rejection = quote.notSold.length ? 'not-sold' : quote.shortMinor ? 'below-minimum' : quote.totalMinor > cashMinor ? 'not-enough-money' : null;
  return quote;
}

export type PurchaseRejection = 'wrong-phase' | 'unknown-supplier' | QuoteRejection;
export interface PurchaseEvent { type: 'STOCK_BOUGHT'; totalMinor: number }

/**
 * Buys the whole basket or nothing, paid at once: a batch and a ledger entry per line. What comes by
 * the next morning goes to the end of the FIFO now; a later order waits on its way.
 */
export function buyStock(state: GameState, supplierId: SupplierId, basket: readonly BasketLine[]): PurchaseEvent[] | PurchaseRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!suppliers.some(({ id }) => id === supplierId)) return 'unknown-supplier';
  const { rejection, lines, totalMinor, deliveryDay } = quoteFor(supplierId, basket, state);
  if (rejection) return rejection;
  const batches: Batch[] = lines.map(line => {
    // The ledger entry's number makes the ID unique: days never repeat.
    const id = `buy-${state.day}-${state.ledger.entries.length + 1}`;
    post(state, 'purchase', line.count * line.unitCostMinor, id);
    return { id, ...line };
  });
  if (deliveryDay === state.day + 1) state.batches.push(...batches);
  else state.deliveries.push({ supplierId, day: deliveryDay, batches });
  return [{ type: 'STOCK_BOUGHT', totalMinor }];
}
