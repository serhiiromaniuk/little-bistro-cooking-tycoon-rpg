import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { demandOffsets, flow } from '../../src/core/demand';
import { advanceGuests, planDay, type Guest } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const pause = createPauseController();
function service(seed = 1) { const state = createGameState(seed); state.phase = 'service'; planDay(state); return state; }
function guest(id: string, phase: Guest['phase'], patience: number, tableId: string | null = null): Guest {
  return { id, tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, patience, phase, tableId,
    cell: phase === 'ordering' ? { x: 9, y: tableId === 'table-1' ? 2 : 5 } : { x: 10, y: 2 }, path: [], stepTicks: 0, quality: null, ware: null, sinceTick: 0 };
}

describe('guest service', () => {
  it('draws the same day from the same seed and a different day from another', () => {
    expect(service(42).arrivals).toEqual(service(42).arrivals);
    expect(service(42).arrivals).not.toEqual(service(43).arrivals);
  });
  it('opens a game with a grandma who asks for tea and hands the cup back', () => {
    for (let seed = 0; seed < 100; seed++) {
      const state = service(seed);
      expect(state.arrivals[0]).toMatchObject({ id: 'g1-1', type: 'grandma', returnsDishes: true, patience: 3600 });
      expect(state.arrivals[0]!.budgetMinor).toBeGreaterThanOrEqual(5000);
      state.arrivals = state.arrivals.slice(0, 1);
      for (let tick = 0; tick < 100; tick++) step(state, pause);
      expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' }).accepted).toBe(true);
      for (let tick = 0; tick < 40; tick++) step(state, pause);
      expect(state.orders).toMatchObject([{ guestId: 'g1-1', dishId: 'tea' }]);
    }
  });
  it('leaves the other seven guests of a seed as they were before the first one was scripted', () => {
    const state = service(42);
    expect(state.rngState).toBe(943965397);
    // Drawn by the build before the script, from seed 42.
    expect(state.arrivals.slice(1)).toEqual([
    { id: 'g1-2', tick: 705, type: 'grandma', budgetMinor: 8760, returnsDishes: true, patience: 3600 },
    { id: 'g1-3', tick: 1457, type: 'student', budgetMinor: 7286, returnsDishes: true, patience: 2700 },
    { id: 'g1-4', tick: 2043, type: 'student', budgetMinor: 7903, returnsDishes: false, patience: 2700 },
    { id: 'g1-5', tick: 2874, type: 'grandma', budgetMinor: 8620, returnsDishes: false, patience: 3600 },
    { id: 'g1-6', tick: 3566, type: 'grandma', budgetMinor: 5759, returnsDishes: false, patience: 3600 },
    { id: 'g1-7', tick: 4188, type: 'student', budgetMinor: 6740, returnsDishes: true, patience: 2700 },
    { id: 'g1-8', tick: 4999, type: 'grandma', budgetMinor: 5133, returnsDishes: false, patience: 3600 },
    ]);
    // Day 2 has no script.
    const later = createGameState(42);
    Object.assign(later, { day: 2, phase: 'service' });
    const types = new Set(Array.from({ length: 30 }, () => { planDay(later); return later.arrivals[0]!.type; }));
    expect(types.size).toBe(2);
  });
  it('spreads the eight guests of Day 1 over the whole service', () => {
    for (let seed = 0; seed < 100; seed++) {
      const ticks = service(seed).arrivals.map(arrival => arrival.tick);
      expect(ticks[0]).toBe(20);
      [20, 700, 1400, 2000, 2700, 3400, 4100, 4800].forEach((offset, i) => {
        expect(ticks[i]).toBeGreaterThanOrEqual(offset);
        expect(ticks[i]).toBeLessThan(offset + 200);
      });
    }
  });
  it('never reserves a table twice across 100 complete days', () => {
    for (let seed = 0; seed < 100; seed++) {
      const state = service(seed);
      for (let tick = 0; tick < 6000; tick++) {
        step(state, pause);
        const tables = state.guests.flatMap(g => g.tableId ? [g.tableId] : []);
        expect(new Set(tables).size).toBe(tables.length);
      }
    }
  });
  it('turns an arrival away when all three queue places are full', () => {
    const state = service(); state.arrivals = [{ ...state.arrivals[0], tick: 1 }]; state.tick = 1;
    state.guests = [guest('g1-2', 'ordering', 100, 'table-1'), guest('g1-3', 'ordering', 100, 'table-2'), ...[4, 5, 6].map(n => guest(`g1-${n}`, 'queue', 100))];
    expect(advanceGuests(state)).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-1', reason: 'full' });
  });
  it('charges queue one and ordering two, leaving on the exact zero tick and seats the next guest', () => {
    const state = service(); state.arrivals = []; state.guests = [guest('g1-1', 'ordering', 3, 'table-1'), guest('g1-2', 'ordering', 100, 'table-2'), guest('g1-3', 'queue', 4)];
    expect(advanceGuests(state)).toEqual([]);
    expect(state.guests[0].patience).toBe(1); expect(state.guests[2].patience).toBe(3);
    expect(advanceGuests(state)).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-1', reason: 'service' });
    expect(state.guests.find(g => g.id === 'g1-3')).toMatchObject({ phase: 'to-table', tableId: 'table-1', patience: 2 });
    const q = service(); q.arrivals = []; q.guests = [guest('g1-1', 'ordering', 100, 'table-1'), guest('g1-2', 'ordering', 100, 'table-2'), guest('g1-3', 'queue', 2)];
    expect(advanceGuests(q)).toEqual([]);
    expect(advanceGuests(q)).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-3', reason: 'queue' });
  });
  it('closes up the queue without two guests on one cell or a jump', () => {
    const state = service(); state.arrivals = [];
    state.guests = [guest('g1-1', 'ordering', 3, 'table-1'), guest('g1-2', 'ordering', 900, 'table-2'),
      { ...guest('g1-3', 'queue', 900), cell: { x: 10, y: 2 } }, { ...guest('g1-4', 'queue', 900), cell: { x: 10, y: 1 } }];
    advanceGuests(state); advanceGuests(state);
    state.arrivals = [{ id: 'g1-5', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 900 }];
    let before = state.guests.find(g => g.id === 'g1-4')!.cell;
    for (let tick = 0; tick < 30; tick++) {
      advanceGuests(state);
      const next = state.guests.find(g => g.id === 'g1-4')!.cell;
      expect(Math.abs(next.x - before.x) + Math.abs(next.y - before.y)).toBeLessThanOrEqual(1);
      before = next;
    }
    expect(state.guests.filter(g => g.phase === 'queue').map(g => g.cell)).toEqual([{ x: 10, y: 2 }, { x: 10, y: 1 }]);
  });
  it('round trips each live phase and continues identically', () => {
    const state = service(); const seen = new Set<string>();
    for (let i = 0; i < 6000 && seen.size < 4; i++) {
      step(state, pause);
      for (const g of state.guests) if (!seen.has(g.phase)) {
        seen.add(g.phase);
        const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
        expect(result.ok).toBe(true);
        if (result.ok) { expect(result.snapshot.state).toEqual(state); const copy = structuredClone(state); step(copy, pause); step(result.snapshot.state, pause); expect(result.snapshot.state).toEqual(copy); }
      }
    }
    expect([...seen].sort()).toEqual(['leaving', 'ordering', 'queue', 'to-table']);
  });
});

