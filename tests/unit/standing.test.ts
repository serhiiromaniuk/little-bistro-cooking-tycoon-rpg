// Q06: one person per standing cell (docs/Playtest2.md §5).
import { describe, expect, it } from 'vitest';
import { startLayout, type Cell } from '../../src/content/layout';
import { projects } from '../../src/content/projects';
import { dishes } from '../../src/content/dishes';
import { guestTypes } from '../../src/content/guests';
import { ingredients } from '../../src/content/ingredients';
import { staff } from '../../src/content/staff';
import { step, type StepEvent } from '../../src/core/clock';
import { lastCall } from '../../src/core/day';
import { dispatch, type Command } from '../../src/core/commands';
import { advanceWalks, setOut, TICKS_PER_CELL } from '../../src/core/movement';
import { createPauseController } from '../../src/core/pause';
import { drawInt } from '../../src/core/rng';
import { roomOf } from '../../src/core/room';
import { waresWhole } from '../../src/core/wares';
import { hireWorker } from '../../src/core/staff';
import { closedTables } from '../../src/core/works';
import { createGameState, type CharacterState, type GameState, type WorkerState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs } from './waiting';

const at = (x: number, y: number): Cell => ({ x, y });
const key = ({ x, y }: Cell) => `${x},${y}`;
const pause = createPauseController();
const send = (state: GameState, command: Command) => dispatch(state, pause, command);

/** Who stands where, counted here apart from the core's own books. */
function standing(state: GameState): string[] {
  return [
    ...[...state.characters, ...state.staff].filter(({ walk }) => !walk || walk.path.length === 0).map(({ cell }) => key(cell)),
    ...state.guests.filter(({ phase, path }) => phase !== 'leaving' && path.length === 0).map(({ cell }) => key(cell)),
  ];
}
function sharedCell(state: GameState): string | undefined {
  const cells = standing(state);
  return cells.find((cell, i) => cells.indexOf(cell) !== i);
}
function reload(state: GameState): GameState {
  const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!read.ok) throw Error(`tick ${state.tick}: ${read.reason}`);
  expect(read.snapshot.state).toStrictEqual(state);
  return read.snapshot.state;
}

/** Heroes, all four workers and both extra rooms, as the day opens. */
function bigDay(seed: number): GameState {
  const state = createGameState(seed);
  Object.assign(state, { day: 10, phase: 'night', skills: ['D01', 'D03', 'D11', 'F01', 'F05', 'F07', 'F09', 'F10', 'F14'], reputation: 9000, built: projects.map(({ id }) => id),
    items: ['second-burner', 'containers', 'dishwasher'], menu: dishes.filter(({ book }) => !book).map(({ id }) => id), wroteOff: true });
  state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
  state.batches = ingredients.map(({ id, shelfDays }) => ({ id, ingredientId: id, count: 400, unitCostMinor: 100, expiresDay: shelfDays === null ? null : 10 + shelfDays }));
  state.assistantPrep = { dishId: 'salad', count: 4 };
  state.newRecipes.announced = [...state.menu];
  for (const { id } of staff) expect(hireWorker(state, id)).toHaveLength(1);
  Object.assign(state, { phase: 'morning' });
  expect(send(state, { type: 'OPEN_BISTRO' }).accepted).toBe(true);
  // Everybody comes in the first two thirds of the day, so that the hall does fill up.
  const start = state.phaseStartTick;
  let last = start;
  for (const arrival of state.arrivals) last = arrival.tick = Math.max(last + 1, start + Math.round((arrival.tick - start) * 2 / 3));
  return state;
}

