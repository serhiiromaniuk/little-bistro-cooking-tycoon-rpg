import { describe, expect, it } from 'vitest';
import { dishes } from '../../src/content/dishes';
import { ingredients } from '../../src/content/ingredients';
import { findWorker, staff } from '../../src/content/staff';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { eveningReport, spendingReport, weekReport } from '../../src/core/day';
import { closeBooks, post, UPKEEP_MINOR } from '../../src/core/ledger';
import { roomOf } from '../../src/core/room';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { hintOf } from '../../src/core/story';
import { followUps } from '../../src/core/tasks';
import { waresWhole } from '../../src/core/wares';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const ID = 'helper-1';
const { wageMinor } = findWorker(ID)!;
const pause = createPauseController();
const send = (state: GameState, command: Command) => dispatch(state, pause, command);

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick} in ${state.phase}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

/** A game with the helper hired, standing at the start of `phase`. */
function hired(phase: GameState['phase'] = 'service', seed = 1): GameState {
  const state = createGameState(seed);
  state.skills = ['D03', 'D11'];
  state.phase = 'night';
  expect(send(state, { type: 'HIRE_WORKER', workerId: ID }).accepted).toBe(true);
  state.phase = phase;
  return state;
}

/** Dirty dishes left on the tables, taken out of the clean ones. */
function soil(state: GameState, ...tableIds: string[]): GameState {
  for (const tableId of tableIds) {
    state.tableWares[tableId] = 'plate';
    state.wares.plate.clean -= 1;
  }
  return state;
}

function dirty(state: GameState, plates: number): GameState {
  state.wares.plate.clean -= plates;
  state.wares.plate.dirty += plates;
  return state;
}

/** Pieces waiting on the rack, taken out of the clean stacks. */
function racked(state: GameState, plates: number): GameState {
  state.wares.plate.clean -= plates;
  state.rack.plate += plates;
  return state;
}

/** Steps the game, with nobody coming in, until `done`. */
function until(state: GameState, done: () => boolean, events: StepEvent[] = []): StepEvent[] {
  for (let i = 0; i < 9000 && !done(); i += 1) expect(step(state, pause, events)).toBe(true);
  expect(done()).toBe(true);
  return events;
}

const helper = (state: GameState) => state.staff[0]!;
const hero = (state: GameState, id: HeroId) => state.characters.find(item => item.id === id)!;
const wages = (state: GameState) => state.ledger.entries.filter(({ kind }) => kind === 'wages');

describe('hiring', () => {
  it('is for the night, with D11, one at a time, and costs nothing', () => {
    const state = createGameState(1);
    const hire = () => send(state, { type: 'HIRE_WORKER', workerId: ID });
    expect(hire()).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    state.phase = 'night';
    expect(hire()).toMatchObject({ accepted: false, reason: 'skill-locked' });
    state.skills = ['D03', 'D11'];
    expect(send(state, { type: 'HIRE_WORKER', workerId: 'nobody' })).toMatchObject({ accepted: false, reason: 'unknown-worker' });
    expect(send(state, { type: 'SET_SHIFT', workerId: ID, works: false })).toMatchObject({ accepted: false, reason: 'not-hired' });
    expect(send(state, { type: 'DISMISS_WORKER', workerId: ID })).toMatchObject({ accepted: false, reason: 'not-hired' });
    expect(hire()).toMatchObject({ accepted: true, events: [{ type: 'WORKER_HIRED', workerId: ID }] });
    expect(hire()).toMatchObject({ accepted: false, reason: 'already-hired' });
    expect(helper(state)).toMatchObject({ id: ID, works: true, task: null, walk: null });
    expect(roomOf(state).paths.isFree(helper(state).cell)).toBe(true);
    expect(state.cashMinor).toBe(createGameState(1).cashMinor);
    expect(send(state, { type: 'SET_SHIFT', workerId: ID, works: false })).toMatchObject({ accepted: true, changed: true });
    expect(send(state, { type: 'SET_SHIFT', workerId: ID, works: false })).toMatchObject({ accepted: true, changed: false });
    reload(state);
    expect(send(state, { type: 'DISMISS_WORKER', workerId: ID })).toMatchObject({ accepted: true });
    expect(state.staff).toEqual([]);
  });

  it('gives nobody to select or to put to work by hand', () => {
    const state = hired();
    for (const command of [
      { type: 'SELECT_CHARACTER', characterId: ID }, { type: 'WALK', characterId: ID, targetId: 'sink' }, { type: 'ASSIGN_TASK', characterId: ID, operationId: 'wash' },
    ] as const) expect(send(state, command)).toMatchObject({ accepted: false, reason: 'unknown-character' });
  });
});

