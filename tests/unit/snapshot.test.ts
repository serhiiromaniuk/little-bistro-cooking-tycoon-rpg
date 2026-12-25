import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { advanceGuests } from '../../src/core/guests';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { heatOf } from '../../src/core/heat';
import { drawInt } from '../../src/core/rng';
import type { TaskEvent } from '../../src/core/tasks';
import { createGameState, WARE_SUPPLY, type Food, type GameState } from '../../src/core/state';
import { addSupplies } from '../../src/core/stock';
import { createSnapshot, readSnapshot, SCHEMA_VERSION, type SaveEnvelope } from '../../src/platform/snapshot';
import { closeBooks } from '../../src/core/ledger';
import { startLayout } from '../../src/content/layout';
import { buyStock } from '../../src/core/stock';
import { startGrowth } from '../../src/core/growth';
import { awaitEggs, cooked, pan, plated, takeWares } from './waiting';

import { waresInUse } from '../../src/core/wares';
import v1Save from '../fixtures/save-v1.json';
import v2Save from '../fixtures/save-v2.json';
import v3Save from '../fixtures/save-v3.json';
import v6Save from '../fixtures/save-v6.json';
import v7Save from '../fixtures/save-v7.json';
import v8Save from '../fixtures/save-v8.json';
import v9Save from '../fixtures/save-v9.json';
import v10Save from '../fixtures/save-v10.json';
import v11Save from '../fixtures/save-v11.json';
import v13Save from '../fixtures/save-v13.json';
import v14Save from '../fixtures/save-v14.json';
import v15Save from '../fixtures/save-v15.json';
import v17Save from '../fixtures/save-v17.json';
import v18Save from '../fixtures/save-v18.json';
import v19Save from '../fixtures/save-v19.json';
import v20Save from '../fixtures/save-v20.json';
import v12Save from '../fixtures/save-v12.json';
import v5Save from '../fixtures/save-v5.json';
import v4Save from '../fixtures/save-v4.json';

const savedAt = '2026-12-25T10:00:00.000Z';

/** Food as it migrates from before schema 13: nothing left the stock for it, so it cost nothing. */
const free = <T>(food: T) => ({ ...food, costMinor: 0 });
const freePan = <T>({ food, startTick }: { food: T; startTick: number }) => ({ food: free(food), startTick });
/** Food as schemas 9 to 12 stored it, without a cost. */
const uncosted = ({ costMinor: _, ...food }: Food) => food;

/** A game in progress: some ticks and draws done, the second hero active. */
function playedState(): GameState {
  const state = createGameState(12345);
  for (let i = 0; i < 250; i += 1) step(state, createPauseController());
  for (let i = 0; i < 5; i += 1) drawInt(state, 100);
  state.activeCharacterId = 'hero-2';
  return state;
}

/** The envelope as plain stored JSON, open to any damage. */
function stored(): any {
  return JSON.parse(JSON.stringify(createSnapshot(playedState(), 3, savedAt)));
}

function freeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(value).forEach(freeze);
  return Object.freeze(value);
}

/** Damages a valid envelope, then checks the reason and that reading left the input alone. */
function expectRejected(damage: (data: any) => void, reason: 'corrupt' | 'unsupported-version' = 'corrupt') {
  const data = stored();
  damage(data);
  const original = structuredClone(data);
  expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason });
  expect(data).toStrictEqual(original);
}

function accepted(data: unknown): SaveEnvelope {
  const result = readSnapshot(data);
  if (!result.ok) throw new Error(`Rejected as ${result.reason}`);
  return result.snapshot;
}

describe('save envelope', () => {
  it('carries the versions, revision, UI date and state', () => {
    expect(createSnapshot(playedState(), 3, savedAt)).toStrictEqual({
      schemaVersion: SCHEMA_VERSION,
      contentVersion: 1,
      saveRevision: 3,
      savedAt,
      state: playedState(),
    });
    expect(accepted(createSnapshot(playedState(), 1)).saveRevision).toBe(1);
  });

  it('keeps the captured state while the game goes on', () => {
    const state = playedState();
    const snapshot = createSnapshot(state, 1, savedAt);

    step(state, createPauseController());
    drawInt(state, 100);
    state.characters.reverse();

    expect(snapshot.state).toStrictEqual(playedState());
  });

  it('keeps the next draws and tick through a JSON round trip', () => {
    const state = playedState();
    const restored = accepted(stored()).state;

    expect(restored).toStrictEqual(state);
    for (const bound of [2 ** 32, 7, 2 ** 31 + 1]) expect(drawInt(restored, bound)).toBe(drawInt(state, bound));
    step(state, createPauseController());
    step(restored, createPauseController());
    expect(restored.tick).toBe(251);
    expect(restored).toStrictEqual(state);
  });

  it('round trips the service transition and phase start tick', () => {
    const state = createGameState(1);
    for (let i = 0; i < 600; i += 1) step(state, createPauseController());
    const restored = accepted(JSON.parse(JSON.stringify(createSnapshot(state, 1, savedAt)))).state;
    expect(restored).toStrictEqual(state);
    expect(restored).toMatchObject({ tick: 600, phase: 'service', phaseStartTick: 600 });
  });

  it('returns a copy that shares nothing with the input', () => {
    const data = stored();
    const snapshot = accepted(data);
    snapshot.state.characters[0]!.id = 'hero-2';
    snapshot.state.tick = 0;

    expect(data).toStrictEqual(stored());
  });

  it.each([
    { phase: 'morning', ticks: 600 },
    { phase: 'service', ticks: 18_000 },
    { phase: 'closing', ticks: 600 },
    { phase: 'evening', ticks: 0 },
    { phase: 'night', ticks: 0 },
  ])('accepts $phase up to $ticks ticks and no further', ({ phase, ticks }) => {
    const data = stored();
    Object.assign(data.state, { phase, phaseStartTick: 100, tick: 100 + ticks });
    expect(accepted(data).state.tick).toBe(100 + ticks);

    expectRejected((damaged) => Object.assign(damaged.state, { phase, phaseStartTick: 100, tick: 101 + ticks }));
  });

  it('accepts the limits of the seed and RNG range', () => {
    const data = stored();
    Object.assign(data.state, { seed: 0, rngState: 0xffff_ffff });
    expect(accepted(data).state).toMatchObject({ seed: 0, rngState: 0xffff_ffff });
  });
});

describe('rejected saves', () => {
  it.each([undefined, null, 0, '', 'save', true, [], {}])('rejects %j as a whole save', (data) => {
    expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });

  const envelopeFields = ['schemaVersion', 'contentVersion', 'saveRevision', 'savedAt', 'state'];
  const stateFields = Object.keys(createGameState(0));

  it.each(envelopeFields)('rejects a missing %s', (field) => {
    expectRejected((data) => delete data[field]);
  });

  it.each(stateFields)('rejects a missing state.%s', (field) => {
    expectRejected((data) => delete data.state[field]);
  });

  it('rejects unknown fields instead of dropping them', () => {
    expectRejected((data) => { data.extra = 1; });
    expectRejected((data) => { data.state.extra = 1; });
    expectRejected((data) => { data.state.characters[0].extra = 1; });
  });

  const hero1 = { id: 'hero-1', cell: { x: 2, y: 3 }, walk: null, task: null, carrying: null };
  const hero2 = { id: 'hero-2', cell: { x: 9, y: 3 }, walk: null, task: null, carrying: null };
  const uint32 = [-1, 2 ** 32, 1.5, NaN, '1', null];
  const count = [-1, 1.5, NaN, Infinity, 2 ** 53, '1', null];
  it.each<[string, unknown[]]>([
    ['seed', uint32],
    ['rngState', uint32],
    ['tick', count],
    ['day', [0, ...count]],
    ['phaseStartTick', [251, ...count]],
    ['phase', ['lunch', 'toString', '__proto__', 0, null]],
    ['activeCharacterId', ['hero-3', '', 1, null]],
    ['view', ['kitchen', 'Focus', '', 0, true, null, { x: 0, y: 0, zoom: 1 }]],
    ['characters', [
      null,
      {},
      [],
      [hero1],
      [hero1, hero1],
      [hero2, hero2],
      [hero1, { ...hero2, id: 'hero-3' }],
      [hero1, null],
      [hero1, 'hero-2'],
      [hero1, { id: 'hero-2' }],
      [hero1, hero2, hero1],
      new Array(2),
    ]],
  ])('rejects corrupt state.%s', (field, values) => {
    for (const value of values) expectRejected((data) => { data.state[field] = value; });
  });

  it('rejects a corrupt revision, date or state', () => {
    for (const value of [0, ...count]) expectRejected((data) => { data.saveRevision = value; });
    for (const value of ['', 'yesterday', '2026-12-25', '2026-13-01T00:00:00.000Z', 0, null]) {
      expectRejected((data) => { data.savedAt = value; });
    }
    for (const value of [null, [], 'state']) expectRejected((data) => { data.state = value; });
  });

  it.each([['schemaVersion', SCHEMA_VERSION + 1], ['contentVersion', 2]] as const)('tells an unsupported %s from a corrupt one', (field, newer) => {
    expectRejected((data) => { data[field] = newer; }, 'unsupported-version');
    for (const value of [0, -1, 1.5, '1', null]) expectRejected((data) => { data[field] = value; });
  });

  it('reports a newer schema even when its fields differ', () => {
    expect(readSnapshot({ schemaVersion: SCHEMA_VERSION + 1, world: {} })).toEqual({ ok: false, reason: 'unsupported-version' });
  });
});