/** Does something useful half of the time and wanders the rest, so that everybody gets in the way. */
function play(state: GameState, dice: { rngState: number }, events: StepEvent[]) {
  const send = (command: Command) => { events.push(...dispatch(state, pause, command).events as StepEvent[]); };
  const pick = <T>(list: readonly T[]) => list[drawInt(dice, list.length)];
  const [lev, mira] = state.characters as [CharacterState, CharacterState];
  const useful = drawInt(dice, 2) === 0;
  if (!mira.walk && !mira.task) {
    const asking = state.guests.find(({ phase }) => phase === 'ordering')?.tableId;
    const target = !useful ? pick(roomOf(state).layout.entries.filter(({ zone }) => zone === 'dining'))!.id
      : state.guests.some(({ phase }) => phase === 'paying') ? 'cash-desk' : mira.carrying ? asking ?? 'table-1' : asking ?? 'pass';
    const dirty = Object.keys(state.tableWares).filter(id => state.tableWares[id]);
    if (useful && dirty.length && drawInt(dice, 3) === 0) send({ type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'clear', targetId: pick(dirty)! });
    else send({ type: 'WALK', characterId: 'hero-2', targetId: target });
  } else if (drawInt(dice, 12) === 0) send({ type: 'CANCEL_WALK', characterId: 'hero-2' });
  if (!lev.walk && !lev.task) {
    if (useful) {
      if (drawInt(dice, 2) === 0) send({ type: 'PICKUP', characterId: 'hero-1', targetId: pick(['fridge', 'dry-shelf', 'tea-corner'])! });
      else send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: pick(['chop', 'assemble', 'wash'])! });
    } else send({ type: 'WALK', characterId: 'hero-1', targetId: pick(['pass', 'stove', 'stove2', 'rack', 'counter', 'sink', 'shelf'])! });
  } else if (drawInt(dice, 12) === 0) send({ type: 'CANCEL_WALK', characterId: 'hero-1' });
  if (lev.task?.operationId === 'wash' && lev.task.stage === 'working' && drawInt(dice, 2) === 0) send({ type: 'START_DISHWASHER' });
}

describe('twenty busy shifts', () => {
  it.each([0, 1, 2, 3])('with two heroes, four workers and a full hall never put two people in one cell, part %i of 4', (part) => {
    let waits = 0;
    for (let seed = part * 5; seed < part * 5 + 5; seed++) {
      let state = bigDay(seed);
      const dice = { rngState: seed + 1 };
      let fullest = 0;
      const shared: string[] = [];
      const note = () => { const cell = sharedCell(state); if (cell) shared.push(`${state.tick}: ${cell}`); if (!waresWhole(state)) throw Error(`seed ${seed}, tick ${state.tick}: ware is lost`); };
      const events: StepEvent[] = [];
      while (state.phase === 'service' || state.phase === 'closing') {
        step(state, pause, events);
        note();
        if (state.tick % 6 === 0) { play(state, dice, events); note(); }
        if (state.tick % 701 === 0) state = reload(state);
        fullest = Math.max(fullest, state.guests.filter(({ tableId }) => tableId).length);
        for (const { id, walk } of [...state.characters, ...state.staff]) if (walk?.since !== undefined) {
          waits++;
          // The longest work at a table is Taras clearing it.
          if (state.tick - walk.since > 200) throw Error(`seed ${seed}, tick ${state.tick}: ${id} waits for ever for ${walk.targetId}`);
        }
      }
      expect(shared, `seed ${seed}`).toEqual([]);
      expect(fullest, `seed ${seed}`).toBe(8 - closedTables(state).length);
      expect(state.tally.paid, `seed ${seed}`).toBeGreaterThan(5);
      // Lev starts dishes of his own and the machine takes its share of the washing.
      expect(events.filter(e => e.type === 'INGREDIENTS_TAKEN' && e.characterId === 'hero-1').length, `seed ${seed}`).toBeGreaterThan(0);
      expect(events.filter(e => e.type === 'DISHWASHER_STARTED').length, `seed ${seed}`).toBeGreaterThan(0);
      expect(Object.keys(state.tally.helped).sort(), `seed ${seed}`).toEqual(expect.arrayContaining(['clear', 'cook', 'deliver', 'order', 'wash']));
    }
    // The run means nothing unless people did want each other's places.
    expect(waits).toBeGreaterThan(0);
  }, 60_000);
});