it('plans twelve ordered Day 2 arrivals deterministically', () => {
  const make = (seed: number) => { const s = createGameState(seed); s.day = 2; s.phase = 'service'; planDay(s); return s; };
  for (let seed = 0; seed < 100; seed++) {
    const s = make(seed);
    expect(s.arrivals).toEqual(make(seed).arrivals);
    expect(s.arrivals).toHaveLength(12);
    expect(s.arrivals[11].id).toBe('g2-12');
    expect(s.arrivals.every((a, i) => a.tick < 7200 && (!i || a.tick > s.arrivals[i - 1].tick))).toBe(true);
    expect(readSnapshot(createSnapshot(s, 1)).ok).toBe(true);
    const last = s.arrivals[11]; s.arrivals = [last]; s.tick = last.tick; advanceGuests(s);
    expect(s.guests[0].id).toBe('g2-12');
    expect(readSnapshot(createSnapshot(s, 1)).ok).toBe(true);
  }
});

it('adds exactly 15% of full patience when the guest sits, once, and preserves it on reload', () => {
  const state = service(); state.arrivals = []; state.items = ['comfy-chairs'];
  state.guests = [guest('g1-1', 'to-table', 2600, 'table-1')];
  state.guests[0]!.cell = { x: 9, y: 2 };
  expect(advanceGuests(state)).toContainEqual({ type: 'GUEST_SEATED', guestId: 'g1-1', tableId: 'table-1' });
  expect(state.guests[0]!.patience).toBe(2600 + 2700 * 0.15);
  const loaded = readSnapshot(createSnapshot(state, 1));
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw Error('save rejected');
  advanceGuests(loaded.snapshot.state);
  expect(loaded.snapshot.state.guests[0]!.patience).toBe(3003);
});

it('uses the size of the selected menu for the next day demand', () => {
  const all = createGameState(4); all.day = 2; all.phase = 'service'; planDay(all);
  const one = createGameState(4); one.day = 2; one.phase = 'service'; one.menu = ['tea']; planDay(one);
  expect(one.arrivals.length).toBeLessThan(all.arrivals.length);
});