describe('saved walks', () => {
  /** hero-1 heads for the stove over (3,3), (3,2), (3,1); hero-2 for the cash desk. */
  function walking(): any {
    const state = awaitEggs(createGameState(1));
    const pause = createPauseController();
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' });
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' });
    step(state, pause);
    return JSON.parse(JSON.stringify(createSnapshot(state, 1, savedAt)));
  }

  function expectCorrupt(damage: (first: any, second: any) => void) {
    const data = walking();
    damage(data.state.characters[0], data.state.characters[1]);
    const original = structuredClone(data);
    expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason: 'corrupt' });
    expect(data).toStrictEqual(original);
  }

  it('returns a copy of the walk that shares nothing with the input', () => {
    const data = walking();
    const walk = accepted(data).state.characters[0]!.walk!;
    walk.path[0]!.x = 99;
    walk.path.pop();
    expect(data).toStrictEqual(walking());
  });

  it.each([
    ['outside the room', { x: -1, y: 0 }],
    ['past the far edge', { x: 12, y: 0 }],
    ['inside a station', { x: 3, y: 0 }],
    ['between cells', { x: 2.5, y: 3 }],
    ['not a cell', { x: 2 }],
    ['with an extra field', { x: 2, y: 3, z: 0 }],
    ['missing', null],
  ])('rejects a hero cell that is %s', (_, cell) => {
    expectCorrupt((first) => { first.cell = cell; first.walk = null; });
  });

  it.each<[string, (walk: any) => void]>([
    ['a missing field', (walk) => delete walk.stepTicks],
    ['an extra field', (walk) => { walk.speed = 2; }],
    ['a finished step', (walk) => { walk.stepTicks = 3; }],
    ['a negative step', (walk) => { walk.stepTicks = -1; }],
    ['a fraction of a tick', (walk) => { walk.stepTicks = 0.5; }],
    ['no path', (walk) => { walk.path = []; }],
    ['a path that is not a list', (walk) => { walk.path = 'stove'; }],
    ['a hole in the path', (walk) => { walk.path = new Array(1); }],
    ['an endless path', (walk) => { walk.path = Array.from({ length: 101 }, (_, i) => ({ x: i % 2 ? 2 : 3, y: 3 })); }],
    ['a jump', (walk) => { walk.path.splice(1, 1); }],
    ['a step on the spot', (walk) => { walk.path.unshift({ x: 2, y: 3 }); }],
    ['a step into a station', (walk) => { walk.path.push({ x: 3, y: 0 }); }],
    ['an unknown target', (walk) => { walk.targetId = 'piano'; }],
    ['another target than the path leads to', (walk) => { walk.targetId = 'sink'; }],
    ['a cancelled walk with more than the begun step', (walk) => { walk.targetId = null; }],
    ['a cancelled walk with no begun step', (walk) => { Object.assign(walk, { targetId: null, stepTicks: 0, path: walk.path.slice(0, 1) }); }],
  ])('rejects %s', (_, damage) => {
    expectCorrupt((first) => damage(first.walk));
  });

  it('rejects two owners of one target', () => {
    expectCorrupt((first, second) => {
      Object.assign(second, { cell: first.cell, walk: first.walk });
    });
  });
});