describe('places that are wanted', () => {
  function kitchen() {
    const state = awaitEggs(createGameState(1));
    state.phase = 'night';
    state.skills = ['D03', 'D11', 'F10'];
    for (const { id } of staff) hireWorker(state, id);
    state.phase = 'service';
    state.arrivals = [];
    const worker = (id: string) => state.staff.find(one => one.id === id)!;
    const run = (ticks: number) => { for (let i = 0; i < ticks; i++) { advanceWalks(state); expect(sharedCell(state)).toBeUndefined(); } };
    return { state, worker, run };
  }
  const busy = (worker: WorkerState, targetId: string) => { worker.task = { operationId: 'clear', targetId, stage: 'working', progress: 0 }; };

  it('gives two workers each the place where the other stands', () => {
    const { state, worker, run } = kitchen();
    const cook = worker('cook-1'), assistant = worker('assistant-1');
    cook.cell = at(1, 4); // the counter
    assistant.cell = at(2, 1); // the board
    expect(setOut(state, cook, 'cutting-board')).toBe(true);
    expect(setOut(state, assistant, 'counter')).toBe(true);
    run(TICKS_PER_CELL * 10);
    expect([cook, assistant].map(({ cell, walk }) => ({ cell, walk }))).toEqual([{ cell: at(2, 1), walk: null }, { cell: at(1, 4), walk: null }]);
  });

  it('gives them to both also when one has to finish first, after a reload', () => {
    const { state, worker, run } = kitchen();
    const waiter = worker('waiter-1'), helper = worker('helper-1');
    state.built = ['larger-hall'];
    waiter.cell = at(6, 8); // table 3
    helper.cell = at(7, 2); // table 1
    busy(helper, 'table-1');
    setOut(state, waiter, 'table-1');
    expect(waiter.walk).toEqual({ targetId: 'table-1', path: [], stepTicks: 0, since: state.tick });
    run(50);
    expect(waiter.cell).toEqual(at(6, 8));
    helper.task = null;
    setOut(state, helper, 'table-3');
    run(TICKS_PER_CELL * 10);
    expect([waiter.cell, helper.cell]).toEqual([at(7, 2), at(6, 8)]);
    expect([waiter.walk, helper.walk]).toEqual([null, null]);
  });

  it('takes the next listed cell before asking anybody to move', () => {
    const { state, worker, run } = kitchen();
    worker('waiter-1').cell = at(7, 5); // the near side of table 2
    const mira = state.characters[1]!;
    expect(send(state, { type: 'WALK', characterId: 'hero-2', targetId: 'table-2' }).accepted).toBe(true);
    run(TICKS_PER_CELL * 10);
    expect(mira.cell).toEqual(at(8, 6));
    expect(worker('waiter-1').cell).toEqual(at(7, 5));
  });

  it('moves somebody idle out of the way, and never onto a guest’s cell or a station', () => {
    const { state, worker, run } = kitchen();
    const mira = state.characters[1]!, waiter = worker('waiter-1');
    mira.cell = at(7, 2);
    setOut(state, waiter, 'table-1');
    expect(mira.walk).toMatchObject({ targetId: null });
    run(TICKS_PER_CELL * 10);
    expect(waiter.cell).toEqual(at(7, 2));
    const { door, queue, seats, desk, deskNext } = startLayout.guestCells;
    const kept = [door, ...queue, ...Object.values(seats), desk, ...deskNext, ...startLayout.entries.flatMap(({ anchors }) => anchors)].map(key);
    expect(kept).not.toContain(key(mira.cell));
  });

  it('lets the one who has waited longest in first', () => {
    const { state, worker, run } = kitchen();
    const mira = state.characters[1]!, waiter = worker('waiter-1'), helper = worker('helper-1');
    helper.cell = at(7, 2);
    busy(helper, 'table-1');
    setOut(state, waiter, 'table-1');
    state.tick += 5;
    setOut(state, mira, 'table-1');
    helper.task = null;
    // Mira asks again before anybody's turn comes, and is not let past.
    setOut(state, mira, 'table-1');
    expect(mira.walk).toMatchObject({ since: state.tick });
    run(1);
    expect(waiter.walk!.path.at(-1)).toEqual(at(7, 2));
    expect(mira.walk!.path).toEqual([]);
    // Once he is there with nothing more to do, he makes room in his turn.
    run(TICKS_PER_CELL * 12);
    expect(mira.cell).toEqual(at(7, 2));
    expect([mira.walk, waiter.walk]).toEqual([null, null]);
  });

  it('tells a tap to wait, and drops the wait on cancel', () => {
    const { state, worker } = kitchen();
    const mira = state.characters[1]!;
    worker('helper-1').cell = at(7, 2);
    busy(worker('helper-1'), 'table-1');
    expect(send(state, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' }).accepted).toBe(true);
    expect(mira.walk).toEqual({ targetId: 'table-1', path: [], stepTicks: 0, since: state.tick });
    expect(send(state, { type: 'CANCEL_WALK', characterId: 'hero-2' }).accepted).toBe(true);
    expect(mira).toMatchObject({ cell: at(7, 4), walk: null });
  });
});

describe('routes', () => {
  it('go round whoever stands on them, and straight again when they leave', () => {
    const state = createGameState(1);
    state.phase = 'service';
    const [lev] = state.characters as [CharacterState, CharacterState];
    // From (2,3) to the pass Lev would cross (3,3). Whoever is off the shift is not in the room.
    const cook: WorkerState = { id: 'cook-1', works: true, xp: 0, level: 1, jobs: [], cell: at(3, 3), walk: null, task: null, carrying: null };
    state.staff.push(cook);
    send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'pass' });
    expect(lev.walk!.path.map(key)).not.toContain('3,3');
    expect(lev.walk!.path).toHaveLength(3);
    cook.works = false;
    send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'rack' });
    send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'pass' });
    expect(lev.walk!.path.map(key)).toEqual(['3,3', '4,3']);
  });

  it('are looked at again when somebody stops on them', () => {
    const state = createGameState(1);
    state.phase = 'service';
    const mira = state.characters[1]!;
    mira.cell = at(7, 1);
    const waiter: WorkerState = { id: 'waiter-1', works: true, xp: 0, level: 1, jobs: ['deliver', 'order'], cell: at(6, 6), walk: { targetId: null, path: [at(7, 6)], stepTicks: 2 }, task: null, carrying: null };
    state.staff.push(waiter);
    // Straight down the aisle, which leads through (7,6).
    mira.walk = { targetId: 'table-2', path: [at(7, 2), at(7, 3), at(7, 4), at(7, 5), at(7, 6), at(8, 6)], stepTicks: 0 };
    step(state, pause);
    expect(waiter.cell).toEqual(at(7, 6));
    expect(mira.walk!.path.map(key)).not.toContain('7,6');
    expect(mira.walk!.path.at(-1)).toEqual(at(8, 6));
  });
});

