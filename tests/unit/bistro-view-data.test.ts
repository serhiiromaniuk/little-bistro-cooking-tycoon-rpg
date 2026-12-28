import { expect, test } from 'vitest';
import { createSession } from '../../src/app/session';
import { BUILD_MARK_MINOR } from '../../src/core/ledger';
import { knownDishes } from '../../src/core/items';
import { createGameState, type GameState } from '../../src/core/state';
import { createSaveWriter } from '../../src/platform/writer';
import type { BistroData } from '../../src/ui/NightScreen';
import { awaitEggs } from './waiting';

const settle = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

function started(change: (state: GameState) => void) {
  const state = createGameState(1);
  state.story.learned.push('intro', 'first-evening', 'first-helper', 'first-week');
  change(state);
  return state;
}

/** A session on a disk that writes when it is let to, or fails. */
function game(state: GameState) {
  const disk = { full: false, hold: null as null | Promise<void> };
  const writer = createSaveWriter({ write: async () => { await disk.hold; if (disk.full) throw new Error('disk'); } }, null);
  const session = createSession(() => {}, { state, writer });
  let now = 0;
  session.frame(now);
  const run = (ticks: number) => { for (let i = 0; i < ticks; i++) session.frame(now += 100); };
  const go = (targetId: string) => { session.walkTo(targetId); while (session.walking()) run(1); };
  const data = () => JSON.parse(session.bistroSnapshot()) as BistroData;
  const look = () => {
    expect(session.openBistroView()).toBe(true);
    const seen = data();
    session.closeBistroView();
    return seen;
  };
  /** Holds every write until the returned function is called. */
  const holdWrites = () => {
    let release!: () => void;
    disk.hold = new Promise<void>(resolve => { release = resolve; });
    return async () => { release(); disk.hold = null; await writer.drain().catch(() => {}); await settle(); };
  };
  return { session, disk, run, go, data, look, holdWrites };
}

/** One order for eggs, in a till just under the building mark, with the guest book and the report learned. */
const service = () => started(state => {
  awaitEggs(state);
  state.phase = 'service';
  state.skills = ['D01', 'D06'];
  state.cashMinor = BUILD_MARK_MINOR - 100;
  state.ledger.openingMinor = state.cashMinor;
});

const eggs = (data: BistroData) => data.batches.reduce((sum, batch) => sum + (batch.ingredientId === 'eggs' ? batch.count : 0), 0);

test('the view follows cooking, serving and payment, and shows money only once it is saved', async () => {
  const { session, run, go, data, look, holdWrites } = game(service());
  expect(session.bistroSnapshot()).toBe('null');
  const before = look();
  expect(session.bistroSnapshot()).toBe('null');

  go('fridge');
  while (session.heroes()[0]!.task) run(1);
  go('stove');
  run(120);
  const cooking = look();
  expect(eggs(cooking)).toBe(eggs(before) - 1);
  expect(cooking.mastery['fried-eggs']).toBeUndefined();
  go('stove');
  go('counter');
  while (session.heroes()[0]!.task) run(1);
  go('pass');
  session.selectHero('hero-2');
  go('pass');
  go('table-1');
  const served = look();
  expect(served.mastery['fried-eggs']).toBe(1);
  expect(served.book.visits.student).toBe(1);
  expect(served.growth['hero-1'].xp).toBeGreaterThan(before.growth['hero-1'].xp);

  run(431);
  const release = holdWrites();
  go('cash-desk');
  expect(session.openBistroView()).toBe(true);
  const unsaved = data();
  expect(session.cash()).toBe(BUILD_MARK_MINOR - 100);
  expect(unsaved.spending!.paid).toBe(0);
  expect(unsaved.reachedBuildMoney).toBe(false);
  // The guest is paid off in the game, though not yet on disk.
  expect(session.kitchenSnapshot()).toContain('"tickets":[]');
  let told = 0;
  session.subscribe(() => { told += 1; });
  await release();
  expect(told).toBeGreaterThan(0);
  expect(session.cash()).toBeGreaterThan(BUILD_MARK_MINOR);
  expect(data().spending!.paid).toBe(1);
  expect(data().reachedBuildMoney).toBe(true);
});

test('a payment that was not written stays out of the view until the retry', async () => {
  const state = service();
  Object.assign(state.guests[0]!, { phase: 'paying', tableId: null, cell: { x: 9, y: 6 } });
  state.activeCharacterId = 'hero-2';
  state.characters[1]!.cell = { x: 10, y: 5 };
  const { session, disk, data, holdWrites } = game(state);
  await settle();
  disk.full = true;
  const release = holdWrites();
  session.walkTo('cash-desk');
  expect(session.openBistroView()).toBe(true);
  await release();
  expect(session.saveFailed()).toBe(true);
  expect(data().spending!.paid).toBe(0);
  expect(session.cash()).toBe(BUILD_MARK_MINOR - 100);
  disk.full = false;
  await session.retrySave();
  expect(data().spending!.paid).toBe(1);
  expect(session.cash()).toBeGreaterThan(BUILD_MARK_MINOR);
});

test('the view cannot open while a new phase is being saved, and then shows that phase', async () => {
  const { session, run, holdWrites, look } = game(started(state => { state.tick = 599; }));
  await settle();
  const release = holdWrites();
  run(1);
  expect(session.snapshot().phase).toBe('service');
  expect(session.openBistroView()).toBe(false);
  expect(session.bistroSnapshot()).toBe('null');
  await release();
  expect(look().phase).toBe('service');
});

test('the daytime view keeps the saved shift when the next morning has a different option', () => {
  const state = started(state => { state.devShift = 1; });
  const session = createSession(() => {}, { state, devShift: 2 });
  expect(session.openBistroView()).toBe(true);
  expect(JSON.parse(session.bistroSnapshot()).devShift).toBe(1);
});

test('by day the menu knows today\'s recipes, and what is on its way is apart from the stock', () => {
  const state = started(change => {
    change.phase = 'service';
    change.day = 2;
    change.deliveries = [{ supplierId: 'farmer', day: 3, batches: [{ id: 'due', ingredientId: 'tomato', count: 4, unitCostMinor: 500, expiresDay: 6 }] }];
  });
  const data = game(state).look();
  expect(knownDishes(data).map(({ id }) => id)).toEqual(knownDishes(state).map(({ id }) => id));
  expect(knownDishes(data).length).toBeLessThan(knownDishes({ ...state, phase: 'night' }).length);
  expect(data.menu).toEqual(state.menu);
  expect(data.batches).toEqual(state.batches);
  expect(data.deliveries).toEqual(state.deliveries);
});

test('closing the view after an interruption still tells the screen', () => {
  const { session } = game(started(() => {}));
  expect(session.openBistroView()).toBe(true);
  session.interrupt('blur');
  let told = 0;
  session.subscribe(() => { told += 1; });
  session.closeBistroView();
  expect(told).toBeGreaterThan(0);
  expect(session.bistroSnapshot()).toBe('null');
});