describe('the wage', () => {
  it('is one entry a day, also after a reload, and part of every sum', () => {
    let state = hired();
    state.day = 7;
    until(state, () => state.phase === 'evening');
    state = reload(state);
    expect(closeBooks(state)).toEqual([]);
    expect(wages(state)).toEqual([expect.objectContaining({ amountMinor: wageMinor, entityId: ID })]);
    expect(state.cashMinor).toBe(createGameState(1).cashMinor - UPKEEP_MINOR - wageMinor);
    expect(helper(state).works).toBe(true);
    const resultMinor = -UPKEEP_MINOR - wageMinor;
    expect(eveningReport(state)).toMatchObject({ wagesMinor: wageMinor, resultMinor, shifts: [{ workerId: ID, short: false }] });
    expect(weekReport(state)).toMatchObject({ wagesMinor: wageMinor, resultMinor });
    expect(spendingReport(state)).toMatchObject({ wagesMinor: wageMinor, totalMinor: UPKEEP_MINOR + wageMinor });
    send(state, { type: 'GO_TO_NIGHT' });
    send(state, { type: 'START_NEXT_DAY' });
    state = reload(state);
    expect(state.history.at(-1)).toMatchObject({ wagesMinor: wageMinor });
    expect(wages(state)).toEqual([]);
  });

  it('is not paid to somebody off the shift, who takes no work', () => {
    const state = soil(hired(), 'table-1');
    helper(state).works = false;
    for (let i = 0; i < 100; i += 1) step(state, pause);
    expect(helper(state).task).toBeNull();
    closeBooks(state);
    expect(wages(state)).toEqual([]);
  });

  it('takes what a short till has and ends his shift until he is put on again', () => {
    let state = hired();
    // Enough for the upkeep and half a wage.
    post(state, 'purchase', state.cashMinor - UPKEEP_MINOR - wageMinor / 2, 'stock');
    until(state, () => state.phase === 'evening');
    expect(wages(state)).toEqual([expect.objectContaining({ amountMinor: wageMinor / 2 })]);
    expect(state).toMatchObject({ cashMinor: 0, staff: [{ works: false }] });
    expect(eveningReport(state).shifts).toEqual([{ workerId: ID, short: true }]);
    state = reload(state);
    send(state, { type: 'GO_TO_NIGHT' });
    send(state, { type: 'START_NEXT_DAY' });
    closeBooks(state);
    expect(wages(state)).toEqual([]);
    state.phase = 'night';
    expect(send(state, { type: 'SET_SHIFT', workerId: ID, works: true }).accepted).toBe(true);
    reload(state);
  });
});