describe('demand by reputation', () => {
  const dayTwo = (reputation: number) => { const state = service(); state.day = 2; state.reputation = reputation; planDay(state); return state.arrivals.length; };

  it('plans the day from the rating the last one ended with', () => {
    expect([0, 6500, 10_000].map(dayTwo)).toEqual([6, 12, 15]);
  });

  it('holds the flow at 1.8 guests per table and hour at a rating of 100', () => {
    // Without the cap the noon wave would bring 3.8 an hour to the two tables.
    expect(flow(100, 3, 2, 12 * 60)).toBe(3.6);
    expect(flow(100, 8, 2, 18 * 60)).toBe(3.6);
    expect(flow(100, 3, 1, 12 * 60)).toBe(1.8);
    // 12:00 to 14:00: at the cap a guest is due every 333 ticks, without it every 315.
    const noon = demandOffsets(100, 3, 2, 7200).filter(tick => tick > 3600 && tick <= 6000);
    expect(noon.length).toBeGreaterThan(5);
    noon.slice(1).forEach((tick, i) => expect(tick - noon[i]!).toBeGreaterThanOrEqual(333));
  });
});

describe('greeting', () => {
  /** Both tables taken, two more at the door. */
  function crowded() {
    const state = service(); state.arrivals = [];
    state.guests = [guest('g1-1', 'ordering', 900, 'table-1'), guest('g1-2', 'ordering', 900, 'table-2'),
      guest('g1-3', 'queue', 900), { ...guest('g1-4', 'queue', 900), cell: { x: 10, y: 1 } }];
    return state;
  }
  const greeted = (state: GameState) => state.guests.filter(g => g.greeted).map(g => g.id);
  const hellos = (events: { type: string }[]) => events.filter(event => event.type === 'GUEST_GREETED');
  function arrive(state: GameState) {
    const events: StepEvent[] = [];
    while (state.characters.some(hero => hero.walk)) step(state, pause, events);
    return events;
  }

  it('happens when the daughter takes an order, and the father cannot even go to the table', () => {
    const state = crowded();
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'table-1' })).toMatchObject({ accepted: false, reason: 'other-hero' });
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' });
    const events = arrive(state);
    expect(events).toContainEqual(expect.objectContaining({ type: 'ORDER_TAKEN', guestId: 'g1-1' }));
    expect(greeted(state)).toEqual(['g1-1']);
    expect(hellos(events)).toHaveLength(1);
  });

  it('reaches the whole queue when the daughter arrives at the entrance, once per guest', () => {
    const state = crowded();
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'entrance' });
    expect(greeted(state)).toEqual([]);
    expect(hellos(arrive(state))).toEqual([{ type: 'GUEST_GREETED', guestId: 'g1-3' }, { type: 'GUEST_GREETED', guestId: 'g1-4' }]);
    expect(greeted(state)).toEqual(['g1-3', 'g1-4']);
    // Tapping again where she stands greets nobody twice.
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'entrance' })).toMatchObject({ accepted: true, events: [] });
    const loaded = readSnapshot(createSnapshot(state, 1));
    expect(loaded.ok && greeted(loaded.snapshot.state)).toEqual(['g1-3', 'g1-4']);
  });

  it('also happens when she is there to write the board', () => {
    const state = crowded(); state.items = ['chalkboard'];
    state.characters[1]!.cell = { x: 10, y: 3 };
    const result = dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'board' });
    expect(hellos(result.events)).toHaveLength(2);
    const walking = crowded(); walking.items = ['chalkboard'];
    dispatch(walking, pause, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'board' });
    expect(hellos(arrive(walking))).toHaveLength(2);
  });

  it('is nothing the father does at the door', () => {
    const state = crowded();
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'entrance' });
    expect(hellos(arrive(state))).toEqual([]);
    expect(greeted(state)).toEqual([]);
  });
});



it.each([['student', 400], ['grandma', 600]] as const)('keeps a %s at the table for %i ticks without spending patience', (type, duration) => {
  const state = service(); state.arrivals = [];
  state.guests = [{ ...guest('g1-1', 'eating', 800, 'table-1'), type, cell: { x: 9, y: 2 }, sinceTick: 10 }];
  state.tick = 10 + duration - 1;
  advanceGuests(state);
  expect(state.guests[0]).toMatchObject({ phase: 'eating', tableId: 'table-1', patience: 800 });
  state.tick++;
  advanceGuests(state);
  expect(state.guests[0]).toMatchObject({ phase: 'to-desk', tableId: null, patience: 800 });
});
