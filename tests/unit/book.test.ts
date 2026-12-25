import { expect, it } from 'vitest';
import { factIds, observe, typical, isCheapVisit, isFastVisit } from '../../src/core/book';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

it('records only with the book, awards XP once, and needs three sightings and a majority', () => {
  const state = createGameState(4);
  expect(factIds).toHaveLength(17);
  observe(state, 'student:returns'); expect(state.book.facts).toEqual({}); expect(state.growth['hero-2'].xp).toBe(0);
  state.skills.push('D01');
  observe(state, 'student:returns'); expect(state.growth['hero-2'].xp).toBe(10);
  observe(state, 'student:returns'); expect(typical(state.book, 'student:returns')).toBe(false);
  observe(state, 'student:returns'); expect(typical(state.book, 'student:returns')).toBe(true);
  expect(state.growth['hero-2'].xp).toBe(10);
  for (let i = 0; i < 3; i++) observe(state, 'student:leaves');
  expect(typical(state.book, 'student:returns')).toBe(false);
  const saved = readSnapshot(createSnapshot(state, 1)); expect(saved.ok).toBe(true);
  if (saved.ok) expect(saved.snapshot.state.book).toEqual(state.book);
});

it('records the chosen liked dish, a served visit and the actual returned or left ware', async () => {
  const { awaitEggs, plated, wantDish } = await import('./waiting');
  const { useTarget } = await import('../../src/core/orders');
  const { advanceGuests, HATCH_CELL } = await import('../../src/core/guests');
  const state = createGameState(2); state.phase = 'service'; state.skills = ['D01'];
  awaitEggs(state); const guest = state.guests[0]!; guest.id = 'g1-2'; guest.phase = 'ordering'; state.orders = [];
  wantDish(state, guest, 'fried-eggs');
  useTarget(state, state.characters[1]!, 'table-1');
  expect(state.book.facts['student:hearty']).toEqual({ count: 1, day: 1 });
  state.characters[1]!.carrying = plated(); useTarget(state, state.characters[1]!, 'table-1');
  expect(state.book.visits.student).toBe(1);
  state.tick = 200; advanceGuests(state);
  expect(state.book.facts['student:returns']).toBeUndefined();
  guest.cell = { ...HATCH_CELL }; guest.path = []; advanceGuests(state);
  expect(state.book.facts['student:returns']).toEqual({ count: 1, day: 1 });
});


it('keeps actual cheap and fast visits at exact boundaries, and refusal is never fast', async () => {
  const { recordOrder, recordDelivery } = await import('../../src/core/book');
  const { awaitEggs } = await import('./waiting');
  const state = createGameState(3); state.skills = ['D01', 'D02']; state.phase = 'service';
  awaitEggs(state); const guest = state.guests[0]!; guest.budgetMinor = 6000;
  const order = state.orders[0]!; order.dishId = 'tea'; order.priceMinor = 3000;
  recordOrder(state, guest, order); recordOrder(state, guest, order);
  expect(state.book.orders).toHaveLength(1);
  expect(isCheapVisit(state.book.orders[0]!)).toBe(true);
  state.tick = 300; recordDelivery(state, order); recordDelivery(state, order);
  expect(state.book.orders[0]!.servedTick).toBe(300);
  expect(isFastVisit(state.book.orders[0]!)).toBe(true);
  const next = { ...order, id: 'g1-2', guestId: 'g1-2', priceMinor: 3001 };
  recordOrder(state, guest, next); state.tick = 601; recordDelivery(state, next);
  expect(isCheapVisit(state.book.orders[1]!)).toBe(false);
  expect(isFastVisit(state.book.orders[1]!)).toBe(false);
  const refused = { ...order, id: 'g1-3', guestId: 'g1-3' }; recordOrder(state, guest, refused);
  expect(isFastVisit(state.book.orders[2]!)).toBe(false);
  expect(state.book.totals.student).toEqual({ dishes: { tea: 3 }, cheap: 2, fast: 1 });
  const saved = readSnapshot(createSnapshot(state, 1)); expect(saved.ok).toBe(true);
  if (saved.ok) expect(saved.snapshot.state.book).toEqual(state.book);
});