describe('his work', () => {
  it('carries the tables to the rack in one round and the rack to the sink, at no XP for the heroes', () => {
    let state = soil(hired(), 'table-1', 'table-2');
    const growth = structuredClone(state.growth);
    until(state, () => helper(state).load?.length === 2);
    expect(state.tableWares).toEqual({ 'table-1': null, 'table-2': null });
    expect(waresWhole(state)).toBe(true);
    state = reload(state);
    const events = until(state, () => state.wares.plate.dirty === 2);
    expect(events).toContainEqual({ type: 'WORKER_DONE', workerId: ID, operationId: 'carry', count: 2 });
    expect(helper(state)).not.toHaveProperty('load');
    for (let i = 0; i < 300; i += 1) step(state, pause);
    // He washes nothing and stacks nothing.
    expect(state).toMatchObject({ wares: { plate: { clean: 4, dirty: 2 } }, drainer: { plate: 0, cup: 0 }, tally: { helped: { clear: 2, carry: 2 } } });
    expect(state.growth).toEqual(growth);
    // What he did is no lesson to the player.
    expect(state.story.learned).toEqual([]);
  });

  it('holds three pieces at most, and takes cups first when none is clean', () => {
    const state = racked(hired(), 4);
    state.wares.cup.clean = 0;
    state.rack.cup = 2;
    until(state, () => !!helper(state).load);
    expect(helper(state).load).toEqual(['cup', 'cup', 'plate']);
    expect(state.rack).toEqual({ plate: 3, cup: 0 });
    reload(state);
  });

  it('is the only one who crosses the zones', () => {
    expect(staff.filter(({ zone }) => !zone).map(({ id }) => id)).toEqual([ID]);
  });

  it('puts what is in his hands on the rack at closing time', () => {
    const state = soil(hired(), 'table-1');
    until(state, () => !!helper(state).load);
    state.phase = 'closing';
    step(state, pause);
    expect(state.phase).toBe('evening');
    expect(helper(state)).not.toHaveProperty('load');
    expect(state.rack).toEqual({ plate: 1, cup: 0 });
    expect(waresWhole(state)).toBe(true);
    reload(state);
  });

  it('waits out the morning', () => {
    const state = soil(hired('morning'), 'table-1');
    for (let i = 0; i < 100; i += 1) step(state, pause);
    expect(helper(state)).toMatchObject({ walk: null, task: null });
  });

  it('holds the sink as a hero does, from the moment his hands are full', () => {
    const state = racked(hired(), 2);
    step(state, pause);
    expect(helper(state).task).toMatchObject({ operationId: 'fetch', stage: 'walking' });
    until(state, () => !!helper(state).load);
    expect(helper(state).task).toMatchObject({ operationId: 'drop', targetId: 'sink' });
    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'sink' })).toMatchObject({ accepted: false, reason: 'target-reserved' });
    reload(state);
  });

  it('leaves the rack to Lev who is on the way to it, with his load, or at the sink', () => {
    const state = racked(hired(), 4);
    expect(send(state, { type: 'WALK', characterId: 'hero-1', targetId: 'rack' }).accepted).toBe(true);
    step(state, pause);
    expect(helper(state).task).toBeNull();
    until(state, () => !!hero(state, 'hero-1').load);
    for (let i = 0; i < 20; i += 1) step(state, pause);
    expect(hero(state, 'hero-1').task).toMatchObject({ operationId: 'wash' });
    expect(helper(state).task).toBeNull();
    reload(state);
  });

  it('holds his table against Mira and her queue', () => {
    const state = soil(hired(), 'table-1');
    step(state, pause);
    expect(helper(state).task).toMatchObject({ operationId: 'clear', targetId: 'table-1' });
    expect(send(state, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'clear', targetId: 'table-1' })).toMatchObject({ accepted: false, reason: 'target-reserved' });
    soil(state, 'table-2');
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'clear', targetId: 'table-2' });
    expect(followUps(state, hero(state, 'hero-2'))).toEqual([]);
    expect(send(state, { type: 'QUEUE_TASK', characterId: 'hero-2', operationId: 'clear', targetId: 'table-1' })).toMatchObject({ accepted: false, reason: 'target-reserved' });
  });

  it('leaves alone what a hero holds', () => {
    const state = dirty(soil(hired(), 'table-1'), 1);
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'clear', targetId: 'table-1' });
    send(state, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
    step(state, pause);
    expect(helper(state).task).toBeNull();
    reload(state);
  });

  it('brings to the tub what the hired washer loads into a free dishwasher', () => {
    const state = racked(hired('night'), 3);
    state.skills.push('F01', 'F05', 'F07', 'F09', 'F10', 'F14');
    state.items = ['dishwasher'];
    state.wroteOff = true;
    expect(send(state, { type: 'HIRE_WORKER', workerId: 'assistant-1' }).accepted).toBe(true);
    state.phase = 'service';
    const events = until(state, () => state.dishwasher !== null);
    expect(events.map(({ type }) => type)).toContain('DISHWASHER_STARTED');
    expect(state.dishwasher).toMatchObject({ plate: 3, cup: 0 });
    expect(state.tally.helped).toEqual({ carry: 3, wash: 3 });
    reload(state);
    until(state, () => state.dishwasher === null);
    expect(state.wares.plate).toEqual({ clean: 6, dirty: 0 });
  });

  it('goes on from a save in the middle of a walk and of the work', () => {
    let state = soil(hired(), 'table-2');
    const straight = structuredClone(state);
    const stages = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      step(state, pause);
      step(straight, pause);
      const { task } = helper(state);
      if (task) stages.add(`${task.operationId}:${task.stage}:${task.progress > 0}`);
      state = reload(state);
    }
    expect([...stages].sort()).toEqual(['clear:walking:false', 'clear:working:false', 'clear:working:true', 'drop:walking:false', 'shelve:walking:false']);
    expect(state.wares.plate.dirty).toBe(1);
    expect(state).toEqual(straight);
  });

  it('refuses a damaged save', () => {
    const state = soil(hired(), 'table-1');
    step(state, pause);
    const damaged: ((data: any) => void)[] = [
      data => { data.staff[0].id = 'nobody'; },
      data => { data.staff.push(structuredClone(data.staff[0])); },
      data => { data.staff[0].works = false; },
      data => { data.staff[0].jobs = ['wash', 'clear']; },
      data => { data.staff[0].walk = null; },
      data => { data.staff[0].task = null; },
      data => { data.staff[0].task.operationId = 'chop'; },
      data => { data.staff[0].task.progress = 1; },
      data => { data.staff[0].load = []; },
      data => { data.staff[0].load = ['plate', 'plate', 'plate']; data.wares.plate.clean -= 3; },
      data => { data.staff[0].task = { operationId: 'drop', targetId: 'sink', stage: 'walking', progress: 0 }; data.staff[0].walk.targetId = 'sink'; },
      data => { data.tableWares['table-1'] = null; data.wares.plate.clean += 1; },
      data => { data.skills = ['D03']; },
      data => { data.phase = 'morning'; },
      // Two owners of one table.
      data => { data.characters[1].walk = data.staff[0].walk; data.characters[1].cell = data.staff[0].cell; data.characters[1].task = { ...data.staff[0].task, mode: 'passive', boostTicks: 0, boosted: 0, dishId: null }; },
      data => { data.ledger.entries.push({ id: '1-1', day: 1, kind: 'wages', amountMinor: 0, entityId: 'nobody' }); },
    ];
    for (const damage of damaged) {
      const snapshot = JSON.parse(JSON.stringify(createSnapshot(state, 1)));
      damage(snapshot.state);
      expect(readSnapshot(snapshot), String(damage)).toMatchObject({ ok: false });
    }
  });
});