describe('view choice', () => {
  it('round trips overview with both walks and the selected hero, and no camera coordinates', () => {
    const state = awaitEggs(createGameState(1));
    const pause = createPauseController();
    dispatch(state, pause, { type: 'SELECT_CHARACTER', characterId: 'hero-2' });
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' });
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' });
    step(state, pause);
    dispatch(state, pause, { type: 'TOGGLE_OVERVIEW' });

    const data = JSON.parse(JSON.stringify(createSnapshot(state, 1, savedAt)));
    const restored = accepted(data).state;

    expect(data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(restored).toStrictEqual(state);
    expect(restored).toMatchObject({ view: 'overview', activeCharacterId: 'hero-2' });
    expect(restored.characters.map(({ walk }) => walk?.targetId)).toEqual(['stove', 'cash-desk']);
    expect(Object.keys(data.state).sort()).toEqual(Object.keys(createGameState(0)).sort());
    expect(data.state.view).toBe('overview');
  });
});

/** The stored heroes of an old save as the current schema holds them. */
const withTasks = <T>(characters: T[]) => characters.map((hero) => ({ ...hero, task: null, carrying: null }));
/** Old saves knew only the chop, and counted no boost. */
const emptyHanded = <T extends { task: object | null }>(characters: T[]) => characters.map((hero) => (
  { ...hero, task: hero.task && { ...hero.task, targetId: 'cutting-board', boosted: 0, dishId: null }, carrying: null }));
const emptyStove = { stations: { stove: null, stove2: null } };
/** A save from before hints stays without them. */
const untaught = { learned: [], hints: false };
/** What the guest schemas added, as an older save gets it. */
const startingWares = { batches: createGameState(0).batches, wares: createGameState(0).wares, tableWares: createGameState(0).tableWares };
const emptySkills = { loan: null, soldItems: [], skills: [], book: { visits: {}, facts: {}, orders: [], totals: {} }, prices: createGameState(0).prices };
const defaultShop = { ...emptySkills, items: [], menu: ['tea', 'toast', 'fried-eggs'], stopList: [], reputation: 6500, reviews: [], growth: startGrowth(), story: untaught };
/** What a save from after Day 1 gets: the gift of that evening. */
const gifted = () => { const growth = startGrowth(); growth['hero-2'].sp = 1; return growth; };
const noHistory = { ...defaultShop, tally: { arrived: 0, paid: 0, lost: {}, served: {} }, history: [] };
const noService = { ...startingWares, ...noHistory, arrivals: [], guests: [], orders: [], pass: [], cashMinor: 90_000, ledger: { openingMinor: 90_000, entries: [] } };

describe('saved stove', () => {
  /** Eggs went on at tick 9, when hero-1 arrived; 41 ticks later hero-1 has walked away. */
  function heating() {
    const state = awaitEggs(createGameState(1));
    const pause = createPauseController();
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' });
    for (let i = 0; i < 9; i += 1) step(state, pause);
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'sink' });
    for (let i = 0; i < 41; i += 1) step(state, pause);
    return { state, pause };
  }

  const stored = (): any => JSON.parse(JSON.stringify(createSnapshot(heating().state, 1, savedAt)));

  it('round trips mid-heating and is ready, overcooks and burns on the same ticks', () => {
    const { state, pause } = heating();
    expect(state.stations).toEqual({ stove: pan(9), stove2: null });
    const restored = accepted(stored()).state;
    expect(restored).toStrictEqual(state);

    for (let i = 0; i < 300; i += 1) {
      step(state, pause);
      step(restored, pause);
      expect(heatOf(restored.stations.stove!, restored.tick)).toEqual(heatOf(state.stations.stove!, state.tick));
    }
    expect(restored).toStrictEqual(state);
  });

  it('migrates a v22 pan and round trips two purchased pans', () => {
    const old = stored();
    old.schemaVersion = 22;
    delete old.state.soldItems; delete old.state.loan;
    delete old.state.book.orders;
    delete old.state.book.totals;
    delete old.state.dishwasher;
    delete old.state.prices;
    delete old.state.stations.stove2;
    for (const guest of old.state.guests) delete guest.warned;
    const migrated = accepted(old).state;
    expect(migrated.stations).toEqual({ stove: old.state.stations.stove, stove2: null });
    migrated.items.push('second-burner');
    migrated.stations.stove2 = pan(10);
    expect(accepted(createSnapshot(migrated, 2)).state.stations).toEqual(migrated.stations);
    migrated.items = [];
    expect(readSnapshot(createSnapshot(migrated, 3))).toEqual({ ok: false, reason: 'corrupt' });
  });

  it('shares nothing with the input', () => {
    const data = stored();
    accepted(data).state.stations.stove!.startTick = 0;
    expect(data).toStrictEqual(stored());
  });

  it.each<[string, (state: any) => void]>([
    ['no stations', (state) => delete state.stations],
    ['no stove', (state) => { state.stations = {}; }],
    ['another station', (state) => { state.stations.oven = null; }],
    ['a missing field', (state) => delete state.stations.stove.startTick],
    ['a stored stage', (state) => { state.stations.stove.stage = 'ready'; }],
    ['an unknown dish', (state) => { state.stations.stove.food.dishId = 'borshch'; }],
    ['a dish that does not start on the stove', (state) => { state.stations.stove.food.dishId = 'toast'; }],
    ['a pan that is already cooked', (state) => { Object.assign(state.stations.stove.food, { stepsDone: 1, doneness: 100 }); }],
    ['a pan from the future', (state) => { state.stations.stove.startTick = state.tick + 1; }],
    ['a negative start', (state) => { state.stations.stove.startTick = -1; }],
    ['a fractional start', (state) => { state.stations.stove.startTick = 1.5; }],
  ])('rejects %s', (_, damage) => {
    const data = stored();
    damage(data.state);
    expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('migration from v4', () => {
  it('finds the stove empty, keeps the task and brings the daughter out of the kitchen', () => {
    const original = structuredClone(v4Save);
    const snapshot = accepted(freeze(structuredClone(v4Save)));
    const [cook, daughter] = emptyHanded(original.state.characters);

    // She was on her way to the stove, which is the father's now.
    expect(snapshot).toStrictEqual({ ...original, schemaVersion: SCHEMA_VERSION, state: { ...original.state, dishwasher: null, characters: [cook, { ...daughter!, cell: { x: 9, y: 3 }, walk: null }], ...emptyStove, ...noService } });
    expect(accepted(JSON.parse(JSON.stringify(snapshot)))).toStrictEqual(snapshot);
  });

  it.each([1, 2, 3, 4])('rejects a v%i save that already has stations', (schemaVersion) => {
    const source = [v1Save, v2Save, v3Save, v4Save][schemaVersion - 1]!;
    expect(readSnapshot({ ...source, state: { ...source.state, ...emptyStove, arrivals: [], guests: [], orders: [] } })).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('saved tasks', () => {
  /** hero-1 chops by hand with a stroke under way; hero-2 stands where a walk left them. */
  function chopping(): { state: GameState; pause: ReturnType<typeof createPauseController> } {
    const state = createGameState(1);
    const pause = createPauseController();
    dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' });
    while (state.characters[0]!.walk) step(state, pause);
    for (let i = 0; i < 4; i += 1) step(state, pause);
    dispatch(state, pause, { type: 'GESTURE_PROGRESS', characterId: 'hero-1' });
    step(state, pause);
    return { state, pause };
  }

  const stored = (state: GameState): any => JSON.parse(JSON.stringify(createSnapshot(state, 1, savedAt)));

  it('round trips mid-task and finishes on the same tick with one completion', () => {
    const { state, pause } = chopping();
    expect(state.characters[0]!.task).toEqual({ operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'manual', progress: 20, boostTicks: 5, boosted: 8, dishId: null });
    const restored = accepted(stored(state)).state;
    expect(restored).toStrictEqual(state);

    const run = (game: GameState) => {
      const events: TaskEvent[] = [];
      const done: number[] = [];
      for (let i = 0; i < 100; i += 1) {
        step(game, pause, events);
        if (events.length > done.length) done.push(game.tick);
      }
      return { events, done, game };
    };
    const whole = run(state);
    expect(run(restored)).toEqual(whole);
    expect(whole.events).toEqual([{ type: 'TASK_COMPLETED', characterId: 'hero-1', operationId: 'chop' }]);
  });

  it('round trips a task still on its way, keeping the station reserved', () => {
    const state = createGameState(1);
    const pause = createPauseController();
    dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' });
    step(state, pause);

    const restored = accepted(stored(state)).state;

    expect(restored).toStrictEqual(state);
    expect(dispatch(restored, pause, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'chop' })).toMatchObject({ accepted: false, reason: 'other-hero' });
  });

  it.each<[string, (data: any, first: any, second: any) => void]>([
    ['no task field', (_, first) => delete first.task],
    ['a missing field', (_, first) => delete first.task.boostTicks],
    ['an extra field', (_, first) => { first.task.startedTick = 1; }],
    ['an unknown operation', (_, first) => { first.task.operationId = 'juggle'; }],
    ['an unknown stage', (_, first) => { first.task.stage = 'done'; }],
    ['an unknown mode', (_, first) => { first.task.mode = 'auto'; }],
    ['a finished task', (_, first) => { first.task.progress = 240; }],
    ['negative progress', (_, first) => { first.task.progress = -1; }],
    ['fractional progress', (_, first) => { first.task.progress = 1.5; }],
    ['a stacked boost', (_, first) => { first.task.boostTicks = 7; }],
    ['a boost on passive work', (_, first) => { first.task.mode = 'passive'; }],
    ['more boost than progress', (_, first) => { first.task.boosted = 21; }],
    ['another station than the operation has', (_, first) => { first.task.targetId = 'counter'; }],
    ['a dish for work that makes no food', (_, first) => { first.task.dishId = 'toast'; }],
    ['work away from the station', (_, first) => { first.cell = { x: 2, y: 3 }; }],
    ['walking with no walk', (_, first) => { Object.assign(first.task, { stage: 'walking', mode: 'passive', progress: 0, boostTicks: 0 }); }],
    ['work during a walk', (_, first) => { first.walk = { targetId: null, path: [{ x: 2, y: 2 }], stepTicks: 1 }; }],
    ['manual work in overview', (data) => { data.state.view = 'overview'; }],
    ['manual work by the other hero', (data) => { data.state.activeCharacterId = 'hero-2'; }],
    ['two tasks on one station', (_, first, second) => {
      Object.assign(second, { cell: first.cell, task: { ...first.task, mode: 'passive', boostTicks: 0 } });
    }],
    ['a walk to a station held by a task', (_, __, second) => {
      second.cell = { x: 2, y: 2 };
      second.walk = { targetId: 'cutting-board', path: [{ x: 2, y: 1 }], stepTicks: 0 };
    }],
  ])('rejects %s', (_, damage) => {
    const data = stored(chopping().state);
    damage(data, data.state.characters[0], data.state.characters[1]);
    expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('migration from v3', () => {
  it('gives no hero a task and keeps everything else', () => {
    const original = structuredClone(v3Save);
    const snapshot = accepted(freeze(structuredClone(v3Save)));

    expect(snapshot).toStrictEqual({ ...original, schemaVersion: SCHEMA_VERSION, state: { ...original.state, dishwasher: null, characters: withTasks(original.state.characters), ...emptyStove, ...noService } });
    expect(snapshot.state.view).toBe('overview');
    expect(snapshot.state.characters.map(({ walk }) => walk?.targetId)).toEqual(['cutting-board', 'cash-desk']);
    expect(accepted(JSON.parse(JSON.stringify(snapshot)))).toStrictEqual(snapshot);
  });

  it.each([1, 2, 3])('rejects a v%i save that already has tasks', (schemaVersion) => {
    const source = [v1Save, v2Save, v3Save][schemaVersion - 1]!;
    const characters = source.state.characters.map((hero) => ({ ...hero, task: null }));
    expect(readSnapshot({ ...source, state: { ...source.state, characters } })).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('migration from v2', () => {
  it('opens focused and keeps both walks and the selected hero', () => {
    const original = structuredClone(v2Save);
    const snapshot = accepted(freeze(structuredClone(v2Save)));

    expect(snapshot).toStrictEqual({ ...original, schemaVersion: SCHEMA_VERSION, state: { ...original.state, dishwasher: null, view: 'focus', characters: withTasks(original.state.characters), ...emptyStove, ...noService } });
    expect(snapshot.state.activeCharacterId).toBe('hero-2');
    expect(snapshot.state.characters.map(({ walk }) => walk?.targetId)).toEqual(['stove', 'cash-desk']);
    expect(accepted(JSON.parse(JSON.stringify(snapshot)))).toStrictEqual(snapshot);
  });

  it.each([1, 2])('rejects a v%i save that already has a view', (schemaVersion) => {
    const source = schemaVersion === 1 ? v1Save : v2Save;
    expect(readSnapshot({ ...source, state: { ...source.state, view: 'focus' } })).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('migration from v1', () => {
  it('puts both heroes on their starting cells and keeps everything else', () => {
    const original = structuredClone(v1Save);
    const snapshot = accepted(freeze(structuredClone(v1Save)));

    expect(snapshot).toStrictEqual({
      ...original,
      schemaVersion: SCHEMA_VERSION,
      state: { ...original.state, dishwasher: null, characters: createGameState(0).characters, view: 'focus', ...emptyStove, ...noService },
    });
    // The migrated snapshot is itself a valid current save.
    expect(accepted(JSON.parse(JSON.stringify(snapshot)))).toStrictEqual(snapshot);
    expect(v1Save).toStrictEqual(original);
  });

  it('rejects a damaged v1 save instead of repairing it', () => {
    for (const characters of [createGameState(0).characters, [{ id: 'hero-1' }], [{ id: 'hero-1' }, { id: 'hero-1' }]]) {
      const data = { ...v1Save, state: { ...v1Save.state, characters } };
      expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
    }
  });
});


describe('migration from v5', () => {
  it('starts without guests and draws only future arrivals in service', () => {
    expect(accepted(v5Save).state).toMatchObject({ arrivals: [], guests: [], orders: [] });
    const old = structuredClone(v5Save);
    old.state.phase = 'service'; old.state.phaseStartTick = 600; old.state.tick = 2100;
    const first = accepted(old).state, second = accepted(old).state;
    expect(first.guests).toEqual([]);
    expect(first.arrivals.length).toBeGreaterThan(0);
    expect(first.arrivals.every(a => a.tick > first.tick)).toBe(true);
    expect(first).toEqual(second);
  });
});

it('migrates a v6 save with no orders', () => { expect(accepted(v6Save).state.orders).toEqual([]); });

describe('migration from v7', () => {
  it('empties the hands and the pass, starts the cash and times no guest', () => {
    const original = structuredClone(v7Save);
    const { state } = accepted(freeze(structuredClone(v7Save)));

    expect(state).toStrictEqual({ ...original.state, dishwasher: null, characters: emptyHanded(original.state.characters),
      stations: { stove: freePan(pan(750)), stove2: null }, guests: original.state.guests.map((guest) => ({ ...guest, sinceTick: 0, quality: null, ware: null, substituted: false, greeted: false, warned: false })), pass: [], cashMinor: 90_000, ledger: { openingMinor: 90_000, entries: [] }, ...startingWares, ...noHistory });
    expect(accepted(createSnapshot(state, 1)).state).toStrictEqual(state);
  });

  it('keeps a pan without an order, which cooks into food like any other', () => {
    const old = structuredClone(v7Save);
    Object.assign(old.state, { guests: [], orders: [] });
    const { state } = accepted(old);
    expect(state.stations.stove).toEqual(freePan(pan(v7Save.state.stations.stove.startTick)));

    state.characters[0]!.cell = { x: 3, y: 1 };
    dispatch(state, createPauseController(), { type: 'WALK', characterId: 'hero-1', targetId: 'stove' });
    expect(state.stations.stove).toBeNull();
    expect(state.characters[0]!.carrying).toEqual(free(cooked()));
  });

  it.each<[string, (state: any) => void]>([
    ['hands', (state) => { state.characters[0].carrying = null; }],
    ['a pass', (state) => { state.pass = []; }],
    ['cash', (state) => { state.cashMinor = 90_000; }],
    ['a timed guest', (state) => { state.guests[0].sinceTick = 0; }],
    ['a guest who eats', (state) => { state.guests[0].phase = 'eating'; }],
  ])('rejects a v7 save that already has %s', (_, damage) => {
    const data = structuredClone(v7Save);
    damage(data.state);
    expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('migration from v8', () => {
  it('leaves pan food to be plated, takes the pass as plated and wastes what the daughter held unplated', () => {
    const { state } = accepted(freeze(structuredClone(v8Save)));
    const [first, second] = state.characters;

    expect(first!.task).toEqual({ operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'manual', progress: 50, boostTicks: 4, boosted: 0, dishId: null });
    expect(second!.carrying).toBeNull();
    expect(state.stations.stove).toEqual(freePan(pan(750)));
    expect(state.pass).toEqual([free({ ...plated(), platedTick: 900 })]);
    expect(state.guests[0]).toMatchObject({ phase: 'eating', quality: null, ware: 'plate' });
    // The meal and the passed eggs each took a plate out of the clean ones.
    expect(state.wares.plate).toEqual({ clean: 4, dirty: 0 });
    expect(state).toMatchObject({ cashMinor: 97_000, orders: v8Save.state.orders });
    expect(accepted(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).state).toStrictEqual(state);
  });

  it.each<[string, (state: any) => void]>([
    ['a recipe step', (state) => { state.pass[0].stepsDone = 2; }],
    ['a station in the task', (state) => { state.characters[0].task.targetId = 'cutting-board'; }],
    ['the counter at work', (state) => { state.characters[0].task.operationId = 'assemble'; }],
    ['a quality', (state) => { state.guests[0].quality = 79; }],
  ])('rejects a v8 save that already has %s', (_, damage) => {
    const data = structuredClone(v8Save);
    damage(data.state);
    expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('saved recipes', () => {
  /** Hero 1 plates eggs by hand, hero 2 holds a plated toast, tea is on the stove. */
  function cookingAll(): { state: GameState; pause: ReturnType<typeof createPauseController> } {
    const state = awaitEggs(createGameState(1), 2);
    const pause = createPauseController();
    state.characters[0]!.carrying = cooked(90);
    state.characters[1]!.carrying = plated(100, 'toast');
    state.stations.stove = pan(0, 'tea');
    takeWares(state);
    dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' });
    while (state.characters[0]!.walk) step(state, pause);
    dispatch(state, pause, { type: 'GESTURE_PROGRESS', characterId: 'hero-1' });
    for (let i = 0; i < 3; i += 1) step(state, pause);
    return { state, pause };
  }
  const stored = (): any => JSON.parse(JSON.stringify(createSnapshot(cookingAll().state, 1, savedAt)));
  /** The father with an assembled toast instead of his work, to damage. */
  const heldToast = (state: any) => Object.assign(state.characters[0], { task: null, carrying: { ...plated(100, 'toast'), stepsDone: 1, worked: 210, doneness: null, platedTick: null } }).carrying;

  it('round trips mid-plating and finishes with the same food', () => {
    const { state, pause } = cookingAll();
    expect(state.characters[0]!.task).toMatchObject({ targetId: 'counter', dishId: 'fried-eggs', progress: 21, boosted: 21 });
    const restored = accepted(stored()).state;
    expect(restored).toStrictEqual(state);
    for (let i = 0; i < 100; i += 1) { step(state, pause); step(restored, pause); }
    expect(restored).toStrictEqual(state);
    // Six boosted ticks of 7 out of 210, the rest passive.
    expect(restored.characters[0]!.carrying).toMatchObject({ stepsDone: 2, boosted: 42, worked: 210 });
  });

  it.each<[string, (state: any) => void]>([
    ['unplated food on the pass', (state) => { state.pass = [state.characters[0].carrying]; }],
    ['food with no step done in hands', (state) => { Object.assign(heldToast(state), { stepsDone: 0, worked: 0 }); }],
    ['more steps than the recipe has', (state) => { state.characters[0].carrying.stepsDone = 3; }],
    ['doneness before the heat', (state) => { heldToast(state).doneness = 100; }],
    ['heated food without doneness', (state) => { state.characters[0].carrying.doneness = null; }],
    ['a plating time before the last step', (state) => { state.characters[0].carrying.platedTick = 1; }],
    ['counter work that never happened', (state) => { state.stations.stove.food.worked = 210; }],
    ['more boost than work', (state) => { heldToast(state).boosted = 211; }],
    ['a task for another dish than the one held', (state) => { state.characters[0].task.dishId = 'tea'; }],
    ['assembly of a dish that starts on the stove', (state) => { state.characters[0].carrying = null; }],
    ['a quality before serving', (state) => { state.guests[0].quality = 79; }],
    ['a quality above 100', (state) => { Object.assign(state.guests[0], { phase: 'eating', quality: 101 }); }],
  ])('rejects %s', (_, damage) => {
    const data = stored();
    damage(data.state);
    expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('saved food and cash', () => {
  const egg = plated();
  /** One guest eating, one waiting at the desk, a full pass and a dish in hand. */
  function serving(): any {
    const state = awaitEggs(createGameState(1), 2);
    Object.assign(state, { tick: 50, pass: [egg, egg, egg], cashMinor: 97_000, ledger: { openingMinor: 97_000, entries: [] } });
    state.characters[0]!.carrying = cooked(41);
    Object.assign(state.guests[0]!, { phase: 'eating', sinceTick: 10, ware: 'plate' });
    Object.assign(state.guests[1]!, { phase: 'paying', sinceTick: 40, patience: 0, tableId: null, cell: { x: 9, y: 6 } });
    return JSON.parse(JSON.stringify(createSnapshot(takeWares(state), 1, savedAt)));
  }

  it('round trips a copy that shares nothing with the input', () => {
    const data = serving();
    const { state } = accepted(data);
    expect(state).toStrictEqual(data.state);
    state.pass[0]!.doneness = 40;
    state.characters[0]!.carrying!.doneness = 100;
    expect(data).toStrictEqual(serving());
  });

  it('reloads a meal near its end and frees the table on the same tick', () => {
    const data = serving();
    data.state.tick = 209;
    const { state } = accepted(data);
    advanceGuests(state);
    expect(state.guests[0]!.phase).toBe('eating');
    state.tick++;
    advanceGuests(state);
    expect(state.guests[0]).toMatchObject({ phase: 'to-desk', tableId: null });
  });

  it('finishes an overdue v28 meal on the first active tick after loading', () => {
    const data = serving();
    data.schemaVersion = 28;
    delete data.state.soldItems; delete data.state.loan;
    delete data.state.book.totals;
    for (const guest of data.state.guests) delete guest.warned;
    data.state.tick = 310;
    const { state } = accepted(data);
    expect(state.guests[0]!.phase).toBe('eating');
    expect(accepted(createSnapshot(state, 2)).state).toEqual(state);
    state.tick++;
    advanceGuests(state);
    expect(state.guests[0]).toMatchObject({ phase: 'to-desk', tableId: null, ware: 'plate' });
  });

  it.each([['office', 150], ['couple', 400], ['gourmet', 350]] as const)('reloads the long meal of the %s guest and ends it after %i ticks', (type, duration) => {
    const data = serving();
    Object.assign(data.state, { day: 2, phase: 'service' });
    data.state.tick = 10 + duration - 1;
    Object.assign(data.state.guests[0], { id: 'g2-1', type, budgetMinor: 11_000, patience: 1000 });
    Object.assign(data.state.guests[1], { id: 'g2-2' });
    data.state.orders.forEach((order: any, i: number) => { order.id = order.guestId = `g2-${i + 1}`; });
    const { state } = accepted(data);
    advanceGuests(state);
    expect(state.guests[0]).toMatchObject({ type, phase: 'eating', tableId: 'table-1' });
    state.tick++;
    advanceGuests(state);
    expect(state.guests[0]).toMatchObject({ phase: 'to-desk', tableId: null });
    data.state.tick++;
    expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });

  it.each<[string, (state: any) => void]>([
    ['a fourth place on the pass', (state) => { state.pass.push(egg); }],
    ['an empty place on the pass', (state) => { state.pass[0] = null; }],
    ['a hole on the pass', (state) => { state.pass = new Array(1); }],
    ['an unknown dish', (state) => { state.pass[0].dishId = 'borshch'; }],
    ['food burnt in hand', (state) => { state.characters[0].carrying.doneness = 39; }],
    ['food with an owner', (state) => { state.pass[0].orderId = 'g1-1'; }],
    ['negative cash', (state) => { state.cashMinor = -1; }],
    ['fractional cash', (state) => { state.cashMinor = 1.5; }],
    ['a meal that should be over', (state) => { state.tick = 210; }],
    ['a meal from the future', (state) => { state.guests[0].sinceTick = 51; }],
    ['a timed guest who is not timed', (state) => { state.guests[0].phase = 'waiting-food'; }],
    ['a payer at a table', (state) => { state.guests[1].tableId = 'table-2'; }],
    ['a payer away from the desk', (state) => { state.guests[1].cell = { x: 9, y: 4 }; }],
    ['a payer without an order', (state) => { state.orders.pop(); }],
    ['an unknown phase', (state) => { state.guests[0].phase = 'toString'; }],
  ])('rejects %s', (_, damage) => {
    const data = serving();
    damage(data.state);
    expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason: 'corrupt' });
  });
});


describe('ware counts in saves', () => {
  it('migrates v9, taking the wares in use out of the clean ones', () => {
    const state = accepted(v9Save).state;
    expect(state.wares).toEqual({ plate: { clean: 4, dirty: 0 }, cup: { clean: 2, dirty: 0 } });
    expect(state.tableWares).toEqual({ 'table-1': null, 'table-2': null });
    expect(state.pass).toEqual(v9Save.state.pass.map(free));
    expect(accepted(createSnapshot(state, 1)).state).toEqual(state);
  });

  it('migrates v10, taking the wares in use out of its counts', () => {
    const original = structuredClone(v10Save);
    const { state } = accepted(freeze(structuredClone(v10Save)));
    // The one clean plate went to the meal, and a dirty one to the passed eggs.
    expect(state.wares).toEqual({ plate: { clean: 0, dirty: 4 }, cup: { clean: 2, dirty: 0 } });
    expect(state.guests[0]).toMatchObject({ phase: 'eating', ware: 'plate' });
    expect(state.pass).toEqual(original.state.pass.map(free));
    expect(accepted(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).state).toStrictEqual(state);
  });

  it('unplates the food in hands and drops the passed food that had no ware to be on', () => {
    const data: any = structuredClone(v10Save);
    const tea = uncosted(plated(100, 'tea'));
    Object.assign(data.state, { guests: [], orders: [], pass: [tea, tea, tea], wares: { plate: { clean: 6, dirty: 0 }, cup: { clean: 2, dirty: 0 } } });
    data.state.characters[0].carrying = tea;
    data.state.characters[1].carrying = uncosted(plated(100, 'toast'));
    const { state } = accepted(data);
    expect(state.characters[0]!.carrying).toEqual(free(tea));
    expect(state.pass).toEqual([free(tea)]);
    expect(state.wares).toEqual({ plate: { clean: 5, dirty: 0 }, cup: { clean: 0, dirty: 0 } });

    data.state.wares.plate = { clean: 0, dirty: 0 };
    expect(readSnapshot(data).ok).toBe(false);
    Object.assign(data.state, { wares: { plate: { clean: 0, dirty: 6 }, cup: { clean: 2, dirty: 0 } } });
    data.state.pass = Array(3).fill(uncosted(plated()));
    data.state.characters[0].carrying = uncosted(plated());
    data.state.characters[1].carrying = uncosted(plated(100, 'toast'));
    // Six plates cover five dishes, so nothing is lost.
    expect(accepted(data).state.wares.plate).toEqual({ clean: 0, dirty: 1 });
  });

  it('drops a plating under way that has no clean ware left', () => {
    const data: any = structuredClone(v10Save);
    Object.assign(data.state, { guests: [], orders: [], pass: [], wares: { plate: { clean: 0, dirty: 6 }, cup: { clean: 2, dirty: 0 } } });
    Object.assign(data.state.characters[0], { cell: { x: 1, y: 4 }, carrying: uncosted(cooked()), task: { operationId: 'assemble', targetId: 'counter', stage: 'working', mode: 'manual', progress: 30, boostTicks: 0, boosted: 0, dishId: 'fried-eggs' } });
    const { state } = accepted(data);
    expect(state.characters[0]).toMatchObject({ task: null, carrying: free(cooked()) });
  });

  /** A meal at table 1, a dirty table 2 that hero 2 clears, and a plate on the pass. */
  function inUse(): any {
    const state = awaitEggs(createGameState(1));
    Object.assign(state, { tick: 50, pass: [plated()] });
    Object.assign(state.guests[0]!, { phase: 'eating', sinceTick: 10, ware: 'plate' });
    state.tableWares['table-2'] = 'cup';
    dispatch(state, createPauseController(), { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'clear', targetId: 'table-2' });
    return JSON.parse(JSON.stringify(createSnapshot(takeWares(state), 1, savedAt)));
  }

  it('round trips wares under food, with a guest and on a table being cleared', () => {
    const data = inUse();
    expect(data.state.characters[1].task).toMatchObject({ operationId: 'clear', targetId: 'table-2' });
    expect(accepted(data).state).toStrictEqual(data.state);
  });

  it.each<[string, (state: any) => void]>([
    ['a ware too many', (state) => { state.wares.plate.clean++; }],
    ['a ware missing', (state) => { state.wares.cup.clean--; }],
    ['more wares than are owned', (state) => { state.wares.plate.dirty = 7; }],
    ['a fractional count', (state) => { state.wares.plate.clean = 1.5; }],
    ['a meal without a ware', (state) => { state.guests[0].ware = null; state.wares.plate.clean++; }],
    ['the wrong ware for the meal', (state) => { state.guests[0].ware = 'cup'; state.wares.cup.clean--; state.wares.plate.clean++; }],
    ['an unknown ware', (state) => { state.guests[0].ware = 'bowl'; }],
    ['an unknown table', (state) => { state.tableWares['table-3'] = null; }],
    ['a dirty table with a guest', (state) => { state.tableWares['table-1'] = 'plate'; state.wares.plate.clean--; }],
    ['clearing a clean table', (state) => { state.tableWares['table-2'] = null; state.wares.cup.clean++; }],
    ['two heroes clearing one table', (state) => { Object.assign(state.characters[0], { cell: state.characters[1].cell, walk: state.characters[1].walk, task: state.characters[1].task }); }],
  ])('rejects %s', (_, damage) => {
    const data = inUse();
    damage(data.state);
    expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

it('migrates v11 with the starting stock and round trips it', () => {
  const migrated = accepted(v11Save);
  expect(migrated.state.batches).toEqual(createGameState(0).batches);
  expect(accepted(migrated)).toEqual(migrated);
});

describe('food costs in saves', () => {
  it('migrates v12, keeping its stock and giving the food it holds no cost', () => {
    const { state } = accepted(freeze(structuredClone(v12Save)));
    expect(state.batches).toEqual(v12Save.state.batches);
    // The daughter's eggs were still to be plated; they had cost nothing, so nothing is booked.
    expect(state.characters[1]!.carrying).toBeNull();
    expect(state.ledger.entries).toEqual([]);
    expect(state.stations.stove).toEqual(freePan(v12Save.state.stations.stove));
    expect(state.pass).toEqual(v12Save.state.pass.map(free));
    expect(accepted(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).state).toStrictEqual(state);
  });

  function costly(): any {
    const state = awaitEggs(createGameState(1));
    state.pass = [plated()];
    state.characters[0]!.carrying = cooked();
    state.stations.stove = pan(0, 'tea');
    return JSON.parse(JSON.stringify(createSnapshot(takeWares(state), 1, savedAt)));
  }

  it('round trips the cost of food in hands, in the pan and on the pass', () => {
    const data = costly();
    const { state } = accepted(data);
    expect([state.characters[0]!.carrying!.costMinor, state.stations.stove!.food.costMinor, state.pass[0]!.costMinor]).toEqual([2400, 600, 2400]);
  });

  it.each<[string, (state: any) => void]>([
    ['no cost on passed food', (state) => { delete state.pass[0].costMinor; }],
    ['a negative cost', (state) => { state.characters[0].carrying.costMinor = -1; }],
    ['a fractional cost', (state) => { state.stations.stove.food.costMinor = 0.5; }],
  ])('rejects %s', (_, damage) => {
    const data = costly();
    damage(data.state);
    expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason: 'corrupt' });
  });

  it('rejects an assembly under way without its ingredients, but not one still on the way', () => {
    const state = awaitEggs(createGameState(1));
    state.orders[0]!.dishId = 'toast';
    dispatch(state, createPauseController(), { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' });
    const bare = () => {
      const data = createSnapshot(state, 1);
      data.state.batches.find(({ ingredientId }) => ingredientId === 'bread')!.count = 0;
      return readSnapshot(data).ok;
    };
    expect(state.characters[0]!.task!.stage).toBe('walking');
    expect(bare()).toBe(true);
    while (state.characters[0]!.walk) step(state, createPauseController());
    expect(state.characters[0]!.task!.stage).toBe('working');
    expect(bare()).toBe(false);
  });
});

 it('migrates v13 cash and food costs into an opening ledger', () => {
  const state = accepted(v13Save).state;
  // The eggs the daughter held unplated are booked as waste; the till is as it was.
  expect(state.ledger).toEqual({ openingMinor: 97000, entries: [{ id: '1-1', day: 1, kind: 'waste', amountMinor: 2400, entityId: 'fried-eggs' }] });
  expect(state.cashMinor).toBe(97000);
  expect(state.characters[1]!.carrying).toBeNull();
  expect(accepted(createSnapshot(state, 1)).state).toEqual(state);
});

it('rejects ledger corruption and a sale on an unpaid order', () => {
  expectRejected(data => { data.state.cashMinor++; });
  const data = accepted(v13Save);
  const entry = { id: '1-2', day: 1, kind: 'sale' as const, amountMinor: 7000, entityId: 'g1-1' };
  data.state.ledger.entries.push(entry);
  data.state.cashMinor += 7000;
  expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  entry.entityId = 'g1-2';
  data.state.ledger.entries.push({ ...entry, id: '1-3' });
  data.state.cashMinor += 7000;
  expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
});

it('round trips a night with closed books and bought stock, and rejects an upkeep filed under another day', () => {
  const state = createGameState(1);
  closeBooks(state);
  state.phase = 'night';
  expect(buyStock(state, [{ ingredientId: 'tea', count: 3 }])).toEqual([{ type: 'STOCK_BOUGHT', totalMinor: 1500 }]);
  expect(accepted(createSnapshot(state, 1)).state).toEqual(state);
  // Filed like this it could be taken a second time.
  expectRejected(data => {
    data.state.ledger.entries.push({ id: '1-1', day: 1, kind: 'upkeep', amountMinor: 0, entityId: '2' });
  });
});

describe('opening service early', () => {
  it('restores the planned arrivals and continues identically on either side of opening', () => {
    const before = createGameState(1234);
    for (let i = 0; i < 127; i++) step(before, createPauseController());
    const restoredBefore = accepted(createSnapshot(before, 1)).state;
    for (const state of [before, restoredBefore]) {
      expect(dispatch(state, createPauseController(), { type: 'OPEN_BISTRO' }).accepted).toBe(true);
    }
    expect(restoredBefore).toEqual(before);
    const restoredAfter = accepted(createSnapshot(before, 2)).state;
    expect(restoredAfter).toEqual(before);
    for (let i = 0; i < 30; i++) {
      step(before, createPauseController());
      step(restoredAfter, createPauseController());
    }
    expect(restoredAfter).toEqual(before);
  });
});

describe('migration from v14', () => {
  it('starts an empty tally and history and keeps everything else', () => {
    const original = structuredClone(v14Save);
    const { state } = accepted(freeze(structuredClone(v14Save)));

    expect(state).toStrictEqual({ ...original.state, dishwasher: null, stations: { ...original.state.stations, stove2: null }, guests: original.state.guests.map(guest => ({ ...guest, substituted: false, greeted: false, warned: false })), tally: { arrived: 0, paid: 0, lost: {}, served: {} }, history: [], ...defaultShop });
    expect(accepted(createSnapshot(state, 2)).state).toStrictEqual(state);
    // The day goes on to its evening.
    while (step(state, createPauseController())) accepted(createSnapshot(state, 3));
    expect(state).toMatchObject({ phase: 'evening', guests: [], orders: [] });
    expect(state.tally.arrived).toBe(original.state.arrivals.length);
  });

  it.each(['tally', 'history'])('rejects a v14 save that already has a %s', (field) => {
    const data: any = structuredClone(v14Save);
    data.state[field] = field === 'tally' ? { arrived: 0, paid: 0, lost: {}, served: {} } : [];
    expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('tally and history', () => {
  /** The morning of Day 3, after a day with a sale and a day with a purchase. */
  function thirdDay(): any {
    const data = stored();
    Object.assign(data.state, {
      day: 3,
      tally: { arrived: 2, paid: 1, lost: { closed: 1 }, served: { tea: 1 } },
      history: [1, 2].map(day => ({ day, openingMinor: 90_000, closingMinor: day === 1 ? 83_000 : 79_500, revenueMinor: day === 1 ? 3000 : 0,
        cogsMinor: 600, wasteMinor: 0, upkeepMinor: 10_000, purchasesMinor: day === 1 ? 0 : 500, equipmentMinor: 0, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0, tally: { arrived: 1, paid: 1, lost: {}, served: { tea: 1 } }, reputation: 6700, reviewCount: day })),
    });
    return data;
  }

  it('round trips', () => {
    const data = thirdDay();
    expect(accepted(data).state).toStrictEqual(data.state);
  });

  it.each<[string, (state: any) => void]>([
    ['no tally', state => { delete state.tally; }],
    ['an unknown loss', state => { state.tally.lost = { bored: 1 }; }],
    ['a paid guest among the lost', state => { state.tally.lost = { paid: 1 }; }],
    ['an empty count', state => { state.tally.lost = { queue: 0 }; }],
    ['an unknown dish', state => { state.tally.served = { borshch: 1 }; }],
    ['a negative count', state => { state.tally.arrived = -1; }],
    ['sums that do not lead to the closing cash', state => { state.history[0].closingMinor += 1; }],
    ['a day twice', state => { state.history[1].day = 1; }],
    ['today already finished', state => { state.history[1].day = 3; }],
    ['a rating past the top after a day', state => { state.history[0].reputation = 10_001; }],
    ['a fraction of a review', state => { state.history[0].reviewCount = 1.5; }],
    ['more than 30 days', state => { state.day = 40; state.history = Array.from({ length: 31 }, (_, i) => ({ ...state.history[0], day: i + 1 })); }],
  ])('rejects %s', (_, damage) => {
    const data = thirdDay();
    damage(data.state);
    expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });

  it.each(['evening', 'night'])('rejects a guest left in the house in the %s', (phase) => {
    const state = awaitEggs(createGameState(1));
    state.phase = phase as 'evening' | 'night';
    expect(readSnapshot(createSnapshot(state, 1))).toEqual({ ok: false, reason: 'corrupt' });
  });
});


describe('schema 16 shop', () => {
  it('migrates v15 with all dishes and no items', () => {
    const state = accepted(v15Save).state;
    expect(state).toStrictEqual({ ...v15Save.state, dishwasher: null, stations: { ...v15Save.state.stations, stove2: null }, guests: v15Save.state.guests.map(guest => ({ ...guest, substituted: false, greeted: false, warned: false })), ...defaultShop });
    expect(accepted(createSnapshot(state, 2)).state).toEqual(state);
  });
  it.each([
    (s: any) => { s.items = ['chalkboard', 'chalkboard']; },
    (s: any) => { s.items = ['unknown']; },
    (s: any) => { s.menu = []; },
    (s: any) => { s.menu = ['tea', 'tea']; },
    (s: any) => { s.menu = ['unknown']; },
  ])('rejects invalid item and menu data', damage => expectRejected(data => damage(data.state)));
});

describe('schema 17 unavailable orders', () => {
  it('migrates v16 guests and round trips the new fields', async () => {
    const old = (await import('../fixtures/save-v16.json')).default;
    const state = accepted(old).state;
    expect(state.stopList).toEqual([]);
    expect(state.guests.every(guest => !guest.substituted)).toBe(true);
    state.stopList = ['tea'];
    state.guests[0]!.substituted = true;
    expect(accepted(createSnapshot(state, 2)).state).toEqual(state);
  });
  it('rejects invalid stop lists and guest flags', () => {
    const state = accepted(v15Save).state;
    const save = createSnapshot(state, 1);
    save.state.stopList = ['tea', 'tea'];
    expect(readSnapshot(save).ok).toBe(false);
    save.state.stopList = ['unknown'];
    expect(readSnapshot(save).ok).toBe(false);
    save.state.stopList = [];
    (save.state.guests[0] as any).substituted = 'yes';
    expect(readSnapshot(save).ok).toBe(false);
  });
});

describe('schema 18 reputation', () => {
  it('migrates v17 with the starting rating, no reviews and nobody greeted', () => {
    const state = accepted(freeze(structuredClone(v17Save))).state;
    expect(state).toStrictEqual({ ...v17Save.state, dishwasher: null, stations: { ...v17Save.state.stations, stove2: null }, guests: v17Save.state.guests.map(guest => ({ ...guest, greeted: false, warned: false })),
      history: v17Save.state.history.map(day => ({ ...day, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0, reputation: 6500, reviewCount: 0 })), reputation: 6500, reviews: [], growth: gifted(), story: untaught, ...emptySkills });
    expect(state.guests.length).toBeGreaterThan(0);
    expect(accepted(createSnapshot(state, 2)).state).toStrictEqual(state);
  });

  /** A morning with one guest gone and judged, and one still waiting for food. */
  function judged(): any {
    const state = awaitEggs(createGameState(1));
    state.reputation = 7012;
    state.reviews = [{ guestId: 'g1-2', type: 'grandma', scores: { speed: 0 }, score: 0 }];
    state.guests[0]!.greeted = true;
    return JSON.parse(JSON.stringify(createSnapshot(takeWares(state), 1, savedAt)));
  }

  it('round trips the rating, the reviews and the greeting', () => {
    const data = judged();
    expect(accepted(data).state).toStrictEqual(data.state);
  });

  it.each<[string, (state: any) => void]>([
    ['no rating', state => { delete state.reputation; }],
    ['a rating past the top', state => { state.reputation = 10_001; }],
    ['a fractional rating', state => { state.reputation = 6500.5; }],
    ['a greeting that is not a flag', state => { state.guests[0].greeted = 1; }],
    ['an unknown factor', state => { state.reviews[0].scores.smell = 1; }],
    ['no speed', state => { state.reviews[0].scores = {}; }],
    ['a factor past 100', state => { state.reviews[0].scores.speed = 101; }],
    ['a score past 100', state => { state.reviews[0].score = 101; }],
    ['an unknown type', state => { state.reviews[0].type = 'critic'; }],
    ['a review of another day', state => { state.reviews[0].guestId = 'g2-2'; }],
    ['two reviews by one guest', state => { state.reviews.push(structuredClone(state.reviews[0])); }],
    ['a review by a guest still at the table', state => { state.reviews[0].guestId = 'g1-1'; }],
  ])('rejects %s', (_, damage) => {
    const data = judged();
    damage(data.state);
    expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('schema 19 growth', () => {
  it('migrates v18 from zero, with the gift of a Day 1 that is over', () => {
    const state = accepted(freeze(structuredClone(v18Save))).state;
    expect(v18Save.state.day).toBe(2);
    expect(state).toStrictEqual({ ...v18Save.state, history: v18Save.state.history.map(day => ({ ...day, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0 })), guests: v18Save.state.guests.map(guest => ({ ...guest, warned: false })), dishwasher: null, stations: { ...v18Save.state.stations, stove2: null }, growth: gifted(), story: untaught, ...emptySkills });
    expect(accepted(createSnapshot(state, 2)).state).toStrictEqual(state);
  });

  it.each([['service', 0], ['closing', 0], ['evening', 1], ['night', 1]] as const)('gives a v18 save in the %s of Day 1 %i SP', (phase, sp) => {
    const data: any = stored();
    data.schemaVersion = 18;
    delete data.state.soldItems; delete data.state.loan;
    delete data.state.dishwasher;
    delete data.state.stations.stove2;
    delete data.state.growth;
    delete data.state.prices;
    delete data.state.story;
    delete data.state.skills;
    delete data.state.book;
    Object.assign(data.state, { phase, phaseStartTick: data.state.tick, arrivals: [], guests: [] });
    expect(accepted(data).state.growth['hero-2']).toEqual({ level: 1, xp: 0, sp, today: 0 });
  });

  it('round trips levels, XP and SP', () => {
    const data = stored();
    data.state.growth = { 'hero-1': { level: 3, xp: 59, sp: 2, today: 40 }, 'hero-2': { level: 2, xp: 0, sp: 2, today: 0 } };
    expect(accepted(data).state).toStrictEqual(data.state);
  });

  it('rejects a v18 save that already has growth', () => {
    expect(readSnapshot({ ...v18Save, state: { ...v18Save.state, dishwasher: null, stations: { ...v18Save.state.stations, stove2: null }, growth: startGrowth() } })).toEqual({ ok: false, reason: 'corrupt' });
  });

  it.each<[string, (state: any) => void]>([
    ['no growth', state => { delete state.growth; }],
    ['a hero without growth', state => { delete state.growth['hero-2']; }],
    ['level 0', state => { state.growth['hero-1'].level = 0; }],
    ['XP that should have been a level', state => { state.growth['hero-1'].xp = 30; }],
    ['negative XP', state => { state.growth['hero-1'].xp = -1; }],
    ['more SP than the father has earned', state => { state.growth['hero-1'].sp = 1; }],
    ['more SP than the daughter has earned and been given', state => { state.growth['hero-2'].sp = 2; }],
    ['negative SP', state => { state.growth['hero-2'].sp = -1; }],
    ['a fraction of XP today', state => { state.growth['hero-2'].today = 0.5; }],
    ['an unknown field', state => { state.growth['hero-2'].total = 0; }],
  ])('rejects %s', (_, damage) => expectRejected(data => damage(data.state)));
});

describe('schema 20 story', () => {
  it('migrates v19 with hints off and nothing learned', () => {
    const state = accepted(freeze(structuredClone(v19Save))).state;
    expect(state.orders.length).toBeGreaterThan(0);
    expect(state).toStrictEqual({ ...v19Save.state, guests: v19Save.state.guests.map(guest => ({ ...guest, warned: false })), dishwasher: null, stations: { ...v19Save.state.stations, stove2: null }, story: untaught, ...emptySkills });
    expect(accepted(createSnapshot(state, 2)).state).toStrictEqual(state);
  });

  it('round trips the lessons and the switch, sharing nothing with the input', () => {
    const data = stored();
    data.state.story = { learned: ['order', 'open'], hints: false };
    const { state } = accepted(data);
    expect(state).toStrictEqual(data.state);
    expect(state.story.learned).not.toBe(data.state.story.learned);
  });

  it('rejects a v19 save that already has a story', () => {
    expect(readSnapshot({ ...v19Save, state: { ...v19Save.state, story: untaught } })).toEqual({ ok: false, reason: 'corrupt' });
  });

  it.each<[string, (state: any) => void]>([
    ['no story', state => { delete state.story; }],
    ['no switch', state => { delete state.story.hints; }],
    ['a switch that is not a flag', state => { state.story.hints = 1; }],
    ['lessons that are not a list', state => { state.story.learned = 'open'; }],
    ['an unknown lesson', state => { state.story.learned = ['fly']; }],
    ['a lesson twice', state => { state.story.learned = ['open', 'open']; }],
    ['a hole among the lessons', state => { state.story.learned = [null]; }],
    ['an unknown field', state => { state.story.scenes = []; }],
  ])('rejects %s', (_, damage) => expectRejected(data => damage(data.state)));
});

describe('schema 21 split of work', () => {
  const [eggsOnPlate, eggsOffStove] = v20Save.state.characters.map(({ carrying }) => carrying);
  /** The v20 save with these heroes changed. */
  const old = (change: (state: any, father: any, daughter: any) => void): any => {
    const data: any = structuredClone(v20Save);
    change(data.state, data.state.characters[0], data.state.characters[1]);
    return data;
  };
  const platesOwned = (state: GameState) => state.wares.plate.clean + state.wares.plate.dirty + waresInUse(state).plate;

  it('brings both heroes home, passes on the served dish and wastes the unplated one, losing no order, ware or money', () => {
    const { state } = accepted(freeze(structuredClone(v20Save)));
    expect(state.characters).toEqual([
      { id: 'hero-1', cell: { x: 2, y: 3 }, walk: null, task: null, carrying: null },
      { id: 'hero-2', cell: { x: 9, y: 3 }, walk: null, task: null, carrying: null },
    ]);
    expect(state.pass).toEqual([eggsOnPlate]);
    expect(state.ledger.entries).toEqual([{ id: '1-1', day: 1, kind: 'waste', amountMinor: eggsOffStove!.costMinor, entityId: 'fried-eggs' }]);
    expect(state).toMatchObject({ cashMinor: v20Save.state.cashMinor, orders: v20Save.state.orders, guests: v20Save.state.guests,
      tableWares: v20Save.state.tableWares, wares: v20Save.state.wares, batches: v20Save.state.batches, story: v20Save.state.story });
    expect(platesOwned(state)).toBe(WARE_SUPPLY.plate);
    expect(accepted(createSnapshot(state, 2)).state).toStrictEqual(state);

    // The order is still there to be finished, by the two of them.
    const pause = createPauseController();
    const go = (targetId: string) => {
      expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId }).accepted).toBe(true);
      while (state.characters[1]!.walk) step(state, pause);
    };
    go('pass');
    go('table-1');
    for (let i = 0; i < 700 && state.guests[0]!.phase !== 'paying'; i++) step(state, pause);
    go('cash-desk');
    expect(state.cashMinor).toBe(97_000);
  });

  it('keeps the cook\'s plate in his hands when the pass is full', () => {
    const { state } = accepted(old(state => {
      state.pass = [1, 2, 3].map(() => structuredClone(eggsOnPlate));
      state.wares.plate.clean -= 3;
    }));
    expect(state.pass).toHaveLength(3);
    expect(state.characters[0]).toMatchObject({ cell: { x: 2, y: 3 }, carrying: eggsOnPlate });
    expect(platesOwned(state)).toBe(WARE_SUPPLY.plate);
  });

  it('ends a walk into the other zone where the hero stands, and keeps what is their own', () => {
    const wash = { operationId: 'wash', targetId: 'sink', stage: 'walking', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: null };
    const { state } = accepted(old((state, father, daughter) => {
      Object.assign(father, { cell: { x: 2, y: 3 }, carrying: null, task: wash, walk: { targetId: 'sink', path: [{ x: 1, y: 3 }, { x: 1, y: 2 }], stepTicks: 1 } });
      // On the way to the stove with a plate to serve: the walk goes, the plate stays with her.
      Object.assign(daughter, { cell: { x: 6, y: 1 }, carrying: structuredClone(eggsOnPlate), task: null, walk: { targetId: 'stove', path: [{ x: 5, y: 1 }, { x: 4, y: 1 }, { x: 3, y: 1 }], stepTicks: 2 } });
    }));
    expect(state.characters[0]).toMatchObject({ cell: { x: 2, y: 3 }, task: wash, walk: { targetId: 'sink', stepTicks: 1 } });
    expect(state.characters[1]).toEqual({ id: 'hero-2', cell: { x: 6, y: 1 }, walk: null, task: null, carrying: eggsOnPlate });
    expect(state.ledger.entries).toEqual([]);
  });

  it('drops a task on the way to the other zone together with its walk', () => {
    const { state } = accepted(old((state, father) => {
      const path = [{ x: 5, y: 4 }, { x: 5, y: 5 }, { x: 6, y: 5 }, { x: 7, y: 5 }, { x: 7, y: 4 }, { x: 8, y: 4 }];
      Object.assign(father, { cell: { x: 4, y: 4 }, carrying: null, walk: { targetId: 'table-2', path, stepTicks: 0 } });
      father.task = { operationId: 'clear', targetId: 'table-2', stage: 'walking', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: null };
      state.wares.plate.clean += 1;
    }));
    expect(state.characters[0]).toEqual({ id: 'hero-1', cell: { x: 4, y: 4 }, walk: null, task: null, carrying: null });
    expect(state.tableWares['table-2']).toBe('plate');
  });

  it.each<[string, (state: any, father: any, daughter: any) => void]>([
    ['a hero in the other zone', (_, father) => { father.cell = { x: 7, y: 4 }; }],
    ['a walk to the other zone', (_, father) => { father.walk = { targetId: 'entrance', path: [{ x: 3, y: 3 }], stepTicks: 0 }; }],
    ['a step into the other zone', (_, father) => { Object.assign(father, { cell: { x: 5, y: 4 }, walk: { targetId: null, path: [{ x: 6, y: 4 }], stepTicks: 1 } }); }],
    ['a task of the other hero', (_, father) => { Object.assign(father, { cell: { x: 8, y: 4 }, task: structuredClone(v20Save.state.characters[0]!.task) }); }],
    ['unplated food in the hall', (state, _, daughter) => { daughter.carrying = structuredClone(eggsOffStove); }],
  ])('rejects a current save with %s', (_, damage) => {
    const current: any = JSON.parse(JSON.stringify(createSnapshot(accepted(structuredClone(v20Save)).state, 2)));
    expect(readSnapshot(current).ok).toBe(true);
    damage(current.state, current.state.characters[0], current.state.characters[1]);
    expect(readSnapshot(freeze(current))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('schema 22 skills and book', () => {
  it('migrates schema 21 without granting a skill or fact', async () => {
    const { default: old } = await import('../fixtures/save-v21.json');
    const state = accepted(old).state;
    expect(state.skills).toEqual([]);
    expect(state.book).toEqual({ visits: {}, facts: {}, orders: [], totals: {} });
    expect(accepted(createSnapshot(state, 2)).state).toEqual(state);
  });
  it('round trips an extended stroke and greeting', () => {
    const state = createGameState(1);
    state.skills = ['F01', 'D03'];
    const hero = state.characters[0]!;
    hero.cell = { x: 2, y: 1 };
    hero.task = { operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'manual', progress: 0, boosted: 0, boostTicks: 7, dishId: null };
    state.phase = 'service';
    state.guests = [{ id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: true, warned: false, patience: 2970, phase: 'queue', sinceTick: 0, quality: null, ware: null, tableId: null, cell: { x: 10, y: 2 }, path: [], stepTicks: 0 }];
    expect(accepted(createSnapshot(state, 1)).state).toEqual(state);
  });
  it.each([
    (s: any) => { s.skills = ['F03']; },
    (s: any) => { s.skills = ['D01', 'D01']; },
    (s: any) => { s.book.facts['student:returns'] = { count: 1, day: 1 }; },
    (s: any) => { s.skills = ['D01']; s.book.facts['bad'] = { count: 1, day: 1 }; },
  ])('rejects malformed skill and book state', damage => {
    const data = stored(); damage(data.state); expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('a salad in a save', () => {
  function cutting() {
    const state = createGameState(1);
    state.day = 2;
    state.phase = 'service';
    for (const ingredientId of ['tomato', 'cucumber', 'oil'] as const) state.batches.push({ id: ingredientId, ingredientId, count: 1, unitCostMinor: 100 });
    state.characters[0]!.cell = { ...startLayout.entries.find(entry => entry.id === 'cutting-board')!.anchors[0]! };
    state.characters[0]!.task = { operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'passive', progress: 30, boostTicks: 0, boosted: 0, dishId: 'salad' };
    return state;
  }
  const cut = { dishId: 'salad', stepsDone: 1, boosted: 0, worked: 240, doneness: null, platedTick: null, costMinor: 2600 };

  it('keeps the dish being cut and the food already cut', () => {
    const state = cutting();
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state } });
    Object.assign(state.characters[0]!, { task: null, carrying: cut });
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state } });
  });

  it.each<[string, (state: GameState) => void]>([
    ['a dish that is not cut', state => { state.characters[0]!.task!.dishId = 'toast'; }],
    ['an unknown dish', state => { state.characters[0]!.task!.dishId = 'borshch'; }],
    ['no stock for it', state => { state.batches.find(batch => batch.ingredientId === 'oil')!.count = 0; }],
    ['food already in hands', state => { state.characters[0]!.carrying = cut; }],
    ['a salad off the stove', state => { Object.assign(state.characters[0]!, { task: null, carrying: { ...cut, doneness: 100 } }); }],
  ])('refuses %s', (_, damage) => {
    const state = cutting();
    damage(state);
    expect(readSnapshot(createSnapshot(state, 1))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

describe('a sandwich at the counter in a save', () => {
  function assembling(dishId: string) {
    const state = createGameState(1);
    state.day = 5;
    state.phase = 'service';
    state.characters[0]!.cell = { ...startLayout.entries.find(entry => entry.id === 'counter')!.anchors[0]! };
    state.characters[0]!.carrying = { dishId, stepsDone: 1, boosted: 0, worked: 240, doneness: null, platedTick: null, costMinor: 3000 };
    state.characters[0]!.task = { operationId: 'assemble', targetId: 'counter', stage: 'working', mode: 'passive', progress: 30, boostTicks: 0, boosted: 0, dishId };
    return state;
  }

  it('keeps the chopped food being assembled', () => {
    const state = assembling('hot-sandwich');
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state } });
  });

  it('refuses assembling chopped food that goes on the stove next', () => {
    expect(readSnapshot(createSnapshot(assembling('pasta'), 1))).toEqual({ ok: false, reason: 'corrupt' });
  });
});

it('migrates v22 prices to recommendations and validates saved prices', () => {
  const data = stored();
  data.schemaVersion = 22;
  delete data.state.soldItems; delete data.state.loan;
    delete data.state.book.orders;
    delete data.state.book.totals;
    delete data.state.dishwasher;
  delete data.state.stations.stove2;
  delete data.state.prices;
  expect(accepted(data).state.prices).toEqual(createGameState(0).prices);
  for (const price of [2300, 4501, 4600]) expectRejected(d => { d.state.prices.tea = price; });
  expectRejected(d => { delete d.state.prices.tea; });
});

describe('schema 25 decorations and knife', () => {
  it('accepts a v24 save without them and refuses one that already has them', () => {
    const data = stored();
    data.schemaVersion = 24;
    delete data.state.soldItems; delete data.state.loan;
    delete data.state.book.orders;
    delete data.state.book.totals;
    delete data.state.dishwasher;
    delete data.state.stations.stove2;
    expect(accepted(data).state.items).toEqual([]);
    for (const id of ['plant', 'lamp', 'record-player', 'pro-knife']) expectRejected(d => { d.schemaVersion = 24; delete d.state.stations.stove2; delete d.state.soldItems; delete d.state.loan; d.state.items = [id]; });
  });

  it('holds a chop to the shorter work of the knife', () => {
    const state = createGameState(1);
    Object.assign(state.characters[0]!, { cell: { x: 2, y: 1 },
      task: { operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'passive', progress: 191, boostTicks: 0, boosted: 0, dishId: null } });
    state.items = ['pro-knife'];
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state: { items: ['pro-knife'] } } });
    state.characters[0]!.task!.progress = 192;
    expect(readSnapshot(createSnapshot(state, 1))).toEqual({ ok: false, reason: 'corrupt' });
    state.items = [];
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  });
});

it('migrates schema 26 and rejects invalid dishwasher batches', () => {
  const old = stored();
  old.schemaVersion = 26;
  delete old.state.soldItems; delete old.state.loan;
    delete old.state.book.orders;
    delete old.state.book.totals;
  delete old.state.dishwasher;
  expect(accepted(old).state.dishwasher).toBeNull();
  for (const batch of [
    { plate: 0, cup: 0, remaining: 1 },
    { plate: 6, cup: 1, remaining: 1 },
    { plate: 1, cup: 0, remaining: 121 },
  ]) expectRejected(data => { data.state.items = ['dishwasher']; data.state.dishwasher = batch; });
  expectRejected(data => { data.state.dishwasher = { plate: 1, cup: 0, remaining: 1 }; });
});

it('migrates a schema 27 book without inventing D02 history', () => {
  const old = stored();
  old.schemaVersion = 27;
  delete old.state.soldItems; delete old.state.loan;
  delete old.state.book.orders;
  delete old.state.book.totals;
  expect(accepted(old).state.book.orders).toEqual([]);
});

it('rejects lifetime totals that cannot hold the orders still kept, and detail older than 30 days', () => {
  const data = () => {
    const state = createGameState(1);
    state.skills = ['D01']; state.day = 31;
    state.book.orders = [{ id: 'g2-1', type: 'student', day: 2, dishId: 'tea', priceMinor: 3000, budgetMinor: 6000, orderedTick: 0, servedTick: 0 }];
    state.book.totals = { student: { dishes: { tea: 2 }, cheap: 1, fast: 1 } };
    return JSON.parse(JSON.stringify(createSnapshot(state, 1)));
  };
  expect(accepted(data()).state.book.totals).toEqual(data().state.book.totals);
  for (const damage of [
    (book: any) => { delete book.totals; },
    (book: any) => { book.totals = {}; },
    (book: any) => { book.totals.student.cheap = 0; },
    (book: any) => { book.totals.student.fast = 3; },
    (book: any) => { book.totals.student.dishes = { toast: 2 }; },
    (book: any) => { book.totals.stranger = book.totals.student; },
    (book: any) => { book.orders[0].day = 1; },
  ]) {
    const damaged = data();
    damage(damaged.state.book);
    expect(readSnapshot(damaged)).toEqual({ ok: false, reason: 'corrupt' });
  }
});

it('keeps a warning on its way and one already given, and migrates schema 30 with neither', () => {
  const state = awaitEggs(createGameState(1));
  state.phase = 'service';
  state.skills = ['D03', 'D04'];
  state.guests[0]!.patience = 4320;
  state.characters[1]!.cell = { ...startLayout.entries.find(({ id }) => id === 'table-1')!.anchors[0]! };
  expect(dispatch(state, createPauseController(), { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'warn', targetId: 'table-1' }).accepted).toBe(true);
  expect(state.characters[1]!.task).toMatchObject({ stage: 'working', mode: 'passive', guestId: 'g1-1' });
  const data = () => JSON.parse(JSON.stringify(createSnapshot(state, 1)));
  expect(accepted(data()).state).toStrictEqual(state);
  for (const damage of [
    (saved: any) => { delete saved.characters[1].task.guestId; },
    (saved: any) => { saved.characters[1].task.guestId = 'g1-2'; },
    (saved: any) => { saved.characters[1].task.mode = 'manual'; },
    (saved: any) => { saved.guests[0].warned = true; },
    (saved: any) => { saved.guests[0].patience = 4321; },
    (saved: any) => { delete saved.guests[0].warned; },
    (saved: any) => { saved.skills = ['D03']; },
  ]) expectRejected(envelope => { envelope.state = data().state; damage(envelope.state); });

  for (let i = 0; i < 20; i += 1) step(state, createPauseController());
  expect(state.guests[0]!.warned).toBe(true);
  expect(accepted(data()).state).toStrictEqual(state);

  const old = data();
  old.schemaVersion = 30;
  delete old.state.soldItems; delete old.state.loan;
  old.state.guests[0].patience = 100;
  delete old.state.guests[0].warned;
  expect(accepted(old).state.guests[0]!.warned).toBe(false);
});

describe('schema 32 queued hall work', () => {
  const lined = () => {
    const state = createGameState(0);
    Object.assign(state, { skills: ['D03', 'D11'], items: ['chalkboard'] });
    state.tableWares['table-1'] = 'plate';
    state.wares.plate.clean -= 1;
    const daughter = state.characters[1]!;
    daughter.cell = { x: 7, y: 2 };
    daughter.task = { operationId: 'clear', targetId: 'table-1', stage: 'working', mode: 'passive', progress: 6, boostTicks: 0, boosted: 0, dishId: null };
    daughter.queued = { operationId: 'board', targetId: 'entrance' };
    return state;
  };
  const read = (change: (state: ReturnType<typeof lined>) => void = () => {}, schemaVersion: number = SCHEMA_VERSION) => {
    const state = lined();
    change(state);
    const save = createSnapshot(state, 1) as any;
    if (schemaVersion < 34) delete save.state.soldItems;
    if (schemaVersion < 35) delete save.state.loan;
    return readSnapshot({ ...save, schemaVersion });
  };

  it('keeps the queued job', () => {
    const result = read();
    expect(result.ok && result.snapshot.state.characters[1]!.queued).toEqual({ operationId: 'board', targetId: 'entrance' });
  });

  it('rejects a queue no game could hold', () => {
    const changes: ((state: ReturnType<typeof lined>) => void)[] = [
      state => { state.skills = ['D03']; },
      state => { state.items = []; },
      state => { state.characters[1]!.task = null; },
      state => { state.characters[1]!.queued = { operationId: 'wash', targetId: 'sink' }; },
      state => { state.characters[1]!.queued = { operationId: 'clear', targetId: 'table-1' }; },
      state => { state.characters[1]!.queued = { operationId: 'board', targetId: 'table-2' }; },
      state => { Object.assign(state.characters[0]!, { queued: { operationId: 'board', targetId: 'entrance' } }); },
    ];
    for (const change of changes) expect(read(change)).toEqual({ ok: false, reason: 'corrupt' });
  });

  it('reads a schema 31 save, which had no queue', () => {
    expect(read(state => { delete state.characters[1]!.queued; }, 31).ok).toBe(true);
    expect(read(undefined, 31)).toEqual({ ok: false, reason: 'corrupt' });
  });
});

it('admits the electronic queue from schema 33', () => {
  const state = createGameState(0);
  state.items = ['e-queue'];
  expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state: { items: ['e-queue'] } } });
  const old = createSnapshot(state, 1) as any;
  delete old.state.soldItems; delete old.state.loan;
  expect(readSnapshot({ ...old, schemaVersion: 32 })).toEqual({ ok: false, reason: 'corrupt' });
});

it('saves what was sold back from schema 34, and gives an older history no resale', () => {
  const state = createGameState(0);
  state.day = 2;
  state.soldItems = ['plant'];
  state.history = [{ day: 1, openingMinor: 90_000, closingMinor: 90_000, revenueMinor: 0, cogsMinor: 0, wasteMinor: 0, upkeepMinor: 0, purchasesMinor: 0, equipmentMinor: 0, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0,
    tally: { arrived: 0, paid: 0, lost: {}, served: {} }, reputation: 6500, reviewCount: 0 }];
  const data = () => JSON.parse(JSON.stringify(createSnapshot(state, 1)));
  expect(accepted(data()).state).toStrictEqual(state);
  for (const damage of [
    (saved: any) => { delete saved.soldItems; },
    (saved: any) => { saved.soldItems = ['unknown']; },
    (saved: any) => { saved.soldItems = ['plant', 'plant']; },
    (saved: any) => { delete saved.history[0].resaleMinor; },
    (saved: any) => { saved.history[0].resaleMinor = 4_000; },
  ]) expectRejected(envelope => { envelope.state = data().state; damage(envelope.state); });

  const old = data();
  old.schemaVersion = 33;
  delete old.state.soldItems; delete old.state.loan;
  for (const key of ['resaleMinor', 'loanMinor', 'repaymentMinor']) delete old.state.history[0][key];
  expect(accepted(old).state).toMatchObject({ soldItems: [], history: [{ resaleMinor: 0 }] });
});

it('saves the loan from schema 35 and rejects one no game could hold', () => {
  const state = createGameState(0);
  Object.assign(state, { day: 12, phase: 'night', loan: { borrowedDay: 2, owedMinor: 15_000, repaidDay: null } });
  const data = () => JSON.parse(JSON.stringify(createSnapshot(state, 1)));
  expect(accepted(data()).state).toStrictEqual(state);
  for (const loan of [
    { borrowedDay: 13, owedMinor: 15_000, repaidDay: null },
    { borrowedDay: 2, owedMinor: 40_001, repaidDay: null },
    { borrowedDay: 2, owedMinor: 15_000, repaidDay: 9 },
    { borrowedDay: 2, owedMinor: 0, repaidDay: null },
    { borrowedDay: 2, owedMinor: 0, repaidDay: 4 },
    { borrowedDay: 2, owedMinor: 0, repaidDay: 13 },
    { borrowedDay: 2, owedMinor: 15_000 },
  ]) expectRejected(envelope => { envelope.state = { ...data().state, loan }; });
  // Money borrowed tonight with no debt to show for it.
  expectRejected(envelope => {
    envelope.state = data().state;
    envelope.state.ledger.entries = [{ id: '12-1', day: 12, kind: 'loan', amountMinor: 40_000, entityId: 'loan-12' }];
    envelope.state.cashMinor += 40_000;
  });

  const old = data();
  old.schemaVersion = 34;
  delete old.state.loan;
  expect(accepted(old).state.loan).toBeNull();
});

it('saves the emergency supplies from schema 36 and rejects ones no game could hold', () => {
  const state = createGameState(0);
  addSupplies(state.batches, 1);
  const data = () => JSON.parse(JSON.stringify(createSnapshot(state, 1)));
  expect(accepted(data()).state).toStrictEqual(state);
  for (const damage of [
    (saved: any) => { saved.batches[0].emergency = false; },
    (saved: any) => { saved.batches[0].unitCostMinor = 500; },
    (saved: any) => { saved.batches[0].count = 7; },
    (saved: any) => { saved.batches[0].ingredientId = 'eggs'; },
    (saved: any) => { saved.batches[1].ingredientId = 'tea'; },
    (saved: any) => { saved.menu = ['tea', 'fried-eggs']; },
    (saved: any) => { saved.phase = 'evening'; },
  ]) expectRejected(envelope => { envelope.state = data().state; damage(envelope.state); });
  expect(readSnapshot({ ...data(), schemaVersion: 35 })).toEqual({ ok: false, reason: 'corrupt' });
});
