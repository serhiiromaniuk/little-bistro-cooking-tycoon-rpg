// The family book in service (GDD §5, Q30): each game's own names, and real stock under every portion.
import { STABLE_SERVINGS } from '../../src/core/skills';
import { describe, expect, it } from 'vitest';
import { allDishes, dishPhrase, findDish } from '../../src/content/dishes';
import { missingForRecipes } from '../../src/core/stock';
import { criticColumn } from '../../src/core/reviews';
import { ingredients } from '../../src/content/ingredients';
import { variants } from '../../src/content/variants';
import { stopListOf } from '../../src/core/board';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { menuPortions } from '../../src/core/day';
import { knownDishes } from '../../src/core/items';
import { dishOf, familyBookText, recipePath } from '../../src/core/lab';
import { createPauseController } from '../../src/core/pause';
import { chooseDish } from '../../src/core/recipes';
import { createGameState, type GameState } from '../../src/core/state';
import { startLayout } from '../../src/content/layout';
import { guestTypes } from '../../src/content/guests';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, takeWares } from './waiting';

const TOAST = 'toast-cheese-mozzarella';
const PANCAKES = 'pancakes-milk-cream';
const send = (state: GameState, command: Command) => dispatch(state, createPauseController(), command);
const accept = (state: GameState, command: Command) => expect(send(state, command)).toMatchObject({ accepted: true });

function loaded(state: GameState): GameState {
  const save = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!save.ok) throw Error(save.reason);
  return save.snapshot.state;
}
const refused = (state: GameState) => expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: false, reason: 'corrupt' });

/** A night with the laboratory open, stock for it, and these variations tried and named. */
function night(saved: readonly [variantId: string, name: string][], books: string[] = []): GameState {
  const state = createGameState(1);
  state.phase = 'night';
  state.skills = ['F05', 'F06', 'D01', 'D02', 'J01'];
  state.mastery = { toast: STABLE_SERVINGS };
  state.items = [...books];
  state.batches = ingredients.map(({ id, unitCostMinor, shelfDays }) => ({ id, ingredientId: id, count: 20, unitCostMinor, expiresDay: shelfDays === null ? null : 1 + shelfDays }));
  for (const [variantId, name] of saved) {
    accept(state, { type: 'TRY_VARIANT', variantId, sequence: state.lab.sequence });
    accept(state, { type: 'NAME_VARIANT', sequence: state.lab.sequence, name });
  }
  return state;
}
const stockOf = (state: GameState, ingredientId: string) => state.batches.reduce((sum, b) => b.ingredientId === ingredientId ? sum + b.count : sum, 0);

/** One guest waits for this dish, in a running day. */
function ordered(state: GameState, dishId: string): GameState {
  state.phase = 'service';
  awaitEggs(state);
  Object.assign(state.orders[0]!, { dishId, priceMinor: state.prices[dishId] });
  return state;
}

