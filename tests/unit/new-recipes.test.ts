// A new recipe is announced by a card at night (docs/Playtest1.md (a) 1).
import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { dispatch, type Command } from '../../src/core/commands';
import { recipeCards } from '../../src/core/newRecipes';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import type { BasketLine } from '../../src/core/stock';
import { sectionsOf } from '../../src/core/story';
import { createSnapshot, readSnapshot, type SaveEnvelope } from '../../src/platform/snapshot';
import { createSaveWriter } from '../../src/platform/writer';

const BOTH = [['salad', 'pasta'], ['pasta', 'salad']];
const settle = () => new Promise<void>(resolve => { setTimeout(resolve, 0); });

/** The night after Day 2 with both cards still up: the salad's was never answered in this state. */
function night(change: Partial<GameState> = {}): GameState {
  const state = createGameState(1);
  Object.assign(state, { day: 2, phase: 'night' }, change);
  return state;
}
const send = (state: GameState, command: Command) => dispatch(state, createPauseController(), command);
const cards = (state: GameState) => recipeCards(state).map(({ id }) => id);

function game(state: GameState, disk = { full: false }) {
  const saved: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async snapshot => { if (disk.full) throw new Error('disk'); saved.push(snapshot); } }, null);
  const session = createSession(() => {}, { state, writer });
  const view = () => JSON.parse(session.nightSnapshot()) as { basket: BasketLine[]; menu: string[]; pending: boolean };
  const held = (id: string) => view().basket.find(line => line.ingredientId === id)?.count ?? 0;
  /** What a reload reads: the last save, through the same check as a stored one. */
  const stored = () => { const read = readSnapshot(saved.at(-1)); if (!read.ok) throw new Error(read.reason); return read.snapshot.state; };
  return { session, view, held, stored, saved };
}