/** The heroes do the next thing a hint would name, and leave the tables to him. */
function playHeroes(state: GameState): void {
  const { learned } = state.story;
  state.story.learned = [];
  let hint = hintOf(state);
  // Past the table hint there may be washing for Lev.
  if (hint?.lessonId === 'clear') {
    state.story.learned = ['clear'];
    hint = hintOf(state);
  }
  state.story.learned = learned;
  if (hint?.characterId) {
    send(state, hint.operationId
      ? { type: 'ASSIGN_TASK', characterId: hint.characterId, operationId: hint.operationId, targetId: hint.targetId! }
      : { type: 'WALK', characterId: hint.characterId, targetId: hint.targetId! });
  }
  // Dishes nobody waits for are not left to fill the pass or Mira's hands.
  const server = hero(state, 'hero-2');
  const wanted = state.orders.some(order => order.dishId === server.carrying?.dishId);
  if (server.carrying && !wanted && !server.walk) send(state, { type: 'DISCARD_FOOD', characterId: server.id });
  else if (!server.carrying && !server.walk && !server.task && state.pass.length === 3) send(state, { type: 'WALK', characterId: server.id, targetId: 'pass' });
}

it('keeps the wares, the stations and one wage a day over ten seeded days with him', () => {
  let state = hired('morning', 7);
  state.skills.push('F05', 'F14');
  const jobs = { clear: 0, carry: 0, wash: 0, cook: 0, order: 0, deliver: 0, chop: 0, loaded: 0 };
  for (let day = 1; day <= 10; day += 1) {
    expect(state.day).toBe(day);
    while (state.phase !== 'evening') {
      if (state.tick % 10 === 0) playHeroes(state);
      const events: StepEvent[] = [];
      expect(step(state, pause, events)).toBe(true);
      for (const event of events) {
        if (event.type === 'WORKER_DONE') jobs[event.operationId] += 1;
        if (event.type === 'DISHWASHER_STARTED') jobs.loaded += 1;
      }
      expect(waresWhole(state), `tick ${state.tick}`).toBe(true);
      const held = [...state.characters, ...state.staff].flatMap(({ task }) => task ? [task.targetId] : []);
      expect(new Set(held).size).toBe(held.length);
      // Reading checks the rest: the owners of walks, the ledger and the till.
      if (state.tick % 50 === 0) state = reload(state);
    }
    expect(wages(state), `day ${day}`).toEqual([expect.objectContaining({ amountMinor: wageMinor })]);
    expect(state.tally.paid, `day ${day}`).toBeGreaterThan(0);
    state = reload(state);
    send(state, { type: 'GO_TO_NIGHT' });
    // The second half of the days has a dishwasher, which he loads.
    if (day === 5) state.items = ['dishwasher'];
    const lines = ingredients.flatMap(({ id }) => {
      const needed = dishes.some(dish => state.menu.includes(dish.id) && dish.ingredients.includes(id));
      const count = 20 - state.batches.reduce((sum, batch) => batch.ingredientId === id ? sum + batch.count : sum, 0);
      return needed && count > 0 ? [{ ingredientId: id, count }] : [];
    });
    if (lines.length) expect(send(state, { type: 'BUY_STOCK', supplierId: 'market', lines }).accepted).toBe(true);
    send(state, { type: 'START_NEXT_DAY' });
  }
  expect(state.history).toHaveLength(10);
  expect(jobs.clear).toBeGreaterThan(50);
  expect(jobs.carry).toBeGreaterThan(20);
  // The helper only carries: washing and loading the machine are Lev's here.
  expect([jobs.wash, jobs.loaded]).toEqual([0, 0]);
}, 20_000);

