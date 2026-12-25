import { describe, expect, it } from 'vitest';
import { items } from '../../src/content/items';
import { validateItems } from '../../scripts/validate-content';
import { dispatch, type Command } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs } from './waiting';

const send = (state: ReturnType<typeof createGameState>, command: Command) => dispatch(state, createPauseController(), command);

describe('night equipment and menu', () => {
  it.each(items)('buys $id once and retains it after a reload', item => {
    const state = createGameState(1); state.phase = 'night'; state.skills.push('F05', 'F01', 'F14', 'D03', 'D11'); state.cashMinor = 300_000; state.ledger.openingMinor = 300_000;
    expect(send(state, { type: 'BUY_ITEM', itemId: item.id }).accepted).toBe(true);
    expect(state.cashMinor).toBe(300_000 - item.priceMinor);
    expect(state.ledger.entries).toMatchObject([{ kind: 'equipment', amountMinor: item.priceMinor, entityId: item.id }]);
    const loaded = readSnapshot(createSnapshot(state, 1));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) throw Error('save rejected');
    for (const s of [state, loaded.snapshot.state]) {
      const before = structuredClone(s);
      expect(send(s, { type: 'BUY_ITEM', itemId: item.id })).toMatchObject({ accepted: false, reason: 'already-owned' });
      expect(s).toEqual(before);
    }
  });
  it('rejects day, insufficient money and invalid requests without changing state', () => {
    const s = createGameState(1);
    for (const [phase, cash, id, reason] of [['morning', 90000, 'chalkboard', 'wrong-phase'], ['night', 0, 'chalkboard', 'not-enough-money'], ['night', 90000, 'unknown', 'unknown-item']] as const) {
      s.phase = phase; s.cashMinor = cash;
      const before = structuredClone(s);
      expect(send(s, { type: 'BUY_ITEM', itemId: id })).toMatchObject({ accepted: false, reason });
      expect(s).toEqual(before);
    }
  });
  it.each([['breakfast-book', 'F05'], ['pro-knife', 'F01'], ['e-queue', 'D11']])('sells %s only with the skill %s', (itemId, skillId) => {
    const s = createGameState(1); s.phase = 'night'; s.cashMinor = s.ledger.openingMinor = 150_000;
    const before = structuredClone(s);
    expect(send(s, { type: 'BUY_ITEM', itemId })).toMatchObject({ accepted: false, reason: 'skill-locked' });
    expect(s).toEqual(before);
    // With D03, which D11 stands on.
    s.skills.push('D03', skillId);
    expect(send(s, { type: 'BUY_ITEM', itemId }).accepted).toBe(true);
  });
  it('requires a nonempty, unique menu of known dishes at night', () => {
    const s = createGameState(1);
    expect(send(s, { type: 'SET_MENU', dishIds: ['tea'] })).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    s.phase = 'night';
    for (const [dishIds, reason] of [[[], 'empty-menu'], [['soup'], 'unknown-dish'], [['tea', 'tea'], 'duplicate-dish']] as const) {
      const before = structuredClone(s);
      expect(send(s, { type: 'SET_MENU', dishIds: [...dishIds] })).toMatchObject({ accepted: false, reason });
      expect(s).toEqual(before);
    }
    expect(send(s, { type: 'SET_MENU', dishIds: ['toast'] }).accepted).toBe(true);
    expect(readSnapshot(createSnapshot(s, 1))).toMatchObject({ ok: true, snapshot: { state: { menu: ['toast'] } } });
  });
  it('takes a crossed-out dish off the menu without breaking the save', () => {
    const s = createGameState(1);
    Object.assign(s, { phase: 'night', items: ['chalkboard'], stopList: ['tea', 'toast'] });
    expect(send(s, { type: 'SET_MENU', dishIds: ['tea', 'fried-eggs'] }).accepted).toBe(true);
    expect(s.stopList).toEqual(['tea']);
    expect(readSnapshot(createSnapshot(s, 1)).ok).toBe(true);
  });
  it('validates equipment content', () => {
    expect(validateItems(items)).toEqual([]);
    expect(validateItems([items[0]!, items[0]!, { id: '', name: '', priceMinor: -1 }])).toHaveLength(2);
    expect(validateItems([{ ...items[0]!, requires: 'D99' }])).toEqual(['breakfast-book: unknown skill D99']);
  });
});

it('sets whole prices within the recommended bounds atomically and saves them', () => {
  const s = createGameState(1);
  const cmd = (priceMinor: number) => send(s, { type: 'SET_PRICE', dishId: 'tea', priceMinor });
  expect(cmd(2400)).toMatchObject({ accepted: false, reason: 'wrong-phase' });
  s.phase = 'night';
  for (const value of [2300, 4600, 2401, NaN]) {
    const before = structuredClone(s);
    expect(cmd(value)).toMatchObject({ accepted: false, reason: 'invalid-price', changed: false });
    expect(s).toEqual(before);
  }
  expect(cmd(2400).accepted).toBe(true);
  expect(cmd(4500).accepted).toBe(true);
  expect(readSnapshot(createSnapshot(s, 1))).toMatchObject({ ok: true, snapshot: { state: { prices: { tea: 4500 } } } });
});


it('requires F05, then unlocks pancakes once without supplying ingredients', () => {
  const s = createGameState(1); s.phase = 'night';
  const before = structuredClone(s);
  expect(send(s, { type: 'BUY_ITEM', itemId: 'breakfast-book' })).toMatchObject({ accepted: false, reason: 'skill-locked' });
  expect(s).toEqual(before);
  expect(send(s, { type: 'SET_MENU', dishIds: ['pancakes'] })).toMatchObject({ accepted: false, reason: 'unknown-dish' });
  s.skills.push('F05');
  const batches = structuredClone(s.batches);
  expect(send(s, { type: 'BUY_ITEM', itemId: 'breakfast-book' }).accepted).toBe(true);
  expect(s.batches).toEqual(batches);
  expect(s.growth['hero-1'].today).toBe(25);
  expect(send(s, { type: 'SET_MENU', dishIds: ['pancakes'] }).accepted).toBe(true);
  const save = readSnapshot(createSnapshot(s, 1));
  expect(save.ok).toBe(true);
  if (!save.ok) throw Error('save rejected');
  expect(send(save.snapshot.state, { type: 'BUY_ITEM', itemId: 'breakfast-book' })).toMatchObject({ accepted: false, reason: 'already-owned' });
  expect(save.snapshot.state.growth['hero-1'].today).toBe(25);
});

it('migrates the old price map with the recommended pancake price', () => {
  const old = JSON.parse(JSON.stringify(createSnapshot(createGameState(1), 1)));
  old.schemaVersion = 23;
  delete old.state.book.orders;
  delete old.state.book.totals;
  delete old.state.dishwasher;
  delete (old.state.stations as any).stove2;
  delete old.state.prices.pancakes;
  const loaded = readSnapshot(old);
  expect(loaded.ok).toBe(true);
  if (loaded.ok) expect(loaded.snapshot.state.prices.pancakes).toBe(9500);
});

it('exposes the second stove only after buying it for 800 hryvnias', () => {
  const state = createGameState(1);
  const walk = () => send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'stove2' });
  expect(walk()).toMatchObject({ accepted: false, reason: 'unknown-target' });
  state.phase = 'night';
  expect(send(state, { type: 'BUY_ITEM', itemId: 'second-burner' }).accepted).toBe(true);
  expect(state.cashMinor).toBe(10_000);
  state.phase = 'morning';
  awaitEggs(state);
  expect(walk().accepted).toBe(true);
});