describe('the door', () => {
  const rooms = [[], ['larger-hall'], ['terrace'], ['larger-hall', 'terrace']];
  const { door, queue } = startLayout.guestCells;
  const greeting = at(9, 3);

  /** Every open table taken, two of the guests about to give up, and six more due on the six ticks after. */
  function rush(built: string[]) {
    const state = createGameState(1);
    Object.assign(state, { day: 10, phase: 'service', tick: 100, phaseStartTick: 100, built });
    const seats = roomOf(state).layout.guestCells.seats;
    state.tableWares = Object.fromEntries(Object.keys(seats).map(id => [id, null]));
    const one = (n: number, type: 'student' | 'couple', tick: number) => ({ id: `g10-${n}`, tick, type, budgetMinor: guestTypes.find(({ id }) => id === type)!.budgetMin, returnsDishes: false, patience: 900 });
    const open = Object.keys(seats).filter(id => !closedTables(state).includes(id));
    state.guests = open.map((tableId, i) => ({ ...one(i + 1, 'student', 0), patience: i < 2 ? 4 : 900, substituted: false, greeted: false, warned: false,
      phase: 'ordering', sinceTick: 0, quality: null, ware: null, tableId, cell: { ...seats[tableId]! }, path: [], stepTicks: 0 }));
    state.arrivals = [1, 2, 3, 4, 5, 6].map(i => one(20 + i, i % 2 ? 'couple' : 'student', 100 + i));
    return state;
  }
  const inLine = (state: GameState) => state.guests.filter(({ phase }) => phase === 'queue');

  /** Runs on, holding the standing test and the order of the line after every tick. */
  function watch(state: GameState, ticks: number) {
    for (let i = 0; i < ticks; i++) {
      step(state, pause);
      expect(sharedCell(state), `tick ${state.tick}`).toBeUndefined();
      expect(standing(state), `tick ${state.tick}`).not.toContain(key(door));
      const line = inLine(state), stood = line.filter(({ path }) => !path.length).map(({ cell }) => key(cell));
      // Whoever stands in the line has nobody walking through them, and nobody newer is nearer the head.
      for (const guest of line) if (guest.path.length) expect(stood, `tick ${state.tick}: ${guest.id}`).not.toContain(key(guest.cell));
      line.forEach((guest, place) => expect(key(guest.path.at(-1) ?? guest.cell), `tick ${state.tick}: ${guest.id}`).toBe(key(queue[place]!)));
      expect(line.map(({ id }) => id)).toEqual(line.map(({ id }) => id).sort());
    }
  }

  it.each(rooms)('takes six guests in six ticks while two leave, with rooms %s %s', (...built) => {
    const state = rush(built.filter(id => typeof id === 'string'));
    const mira = state.characters[1]!;
    // She has greeted and only stands there, which shuts the way up beside the line.
    mira.cell = { ...greeting };
    watch(state, 30);
    const after = reload(state);
    watch(after, 120);
    expect(after.arrivals).toEqual([]);
    expect(inLine(after).map(({ id, cell, path }) => [id, key(cell), path.length]))
      .toEqual([23, 24, 25, 26].map((n, place) => [`g10-${n}`, key(queue[place]!), 0]));
    expect(after.guests.filter(({ id }) => id === 'g10-21' || id === 'g10-22').map(({ tableId }) => tableId !== null)).toEqual([true, true]);
    expect(after.characters[1]!.cell).not.toEqual(greeting);
  });

  it.each(rooms)('keeps guests outside while Mira is busy by the door, and nobody who leaves walks through her, with rooms %s %s', (...built) => {
    const state = rush(built.filter(id => typeof id === 'string'));
    const mira = state.characters[1]!;
    mira.cell = { ...greeting };
    mira.task = { operationId: 'board', targetId: 'entrance', stage: 'working', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: null };
    state.items = ['chalkboard'];
    for (let i = 0; i < 60; i++) {
      step(state, pause);
      expect(sharedCell(state)).toBeUndefined();
      expect(standing(state)).not.toContain(key(door));
      if (mira.task) for (const guest of state.guests) if (guest.phase === 'leaving') expect(guest.path.map(key), `tick ${state.tick}`).not.toContain(key(greeting));
    }
    // The first walked in while the head of the line was free; the next cannot get past.
    expect(state.arrivals.length).toBeGreaterThan(0);
    const waiting = reload(state);
    watch(waiting, 250);
    expect(waiting.characters[1]!.task).toBeNull();
    expect(waiting.arrivals).toEqual([]);
    expect(inLine(waiting)).toHaveLength(4);
  });

  it('sends a sixth away from a full line, and nobody due waits past closing', () => {
    const state = rush([]);
    state.guests.forEach(guest => { guest.patience = 900; });
    const events: { type: string; reason?: string }[] = [];
    for (let i = 0; i < 100; i++) step(state, pause, events as never);
    expect(inLine(state)).toHaveLength(5);
    expect(events.filter(({ type }) => type === 'GUEST_LEFT')).toEqual([{ type: 'GUEST_LEFT', guestId: 'g10-26', reason: 'full' }]);
    const late = rush([]);
    step(late, pause);
    step(late, pause);
    expect(late.arrivals.length).toBeGreaterThan(0);
    late.tick = late.phaseStartTick + 100_000;
    step(late, pause);
    expect(late.arrivals).toEqual([]);
  });
});