describe('family book', () => {
  it('holds every good variation as a dish with the swapped product and no book', () => {
    for (const variant of variants) {
      const dish = allDishes.find(({ id }) => id === variant.id);
      if (variant.quality === 'failed') { expect(dish).toBeUndefined(); continue; }
      expect(dish).toMatchObject({ base: variant.base, tags: variant.tags, priceMinor: variant.priceMinor });
      expect(dish!.book).toBeUndefined();
      expect(dish!.ingredients).toContain(variant.adds);
      expect(dish!.ingredients).not.toContain(variant.removes);
    }
  });

  it('keeps each game’s names, menu, price and mastery apart', () => {
    const first = night([[TOAST, 'Тепла мрія']]);
    const second = night([[TOAST, 'Хмаринка']]);
    accept(first, { type: 'SET_MENU', dishIds: [...first.menu, TOAST] });
    accept(first, { type: 'SET_PRICE', dishId: TOAST, priceMinor: 9000 });
    first.mastery[TOAST] = 4;
    expect(dishOf(loaded(first).lab.book, TOAST)!.name).toBe('Тепла мрія');
    expect(dishOf(loaded(second).lab.book, TOAST)!.name).toBe('Хмаринка');
    expect(loaded(first)).toMatchObject({ prices: { [TOAST]: 9000 }, mastery: { toast: STABLE_SERVINGS, [TOAST]: 4 } });
    expect(loaded(second).prices[TOAST]).toBe(7500);
    expect(loaded(second).menu).not.toContain(TOAST);
    expect(loaded(second).mastery).toEqual({ toast: STABLE_SERVINGS });
    // The base dish is its own: the variation changes neither its price nor its mastery.
    expect(first.prices.toast).toBe(5500);
    expect(dishPhrase(dishOf(first.lab.book, TOAST)!, true)).toBe('Страву «Тепла мрія»');
  });

  it('is no dish of a game that has not saved it', () => {
    const state = night([]);
    expect(knownDishes(state).map(({ id }) => id)).not.toContain(TOAST);
    expect(send(state, { type: 'SET_MENU', dishIds: [TOAST] })).toMatchObject({ accepted: false, reason: 'unknown-dish' });
    expect(send(state, { type: 'SET_PRICE', dishId: TOAST, priceMinor: 8000 })).toMatchObject({ accepted: false, reason: 'unknown-dish' });
    for (const spoil of [
      (s: GameState) => { s.menu.push(TOAST); },
      (s: GameState) => { s.mastery[TOAST] = 1; },
      (s: GameState) => { s.tally.served[TOAST] = 1; },
      (s: GameState) => { s.phase = 'service'; s.pass.push(plated(100, TOAST)); takeWares(s); },
    ]) {
      const bad = structuredClone(state);
      spoil(bad);
      refused(bad);
    }
    // The same with the book is a good save.
    const saved = night([[TOAST, 'Тепла мрія']]);
    saved.phase = 'service';
    saved.pass.push(plated(100, TOAST));
    takeWares(saved);
    expect(loaded(saved).pass[0]!.dishId).toBe(TOAST);
  });

  it('takes the variation’s own products from the stock, once', () => {
    const state = ordered(night([[TOAST, 'Тепла мрія']]), TOAST);
    state.menu.push(TOAST);
    const before = ['bread', 'mozzarella', 'cheese'].map(id => stockOf(state, id));
    accept(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    const pause = createPauseController();
    for (let i = 0; i < 400 && state.characters[0]!.task; i++) step(state, pause);
    expect(state.characters[0]!.carrying).toMatchObject({ dishId: TOAST, costMinor: 2500 });
    expect(['bread', 'mozzarella', 'cheese'].map(id => stockOf(state, id))).toEqual([before[0]! - 1, before[1]! - 1, before[2]]);
    expect(loaded(state).characters[0]!.carrying).toEqual(state.characters[0]!.carrying);
  });

  it('cuts a family salad ahead from its own products', () => {
    const state = night([['salad-cucumber-basil', 'Літній']], []);
    state.phase = 'service';
    state.menu.push('salad-cucumber-basil');
    state.items = ['containers'];
    const before = ['tomato', 'basil', 'cucumber'].map(id => stockOf(state, id));
    accept(state, { type: 'PREP', characterId: 'hero-1', dishId: 'salad-cucumber-basil', portions: 2 });
    const pause = createPauseController();
    for (let i = 0; i < 600 && !state.preps.length; i++) step(state, pause);
    expect(state.preps).toMatchObject([{ dishId: 'salad-cucumber-basil', costsMinor: [1900, 1900] }]);
    expect(['tomato', 'basil', 'cucumber'].map(id => stockOf(state, id))).toEqual([before[0]! - 2, before[1]! - 2, before[2]]);
    expect(loaded(state).preps).toEqual(state.preps);
  });

  it('serves a variation to a guest, who is charged its price, and it gains its own mastery', () => {
    const state = ordered(night([[TOAST, 'Тепла мрія']]), TOAST);
    state.menu.push(TOAST);
    state.characters[1]!.carrying = { ...plated(100, TOAST), platedTick: state.tick };
    takeWares(state);
    accept(state, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' });
    const pause = createPauseController();
    for (let i = 0; i < 100 && state.characters[1]!.carrying; i++) step(state, pause);
    expect(state.mastery).toEqual({ toast: STABLE_SERVINGS, [TOAST]: 1 });
    expect(state.guests[0]).toMatchObject({ phase: 'eating', ware: 'plate' });
    expect(state.orders[0]).toMatchObject({ dishId: TOAST, priceMinor: 7500 });
    loaded(state);
    for (let i = 0; i < 400 && state.guests[0]!.phase !== 'paying'; i++) step(state, pause);
    accept(state, { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' });
    for (let i = 0; i < 100 && !state.tally.paid; i++) step(state, pause);
    expect(state.ledger.entries.filter(({ kind }) => kind === 'sale' || kind === 'cogs').map(({ kind, amountMinor }) => [kind, amountMinor]))
      .toEqual([['cogs', 2500], ['sale', 7500]]);
    expect(state.tally.served).toEqual({ [TOAST]: 1 });
    loaded(state);
  });

  it('counts for demand: guests choose it, portions and the board see its products', () => {
    const state = night([[TOAST, 'Тепла мрія']]);
    accept(state, { type: 'SET_MENU', dishIds: [TOAST] });
    expect(chooseDish(state, { type: 'student', budgetMinor: 7500 })?.id).toBe(TOAST);
    expect(chooseDish(state, { type: 'student', budgetMinor: 7400 })).toBeUndefined();
    // Without the substitutes of F06, no mozzarella means no portion.
    state.skills = ['J01'];
    state.batches = state.batches.filter(batch => batch.ingredientId !== 'mozzarella');
    expect(menuPortions(state)).toBe(0);
    state.items = ['auto-stop-list'];
    expect(stopListOf(state)).toEqual([TOAST]);
  });

  it('stays when the book with the base recipe is sold', () => {
    const state = night([[PANCAKES, 'Бабусині']], ['breakfast-book']);
    accept(state, { type: 'SET_MENU', dishIds: ['tea', 'pancakes', PANCAKES] });
    accept(state, { type: 'SELL_ITEM', itemId: 'breakfast-book' });
    expect(state.menu).toEqual(['tea', PANCAKES]);
    expect(knownDishes(state).map(({ id, name }) => [id, name])).toContainEqual([PANCAKES, 'Бабусині']);
    accept(state, { type: 'SET_PRICE', dishId: PANCAKES, priceMinor: 12_000 });
    expect(send(state, { type: 'TRY_VARIANT', variantId: PANCAKES, sequence: state.lab.sequence })).toMatchObject({ accepted: false, reason: 'unknown-variant' });
    expect(loaded(state).menu).toEqual(['tea', PANCAKES]);
  });

  it('can be taught to the cook once mastered', () => {
    const state = night([[TOAST, 'Тепла мрія']]);
    state.skills.push('F07', 'F10');
    state.mastery[TOAST] = 15;
    accept(state, { type: 'HIRE_WORKER', workerId: 'cook-1' });
    accept(state, { type: 'TEACH_DISH', dishId: TOAST });
    expect(state.training.learning).toBe(TOAST);
  });

  /** A guest of this type at table 1, from whom Mira takes the order, fed and paid. */
  function visit(state: GameState, type: 'critic' | 'regular') {
    // Both come from Day 8 on; the stock is a week younger for it.
    state.phase = 'service';
    state.day = 8;
    state.ledger = { openingMinor: state.cashMinor, entries: [] };
    for (const batch of state.batches) if (batch.expiresDay !== null) batch.expiresDay += 7;
    if (type === 'regular') state.regular.lastDay = state.day;
    state.guests = [{ id: 'g8-2', tick: 0, type, budgetMinor: guestTypes.find(({ id }) => id === type)!.budgetMax, returnsDishes: false, substituted: false, greeted: false, warned: false, patience: 2700,
      phase: 'ordering', sinceTick: state.tick, quality: null, ware: null, tableId: 'table-1', cell: { ...startLayout.guestCells.seats['table-1']! }, path: [], stepTicks: 0 }];
    const pause = createPauseController();
    const toTable = (done: () => boolean) => {
      accept(state, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' });
      for (let i = 0; i < 200 && !done(); i++) step(state, pause);
    };
    toTable(() => state.orders.length > 0);
    const { dishId } = state.orders[0]!;
    state.characters[1]!.carrying = { ...plated(100, dishId), platedTick: state.tick };
    takeWares(state);
    toTable(() => !state.characters[1]!.carrying);
    // A critic eats for 40 s.
    for (let i = 0; i < 1000 && state.guests[0]!.phase !== 'paying'; i++) step(state, pause);
    accept(state, { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' });
    for (let i = 0; i < 200 && !state.tally.paid; i++) step(state, pause);
    expect(state.tally.paid).toBe(1);
    loaded(state);
    return dishId;
  }

  it('gives the critic the variation that is cooked here best', () => {
    const state = night([[TOAST, 'Тепла мрія']]);
    state.menu = ['tea', 'toast', TOAST];
    state.mastery[TOAST] = 15;
    expect(visit(state, 'critic')).toBe(TOAST);
    expect(criticColumn(state.reviews)).toMatchObject({ dishId: TOAST });
  });

  it('remembers a variation as the regular’s usual and offers it again', () => {
    const state = night([[TOAST, 'Тепла мрія']]);
    state.menu = [TOAST];
    expect(visit(state, 'regular')).toBe(TOAST);
    expect(state.regular.favorite).toBe(TOAST);
    // With the rest back on the menu, Mira still knows what «як завжди» is.
    const again = night([[TOAST, 'Тепла мрія']]);
    again.menu = ['tea', 'toast', TOAST];
    again.regular = { ...state.regular };
    expect(visit(again, 'regular')).toBe(TOAST);
    expect(again.tally.served).toEqual({ [TOAST]: 1 });
  });

  it('counts the butter in a toast: menu cost, four portions in the basket and the day’s cost', () => {
    const state = night([[TOAST, 'Тепла мрія']]);
    state.batches = [];
    expect(missingForRecipes(state, [findDish('toast')!.ingredients], [])).toEqual(['bread', 'butter', 'cheese'].map(ingredientId => ({ ingredientId, count: 4 })));
    expect(missingForRecipes(state, [findDish(TOAST)!.ingredients], [])).toEqual(['bread', 'butter', 'mozzarella'].map(ingredientId => ({ ingredientId, count: 4 })));
    const sold = ordered(createGameState(1), 'toast');
    accept(sold, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    const pause = createPauseController();
    for (let i = 0; i < 400 && sold.characters[0]!.task; i++) step(sold, pause);
    expect(sold.characters[0]!.carrying).toMatchObject({ dishId: 'toast', costMinor: 2400 });
  });

  it('names each recipe’s steps from its source to the pass', () => {
    expect(recipePath(findDish('tea')!)).toBe('Чайний куток → на плиту → зняти з плити → налити → видача');
    expect(recipePath(findDish('pancakes-milk-cream')!)).toBe('Продукти → збити тісто → на плиту → зняти з плити → викласти → видача');
    expect(recipePath(findDish('pizza')!)).toContain('замісити тісто');
  });

  it('writes the book out in Ukrainian, with no IDs', () => {
    const state = night([[TOAST, 'Тепла мрія'], [PANCAKES, 'Бабусині']], ['breakfast-book']);
    state.mastery[TOAST] = 4;
    state.prices[TOAST] = 9000;
    const text = familyBookText(state);
    expect(text).toContain('1. Тепла мрія\nОснова: Тост із сиром\nЗаміна: сир → моцарела\nПродукти: хліб, масло, моцарела\nПриготування: Продукти → зібрати → на плиту → зняти з плити → викласти → видача');
    expect(text).toContain('Ціна: 90 ₴\nМайстерність: освоєння, подач: 4');
    expect(text).toContain('2. Бабусині');
    expect(text).not.toMatch(/[a-z]/i);
  });
});
