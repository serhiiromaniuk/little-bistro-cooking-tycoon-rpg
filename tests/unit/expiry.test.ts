// Bought food has a last day (TR §3.3 «T25 expiry»).
import { describe, expect, it } from 'vitest';
import { ingredients, type IngredientId } from '../../src/content/ingredients';
import { dispatch, type Command } from '../../src/core/commands';
import { dayReport, loanOffered, menuPortions, suppliesOffered, todayRecord } from '../../src/core/day';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import { addSupplies, expiryOf, type Batch } from '../../src/core/stock';
import { adviceOf, explanationOf, hintOf } from '../../src/core/story';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const send = (state: GameState, command: Command) => dispatch(state, createPauseController(), command);

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw new Error(`rejected: ${result.reason}`);
  expect(result.snapshot.state).toStrictEqual(state);
  return result.snapshot.state;
}

const batch = (ingredientId: IngredientId, count: number, expiresDay: number | null, id = `test-${ingredientId}`): Batch =>
  ({ id, ingredientId, count, unitCostMinor: ingredients.find(item => item.id === ingredientId)!.unitCostMinor, expiresDay });

/** The night of this day, with this much in the till and in the stock. */
function night(day: number, batches: Batch[], cashMinor = 90_000): GameState {
  const state = createGameState(1);
  Object.assign(state, { day, phase: 'night', batches, cashMinor, ledger: { openingMinor: cashMinor, entries: [] } });
  return state;
}

const stock = (state: GameState) => state.batches.map(({ id, count }) => [id, count]);
const waste = (state: GameState) => state.ledger.entries.filter(entry => entry.kind === 'waste').map(entry => [entry.entityId, entry.amountMinor]);

describe('the last day of a batch', () => {
  it('is the night it was bought plus the shelf life, and night 0 for the starting stock', () => {
    const state = createGameState(1);
    expect(Object.fromEntries(state.batches.map(({ ingredientId, expiresDay }) => [ingredientId, expiresDay])))
      .toEqual({ tea: null, water: null, bread: 2, cheese: 7, eggs: 7, butter: 10 });
    Object.assign(state, { day: 4, phase: 'night' });
    send(state, { type: 'BUY_STOCK', supplierId: 'market', lines: [{ ingredientId: 'bread', count: 1 }, { ingredientId: 'milk', count: 1 }, { ingredientId: 'flour', count: 1 }] });
    expect(state.batches.slice(-3).map(({ expiresDay }) => expiresDay)).toEqual([6, 7, null]);
    expect(reload(state)).toEqual(state);
  });

  it('can still be used on it, and is written off once the next morning', () => {
    // Bread on its last day, bread with a day to go, and tomatoes past none.
    let state = night(5, [batch('bread', 3, 5, 'old'), batch('bread', 2, 6, 'new'), batch('tomato', 4, 9), batch('tea', 1, null), batch('milk', 0, 5)]);
    state = reload(state);
    expect(send(state, { type: 'START_NEXT_DAY' }).accepted).toBe(true);
    expect(stock(state)).toEqual([['new', 2], ['test-tomato', 4], ['test-tea', 1]]);
    expect(waste(state)).toEqual([['old', 2100]]);
    expect(state.tally.wasted).toEqual({ expired: 2100 });
    // It costs the new day, not the till.
    expect([state.cashMinor, state.ledger.openingMinor]).toEqual([90_000, 90_000]);
    expect(dayReport(todayRecord(state))).toMatchObject({ wasteMinor: 2100, resultMinor: -2100 });

    const written = structuredClone(state);
    expect(send(state, { type: 'START_NEXT_DAY' })).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    expect(state).toEqual(written);
    state = reload(state);
    expect(send(state, { type: 'START_NEXT_DAY' })).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    expect(waste(state)).toEqual([['old', 2100]]);

    // The close of that day and the next morning leave the written-off food alone.
    state.phase = 'night';
    send(state, { type: 'START_NEXT_DAY' });
    expect(state.history.at(-1)).toMatchObject({ day: 6, wasteMinor: 2100, tally: { wasted: { expired: 2100 } } });
    expect(waste(state)).toEqual([['new', 1400]]);
    expect(reload(state)).toEqual(state);
  });

  it('leaves the free supplies to their own rule', () => {
    const state = night(9, []);
    addSupplies(state.batches, 9);
    send(state, { type: 'START_NEXT_DAY' });
    expect(state.batches).toHaveLength(5);
    expect(waste(state)).toEqual([]);
  });

  it('is refused in a save when no game could have set it', () => {
    for (const damaged of [batch('bread', 1, null), batch('bread', 1, 8), batch('bread', 1, 1), batch('tea', 1, 5), { ...batch('bread', 1, 5), expiresDay: 4.5 }]) {
      expect(readSnapshot(createSnapshot(night(5, [damaged]), 1))).toEqual({ ok: false, reason: 'corrupt' });
    }
  });
});

describe('a night with food on its last day', () => {
  const allExpiring = () => [batch('bread', 9, 5), batch('cheese', 9, 5), batch('eggs', 9, 5), batch('butter', 9, 5)];

  it('counts none of it for tomorrow, and is offered the loan', () => {
    const state = night(5, allExpiring(), 10_000);
    expect(menuPortions(state)).toBe(0);
    expect(loanOffered(state)).toBe(true);
    expect(loanOffered(night(4, allExpiring(), 10_000))).toBe(false);
    expect(send(state, { type: 'TAKE_LOAN' }).accepted).toBe(true);
  });

  it('is offered the free supplies when there is no loan to be had', () => {
    const state = night(5, allExpiring(), 10_000);
    state.loan = { borrowedDay: 4, owedMinor: 40_000, repaidDay: null };
    expect(suppliesOffered(state)).toBe(true);
    expect(send(state, { type: 'TAKE_SUPPLIES' }).accepted).toBe(true);
    send(state, { type: 'START_NEXT_DAY' });
    expect(state.batches.every(({ emergency }) => emergency)).toBe(true);
    expect(state.tally.wasted.expired).toBe(9 * (700 + 1100 + 1800 + 600));
  });

  it('hints at buying what will be gone by morning', () => {
    const state = night(5, [batch('tea', 9, null), batch('water', 9, null), batch('bread', 9, 5), batch('cheese', 9, 9), batch('eggs', 9, 9), batch('butter', 9, 9)]);
    expect(hintOf(state)).toMatchObject({ lessonId: 'stock', targetId: 'bread' });
    state.batches[2]!.expiresDay = 6;
    expect(hintOf(state)?.lessonId).not.toBe('stock');
  });
});

describe('the first expired food', () => {
  function morning(): GameState {
    const state = night(5, [batch('bread', 3, 5)]);
    state.story.learned = ['open'];
    send(state, { type: 'START_NEXT_DAY' });
    return state;
  }

  it('is explained once', () => {
    const state = morning();
    expect(explanationOf(state)).toBe('expired');
    expect(send(state, { type: 'SKIP_HINT', lessonId: 'expired' }).accepted).toBe(true);
    expect(explanationOf(reload(state))).not.toBe('expired');
  });

  it('has its cause in the advice of the fifth evening, with no dish to name', () => {
    const state = morning();
    Object.assign(state, { day: 5, phase: 'evening' });
    expect(adviceOf(state)!.text).toBe('Списано 21 ₴: прострочено на 21 ₴. Купуй стільки, скільки продаси до кінця строку.');
  });
});