describe('places at the desk', () => {
  it('are taken in order, and whoever finds none stays on the chair until one is free', () => {
    const state = bigDay(3);
    state.arrivals = [];
    state.staff = [];
    const { seats, desk, deskNext } = roomOf(state).layout.guestCells;
    const tables = Object.keys(seats).slice(0, 5);
    state.guests = tables.map((tableId, i) => ({ id: `g10-${i + 1}`, tick: 0, type: 'student', budgetMinor: guestTypes.find(({ id }) => id === 'student')!.budgetMin, returnsDishes: false, patience: 900, substituted: false, greeted: false, warned: false,
      phase: 'eating', sinceTick: 0, quality: 80, ware: 'plate', tableId, cell: { ...seats[tableId]! }, path: [], stepTicks: 0 }));
    state.orders = state.guests.map(({ id }) => ({ id, guestId: id, dishId: 'fried-eggs', priceMinor: 7000 }));
    state.wares.plate.clean = 1;
    // The fifth guest finished first.
    state.tick = 300;
    state.guests.forEach((guest, i) => { guest.sinceTick = i === 4 ? 90 : 100; });
    step(state, pause);
    const phases = () => state.guests.map(({ phase }) => phase);
    expect(phases()).toEqual(['to-desk', 'to-desk', 'eating', 'eating', 'to-desk']);
    expect(state.guests.filter(({ phase }) => phase === 'to-desk').map(({ path }) => key(path.at(-1)!)).sort()).toEqual([desk, ...deskNext].map(key).sort());
    expect(state.guests[2]).toMatchObject({ tableId: 'table-3', ware: 'plate', path: [] });
    const after = reload(state);
    while (!after.guests.some(({ phase }) => phase === 'paying')) { step(after, pause); expect(sharedCell(after)).toBeUndefined(); }
    for (let i = 0; i < 80; i++) step(after, pause);
    expect(after.guests.filter(g => g.phase === 'paying')).toHaveLength(1);
    expect(after.guests.filter(g => g.phase === 'to-desk').map(g => key(g.cell)).sort()).toEqual(['8,7', '9,7']);
    const closing = reload(after);
    closing.phase = 'closing';
    closing.phaseStartTick = closing.tick;
    const restored = reload(closing);
    const events: { type: string }[] = [];
    lastCall(restored, events);
    expect(events.filter(e => e.type === 'ORDER_PAID')).toHaveLength(5);
    expect(restored.orders).toHaveLength(0);
    expect(send(after, { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' }).accepted).toBe(true);
    for (let i = 0; i < 60 && after.guests[2]!.phase === 'eating'; i++) step(after, pause);
    expect(after.tally.paid).toBe(1);
    const departing = after.guests.find(g => g.phase === 'leaving')!;
    expect(departing.path[0]).toEqual(at(9, 5));
    expect(after.guests.filter(({ phase }) => phase === 'eating')).toHaveLength(1);
  });
});