it('records a refused order without a delivery and does not repeat the liked fact XP', async () => {
  const { awaitEggs, wantDish } = await import('./waiting');
  const { useTarget, refuseOrder } = await import('../../src/core/orders');
  const state = createGameState(2); state.phase = 'service'; state.skills = ['D01', 'D02'];
  awaitEggs(state); const guest = state.guests[0]!; guest.id = 'g1-2'; guest.phase = 'ordering'; state.orders = [];
  wantDish(state, guest, 'fried-eggs');
  useTarget(state, state.characters[1]!, 'table-1');
  const xp = state.growth['hero-2'].today;
  expect(state.book.orders).toHaveLength(1);
  useTarget(state, state.characters[1]!, 'table-1');
  expect(state.growth['hero-2'].today).toBe(xp);
  refuseOrder(state, guest.id);
  expect(isFastVisit(state.book.orders[0]!)).toBe(false);
  expect(refuseOrder(state, guest.id)).toBe('unknown-order');
  expect(state.growth['hero-2'].today).toBe(xp);
});

const reload = (data: unknown) => {
  const read = readSnapshot(data);
  if (!read.ok) throw new Error(read.reason);
  return read.snapshot.state;
};

/** Days 1 to `day`, one served order each: cheap on odd days, fast on every third. */
async function longGame(day: number) {
  const { recordOrder, recordDelivery } = await import('../../src/core/book');
  const { awaitEggs } = await import('./waiting');
  const state = createGameState(3); state.skills = ['D01', 'D02'];
  const { guests: [guest], orders: [order] } = awaitEggs(createGameState(3));
  for (let n = 1; n <= day; n++) {
    state.day = n;
    const next = { ...order!, id: `g${n}-1`, guestId: `g${n}-1`, dishId: n % 2 ? 'tea' : 'toast', priceMinor: n % 2 ? 3000 : 3001 };
    recordOrder(state, { ...guest!, budgetMinor: 6000 }, next);
    state.tick += n % 3 ? 301 : 300;
    recordDelivery(state, next);
  }
  // A morning lasts at most 60 s, so this one began just now.
  state.phaseStartTick = state.tick;
  return state;
}

it('loads a v29 book with the same totals and only the last 30 days of detail', async () => {
  const state = await longGame(40);
  const old = JSON.parse(JSON.stringify(createSnapshot(state, 1)));
  old.schemaVersion = 29;
  delete old.state.soldItems; delete old.state.loan;
  delete old.state.book.totals;
  const loaded = reload(old);
  expect(loaded.book.totals).toEqual({ student: { dishes: { tea: 20, toast: 20 }, cheap: 20, fast: 13 } });
  expect(loaded.book.orders).toEqual(state.book.orders.slice(10));
  expect(reload(createSnapshot(loaded, 2)).book).toEqual(loaded.book);
});

it('drops the oldest detail on Day 31 and keeps its counts', async () => {
  const { startNextDay } = await import('../../src/core/day');
  const state = await longGame(30);
  const totals = structuredClone(state.book.totals);
  state.day = 29; state.phase = 'night';
  state.book.orders.pop();
  startNextDay(state);
  expect(state.book.orders[0]!.day).toBe(1);
  state.phase = 'night';
  startNextDay(state);
  expect(state.day).toBe(31);
  expect(state.book.orders[0]!.day).toBe(2);
  expect(state.book.orders).toHaveLength(28);
  expect(state.book.totals).toEqual(totals);
});

it('keeps exact counts through a refusal, a late delivery and a replay after reload', async () => {
  const { awaitEggs, plated, takeWares, wantDish } = await import('./waiting');
  const { useTarget, refuseOrder } = await import('../../src/core/orders');
  const { recordOrder, recordDelivery } = await import('../../src/core/book');
  let state = createGameState(2); state.phase = 'service'; state.skills = ['D01', 'D02'];
  awaitEggs(state, 2);
  state.orders = [];
  state.arrivals = [];
  for (const guest of state.guests) {
    guest.phase = 'ordering'; wantDish(state, guest, 'fried-eggs');
  }
  for (const [i, guest] of state.guests.entries()) {
    guest.id = `g1-${i + 2}`;
    useTarget(state, state.characters[1]!, guest.tableId!);
  }
  const [refused, late] = state.guests;
  const order = { ...state.orders[1]! };
  refuseOrder(state, refused!.id);
  state = reload(createSnapshot(state, 1));
  recordOrder(state, state.guests.find(guest => guest.id === late!.id)!, order);
  state.tick = 301;
  const hero = () => state.characters[1]!;
  hero().carrying = plated(); takeWares(state); useTarget(state, hero(), state.guests.find(guest => guest.id === late!.id)!.tableId!);
  state = reload(createSnapshot(state, 2));
  recordOrder(state, state.guests.find(guest => guest.id === late!.id)!, order);
  recordDelivery(state, order);
  expect(state.book.orders.map(visit => visit.servedTick)).toEqual([null, 301]);
  expect(state.book.totals).toEqual({ student: { dishes: { 'fried-eggs': 2 }, cheap: 0, fast: 0 } });
});