describe('worker experience and priorities', () => {
  it('speeds passive work up to 140%, records results, survives reload and resets on dismissal', () => {
    function duration(xp: number) {
      const state = soil(hired(), 'table-1');
      const worker = helper(state);
      worker.xp = xp;
      worker.cell = { x: 7, y: 2 };
      worker.task = { operationId: 'clear', targetId: 'table-1', stage: 'working', progress: 0 };
      const start = state.tick;
      until(state, () => !state.tableWares['table-1']);
      return { state, ticks: state.tick - start };
    }
    const base = duration(0), fast = duration(50), capped = duration(500);
    expect(base.ticks).toBe(50);
    expect(fast.ticks).toBe(36);
    expect(capped.ticks).toBe(36);
    expect(fast.state.staff[0]!.xp).toBe(51);
    expect(fast.state.staff[0]!.level).toBe(6);
    fast.state = reload(fast.state);
    expect(fast.state.staff[0]!.xp).toBe(51);
    fast.state.phase = 'night';
    expect(send(fast.state, { type: 'DISMISS_WORKER', workerId: ID }).accepted).toBe(true);
    expect(send(fast.state, { type: 'HIRE_WORKER', workerId: ID }).accepted).toBe(true);
    expect(helper(fast.state).xp).toBe(0);
  });
  it('validates D12 priorities, persists them and takes the selected job first', () => {
    let state = racked(soil(hired('night'), 'table-1'), 1);
    const command = { type: 'SET_WORKER_JOBS', workerId: ID, jobs: ['carry', 'clear'] } as const;
    expect(send(state, { ...command, jobs: [...command.jobs] })).toMatchObject({ accepted: false, reason: 'skill-locked' });
    state.skills.push('D12');
    expect(send(state, { type: 'SET_WORKER_JOBS', workerId: ID, jobs: ['carry', 'carry'] })).toMatchObject({ accepted: false, reason: 'bad-jobs' });
    expect(send(state, { ...command, jobs: [...command.jobs] }).accepted).toBe(true);
    state = reload(state);
    expect(helper(state).jobs).toEqual(['carry', 'clear']);
    state.phase = 'service';
    step(state, pause);
    expect(helper(state).task?.operationId).toBe('fetch');
  });
});