describe('the cards', () => {
  it('announces what Lev learns for tomorrow and nothing he has cooked from the start', () => {
    const first = createGameState(1);
    first.phase = 'night';
    expect(cards(first)).toEqual(['salad']);
    expect(cards({ ...first, phase: 'morning' })).toEqual([]);
    expect(cards(night())).toEqual(['salad', 'pasta']);
  });

  it.each(BOTH)('fills the basket for both dishes, %s first', async (one, other) => {
    const { session, view, held } = game(night());
    for (const id of [one, other]) { session.acceptRecipe(id!); await settle(); }
    expect(view().menu).toEqual(expect.arrayContaining(['salad', 'pasta']));
    expect([held('tomato'), held('oil'), held('cucumber'), held('pasta')]).toEqual([8, 8, 4, 4]);
  });

  it.each(BOTH)('subtracts the stock, the morning delivery and the basket once, %s first', async (one, other) => {
    const state = night();
    state.batches.push({ id: 'fresh', ingredientId: 'tomato', count: 2, unitCostMinor: 0, expiresDay: 3 });
    state.batches.push({ id: 'spoiling', ingredientId: 'tomato', count: 9, unitCostMinor: 0, expiresDay: 2 });
    state.deliveries.push({ supplierId: 'market', day: 3, batches: [{ id: 'due', ingredientId: 'tomato', count: 1, unitCostMinor: 0, expiresDay: 4 }] });
    const { session, held } = game(state);
    session.changeBasket('tomato', 1);
    for (const id of [one, other]) { session.acceptRecipe(id!); await settle(); }
    // 8 needed, 2 fresh and 1 on its way: with the one put in by hand, 5 in the basket.
    expect(held('tomato')).toBe(5);
  });

  it('keeps the sum right over a reload between the cards, and the needs after the last one', async () => {
    const before = game(night());
    before.session.acceptRecipe('salad');
    await settle();

    const between = game(before.stored());
    expect([between.held('tomato'), between.held('oil')]).toEqual([4, 4]);
    expect(cards(before.stored())).toEqual(['pasta']);
    between.session.acceptRecipe('pasta');
    await settle();
    expect([between.held('tomato'), between.held('oil')]).toEqual([8, 8]);

    const after = game(between.stored());
    expect([after.held('tomato'), after.held('oil')]).toEqual([8, 8]);
    expect(cards(between.stored())).toEqual([]);
    after.session.purchaseBasket();
    await settle();
    expect(after.view().basket).toEqual([]);
    expect(game(after.stored()).view().basket).toEqual([]);
  });

  it('fills the basket once, after a failed save and its retry', async () => {
    const disk = { full: true };
    const { session, view, held, stored } = game(night(), disk);
    session.acceptRecipe('salad');
    session.acceptRecipe('salad');
    await settle();
    expect(session.saveFailed()).toBe(true);
    expect(view()).toMatchObject({ basket: [], pending: true });
    await expect(session.retrySave()).rejects.toThrow('disk');
    expect(view().basket).toEqual([]);
    disk.full = false;
    await session.retrySave();
    await settle();
    expect([held('tomato'), held('cucumber'), held('oil')]).toEqual([4, 4, 4]);
    expect(stored().menu.filter(id => id === 'salad')).toEqual(['salad']);
  });

  it('keeps the dish and the basket when the till is too small for them', async () => {
    const state = night({ cashMinor: 100 });
    state.ledger.openingMinor = 100;
    const { session, view, held, stored } = game(state);
    session.acceptRecipe('salad');
    await settle();
    session.purchaseBasket();
    await settle();
    expect(session.cash()).toBe(100);
    expect(held('tomato')).toBe(4);
    expect(view().menu).toContain('salad');
    expect(stored().newRecipes.unbought).toBe(true);
  });

  it('announces a dish of the family book', async () => {
    const state = night({ skills: ['J01'], lab: { sequence: 1, latest: null, book: [{ variantId: 'salad-cucumber-basil', name: 'Зелений' }] } });
    state.newRecipes.announced.push('salad', 'pasta');
    expect(recipeCards(state).map(({ name }) => name)).toEqual(['Зелений']);
    const { session, view, held } = game(state);
    // The family book's comic comes first, as it does after naming the dish.
    session.closeComic();
    session.acceptRecipe('salad-cucumber-basil');
    await settle();
    expect(view().menu).toContain('salad-cucumber-basil');
    expect([held('tomato'), held('basil'), held('oil'), held('cucumber')]).toEqual([4, 4, 4, 0]);
  });

  it('asks only once: not after «Не зараз», a night left without an answer, or a book sold and bought back', () => {
    const state = night();
    expect(send(state, { type: 'DECLINE_RECIPE', dishId: 'salad' }).accepted).toBe(true);
    expect(send(state, { type: 'ACCEPT_RECIPE', dishId: 'salad' }).accepted).toBe(false);
    expect(state.menu).not.toContain('salad');
    expect(cards(state)).toEqual(['pasta']);
    expect(send(state, { type: 'START_NEXT_DAY' }).accepted).toBe(true);
    expect(cards({ ...state, phase: 'night' })).not.toContain('pasta');

    const reader = night({ skills: ['F05'], cashMinor: 200_000 });
    reader.ledger.openingMinor = 200_000;
    reader.newRecipes.announced.push('salad', 'pasta');
    expect(send(reader, { type: 'BUY_ITEM', itemId: 'italian-book' }).accepted).toBe(true);
    expect(cards(reader)).toContain('caprese');
    send(reader, { type: 'SELL_ITEM', itemId: 'italian-book' });
    send(reader, { type: 'BUY_ITEM', itemId: 'italian-book' });
    expect(cards(reader)).toEqual([]);
  });
});

describe('the mark on «Меню»', () => {
  const marked = (state: GameState) => sectionsOf(state).sections.find(({ id }) => id === 'menu')!.isNew;

  it('stays over «Не зараз» and the morning until «Меню» is opened, and survives a save', () => {
    const state = night();
    expect(marked(state)).toBe(true);
    send(state, { type: 'DECLINE_RECIPE', dishId: 'salad' });
    send(state, { type: 'DECLINE_RECIPE', dishId: 'pasta' });
    send(state, { type: 'START_NEXT_DAY' });
    state.phase = 'night';
    const read = readSnapshot(createSnapshot(state, 1));
    expect(read.ok && marked(read.snapshot.state)).toBe(true);
    expect(send(state, { type: 'OPEN_SECTION', section: 'menu' }).events).toEqual([{ type: 'SECTION_OPENED', section: 'menu' }]);
    expect(marked(state)).toBe(false);
    expect(send(state, { type: 'OPEN_SECTION', section: 'menu' }).changed).toBe(false);
  });

  it('refuses a broken list in a save', () => {
    const save = createSnapshot(night(), 1);
    for (const broken of [{ seen: ['nothing'] }, { announced: ['tea', 'tea'] }, { accepted: ['salad'] }, { unbought: 1 }]) {
      expect(readSnapshot({ ...save, state: { ...save.state, newRecipes: { ...save.state.newRecipes, ...broken } } }), JSON.stringify(broken)).toEqual({ ok: false, reason: 'corrupt' });
    }
  });
});
