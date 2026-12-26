import { describe, expect, it } from 'vitest';
import { contentTexts, validateNames } from '../../scripts/validate-content';
import { ingredients } from '../../src/content/ingredients';
import { suppliers } from '../../src/content/suppliers';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { loanOffered, menuPortions } from '../../src/core/day';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import type { SupplierId } from '../../src/content/suppliers';
import { MAX_LINE_COUNT, type BasketLine } from '../../src/core/stock';
import { buyStock, quoteFor } from '../../src/core/suppliers';

const night = { day: 10, skills: [] as string[], cashMinor: 1_000_000 };

describe('quoteFor', () => {
  const basket: BasketLine[] = [{ ingredientId: 'bread', count: 10 }, { ingredientId: 'water', count: 3 }, { ingredientId: 'eggs', count: 20 }];

  it('offers at the market exactly what the night shop sells', () => {
    for (const skills of [[], ['D07']]) {
      const state = createGameState(1);
      Object.assign(state, { phase: 'night', day: 10, skills });
      const quote = quoteFor('market', basket, state);
      const had = state.batches.length;
      expect(buyStock(state, 'market', basket)).toEqual([{ type: 'STOCK_BOUGHT', totalMinor: quote.totalMinor }]);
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

const pause = createPauseController();
const order = (state: GameState, supplierId: SupplierId, lines: BasketLine[]) => dispatch(state, pause, { type: 'BUY_STOCK', supplierId, lines });
const atNight = (): GameState => Object.assign(createGameState(3), { phase: 'night' as const, day: 3, batches: [] });

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw new Error('rejected: ' + JSON.stringify(state.deliveries));
  expect(result.snapshot.state).toStrictEqual(state);
  return result.snapshot.state;
}

/** From a night into the next morning and through that whole day to its night. */
function nextMorning(state: GameState) {
  expect(dispatch(state, pause, { type: 'START_NEXT_DAY' }).accepted).toBe(true);
}
function toNight(state: GameState) {
  expect(dispatch(state, pause, { type: 'OPEN_BISTRO' }).accepted).toBe(true);
  while (state.phase !== 'evening') step(state, pause);
  expect(dispatch(state, pause, { type: 'GO_TO_NIGHT' }).accepted).toBe(true);
}

const eggs: BasketLine[] = [{ ingredientId: 'eggs', count: 27 }];
const eggUnits = (state: GameState) => state.batches.reduce((sum, batch) => batch.ingredientId === 'eggs' ? sum + batch.count : sum, 0);

describe('ordering from a supplier', () => {
  it('refuses with the reason and changes nothing', () => {
    const cases: [string, SupplierId, BasketLine[], Partial<GameState>?][] = [
      ['wrong-phase', 'market', [{ ingredientId: 'tea', count: 1 }], { phase: 'morning' }],
      ['unknown-supplier', 'nobody' as SupplierId, [{ ingredientId: 'tea', count: 1 }]],
      ['empty-basket', 'wholesaler', []],
      ['bad-basket', 'wholesaler', [{ ingredientId: 'eggs', count: 100 }]],
      ['not-sold', 'farmer', [{ ingredientId: 'pasta', count: 1 }]],
      ['below-minimum', 'wholesaler', [{ ingredientId: 'eggs', count: 26 }]],
      ['not-enough-money', 'wholesaler', eggs, { cashMinor: 41_309, ledger: { openingMinor: 41_309, entries: [] } }],
    ];
    for (const [reason, supplierId, lines, change] of cases) {
      const state = Object.assign(atNight(), change);
      const before = structuredClone(state);
      expect(order(state, supplierId, lines), reason).toMatchObject({ accepted: false, reason });
      expect(state, reason).toStrictEqual(before);
    }
    const paused = createPauseController();
    dispatch(atNight(), paused, { type: 'PAUSE' });
    expect(dispatch(atNight(), paused, { type: 'BUY_STOCK', supplierId: 'wholesaler', lines: eggs })).toMatchObject({ accepted: false, reason: 'paused' });
  });

  it('takes D07 off the supplier’s own price, after the minimum', () => {
    const state = Object.assign(atNight(), { skills: ['D07'] });
    expect(order(state, 'wholesaler', eggs)).toMatchObject({ accepted: true, events: [{ type: 'STOCK_BOUGHT', totalMinor: 27 * 1454 }] });
    expect(state.deliveries).toEqual([{ supplierId: 'wholesaler', day: 5, batches: [{ id: 'buy-3-1', ingredientId: 'eggs', count: 27, unitCostMinor: 1454, expiresDay: 11 }] }]);
  });

  it('brings the market’s and the farmer’s goods by the next morning, the farmer’s for two days longer', () => {
    const state = atNight();
    order(state, 'market', [{ ingredientId: 'milk', count: 1 }]);
    order(state, 'farmer', [{ ingredientId: 'milk', count: 1 }]);
    expect(state.deliveries).toEqual([]);
    expect(state.batches.map(({ unitCostMinor, expiresDay }) => [unitCostMinor, expiresDay])).toEqual([[400, 6], [500, 8]]);
    reload(state);
  });

  it('brings a late order once, two mornings later, across reloads, and the money adds up', () => {
    let state = atNight();
    const cash = state.cashMinor;
    expect(order(state, 'wholesaler', eggs).accepted).toBe(true);
    const paid = 27 * 1530;
    expect(state.cashMinor).toBe(cash - paid);
    expect(state.ledger.entries).toMatchObject([{ kind: 'purchase', amountMinor: paid, entityId: 'buy-3-1' }]);
    expect(eggUnits(state)).toBe(0);
    state = reload(state);

    nextMorning(state);
    expect(state.history.at(-1)).toMatchObject({ day: 3, purchasesMinor: paid, openingMinor: cash, closingMinor: cash - paid });
    expect(eggUnits(state)).toBe(0);
    state = reload(state);
    toNight(state);
    expect(state.deliveries).toHaveLength(1);
    state = reload(state);

    nextMorning(state);
    expect(state.day).toBe(5);
    expect(state.deliveries).toEqual([]);
    expect(state.batches).toContainEqual({ id: 'buy-3-1', ingredientId: 'eggs', count: 27, unitCostMinor: 1530, expiresDay: 11 });
    // Paid on the night it was ordered and not again.
    expect(state.ledger.entries.filter(({ kind }) => kind === 'purchase')).toEqual([]);
    expect(state.history.reduce((sum, record) => sum + record.purchasesMinor, 0)).toBe(paid);
    state = reload(state);
    toNight(state);
    nextMorning(state);
    expect(state.batches.filter(({ id }) => id === 'buy-3-1').length).toBeLessThanOrEqual(1);
    expect(eggUnits(state)).toBeLessThanOrEqual(27);
    reload(state);
  });

  it('counts what arrives in the morning as food for tomorrow', () => {
    const state = Object.assign(atNight(), { cashMinor: 42_000, ledger: { openingMinor: 42_000, entries: [] }, menu: ['fried-eggs'] });
    state.batches.push({ id: 'b', ingredientId: 'butter', count: 9, unitCostMinor: 600, expiresDay: 13 });
    order(state, 'wholesaler', eggs);
    // Two mornings away, so tomorrow is still short.
    expect(menuPortions(state)).toBe(0);
    expect(loanOffered(state)).toBe(true);
    nextMorning(state);
    state.phase = 'night';
    expect(menuPortions(state)).toBe(6);
    expect(loanOffered(state)).toBe(false);
  });

  it('refuses a save whose order could not have been placed', () => {
    const state = atNight();
    order(state, 'wholesaler', eggs);
    const broken: ((copy: GameState) => unknown)[] = [
      copy => copy.deliveries[0]!.day = 3,
      copy => copy.deliveries[0]!.day = 6,
      copy => copy.deliveries[0]!.supplierId = 'market',
      copy => copy.deliveries[0]!.batches = [],
      copy => copy.deliveries[0]!.batches[0]!.expiresDay = 12,
      copy => copy.deliveries[0]!.batches.push({ ...copy.deliveries[0]!.batches[0]! }),
      copy => copy.batches.push({ ...copy.deliveries[0]!.batches[0]! }),
      // Only an order of tonight is still two mornings away.
      copy => copy.phase = 'morning',
    ];
    for (const [i, change] of broken.entries()) {
      const copy = structuredClone(state);
      change(copy);
      expect(readSnapshot(createSnapshot(copy, 1)).ok, String(i)).toBe(false);
    }
  });
});
