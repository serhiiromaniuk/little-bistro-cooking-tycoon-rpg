// Versioned save envelope (TR §4.2). Stored or imported data is unknown until readSnapshot accepts it.
import { EATING_TICKS, guestTypes } from '../content/guests.ts';
import { planDay, type Arrival, type Guest } from '../core/guests.ts';
import { findDish } from '../content/dishes.ts';
import { startLayout, type Cell } from '../content/layout.ts';
import { findOperation } from '../content/operations.ts';
import { paths, TICKS_PER_CELL } from '../core/movement.ts';
import { heroStartCells, PASS_PLACES, START_CASH_MINOR, type CharacterState, type Food, type GameState, type HeroId, type Phase, type Stations, type TaskState, type View, type Walk } from '../core/state.ts';

/** 2 added hero cells and walks, 3 the view choice, 4 tasks, 5 the stove, 6 guests, 7 orders, 8 food and cash. Older versions are migrated on read. */
export const SCHEMA_VERSION = 8;
export const CONTENT_VERSION = 1;

export interface SaveEnvelope {
  schemaVersion: typeof SCHEMA_VERSION;
  contentVersion: typeof CONTENT_VERSION;
  /** Number of this write, starting at 1; 0 is left for an empty slot. */
  saveRevision: number;
  /** ISO 8601 wall-clock date for the UI only; never used as game time. */
  savedAt: string;
  state: GameState;
}

export type SnapshotResult =
  | { ok: true; snapshot: SaveEnvelope }
  | { ok: false; reason: 'corrupt' | 'unsupported-version' };

/** Copies the state, so later ticks cannot change a snapshot that is waiting to be written. */
export function createSnapshot(state: GameState, saveRevision: number, savedAt = new Date().toISOString()): SaveEnvelope {
  return { schemaVersion: SCHEMA_VERSION, contentVersion: CONTENT_VERSION, saveRevision, savedAt, state: structuredClone(state) };
}

/** Longest each phase lasts in ticks (TR §3.2); 18,000 is a 15 hour shift. Evening and night never tick. */
const maxPhaseTicks: Record<Phase, number> = { morning: 600, service: 18_000, closing: 600, evening: 0, night: 0 };
const heroIds: readonly HeroId[] = ['hero-1', 'hero-2'];

/** A route visits no cell twice, apart from the begun step it may have to come back over. */
const maxPathLength = startLayout.size.w * startLayout.size.h + 1;

/** An object with exactly these fields. An unknown field means the schema version is wrong or the data is damaged. */
function isRecord<K extends string>(value: unknown, keys: readonly K[]): value is Record<K, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isInteger(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isPhase(value: unknown): value is Phase {
  return typeof value === 'string' && Object.hasOwn(maxPhaseTicks, value);
}

function isHeroId(value: unknown): value is HeroId {
  return heroIds.some((id) => id === value);
}

function isView(value: unknown): value is View {
  return value === 'focus' || value === 'overview';
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString() === value;
}

function readCell(value: unknown): Cell | null {
  if (!isRecord(value, ['x', 'y'])) return null;
  const { x, y } = value;
  return isInteger(x, 0) && isInteger(y, 0) && paths.isFree({ x, y }) ? { x, y } : null;
}

/** A walk from `from`: single steps over free cells that end where the reserved target is used. */
function readWalk(value: unknown, from: Cell): Walk | null {
  if (!isRecord(value, ['targetId', 'path', 'stepTicks'])) return null;
  const { targetId, stepTicks } = value;
  if (!isInteger(stepTicks, 0, TICKS_PER_CELL - 1)) return null;
  if (!Array.isArray(value.path) || value.path.length < 1 || value.path.length > maxPathLength) return null;
  const path: Cell[] = [];
  for (const item of value.path) {
    const cell = readCell(item);
    const previous = path.at(-1) ?? from;
    if (!cell || Math.abs(cell.x - previous.x) + Math.abs(cell.y - previous.y) !== 1) return null;
    path.push(cell);
  }
  // A cancelled walk only finishes the step it had begun.
  if (targetId === null) return path.length === 1 && stepTicks > 0 ? { targetId, path, stepTicks } : null;
  const entry = startLayout.entries.find(({ id }) => id === targetId);
  const end = path.at(-1)!;
  if (!entry?.anchors.some(({ x, y }) => x === end.x && y === end.y)) return null;
  return { targetId: entry.id, path, stepTicks };
}

const isAnchor = (entryId: string, { x, y }: Cell) =>
  startLayout.entries.find(({ id }) => id === entryId)?.anchors.some((anchor) => anchor.x === x && anchor.y === y) ?? false;

/** A task that fits the hero: on the way there with a walk to its station, or standing at it. */
function readTask(value: unknown, cell: Cell, walk: Walk | null): TaskState | null {
  if (!isRecord(value, ['operationId', 'stage', 'mode', 'progress', 'boostTicks'])) return null;
  const { operationId, stage, mode, progress, boostTicks } = value;
  const operation = typeof operationId === 'string' ? findOperation(operationId) : undefined;
  if (!operation || (mode !== 'manual' && mode !== 'passive')) return null;
  if (!isInteger(progress, 0, operation.work - 1) || !isInteger(boostTicks, 0, operation.boostTicks)) return null;
  if (mode === 'passive' && boostTicks > 0) return null;
  if (stage === 'walking') {
    if (walk?.targetId !== operation.stationId || mode !== 'passive' || progress > 0) return null;
  } else if (stage !== 'working' || walk || !isAnchor(operation.stationId, cell)) {
    return null;
  }
  return { operationId: operation.id, stage, mode, progress, boostTicks };
}

function readFood(value: unknown): Food | null {
  if (!isRecord(value, ['dishId', 'doneness'])) return null;
  const dish = typeof value.dishId === 'string' ? findDish(value.dishId) : undefined;
  return dish && isInteger(value.doneness, 40, 100) ? { dishId: dish.id, doneness: value.doneness } : null;
}

/** Version 1 stored only the ID, so its heroes start from their starting cells. */
function readHero(value: unknown, schemaVersion: number): CharacterState | null {
  if (schemaVersion === 1) {
    return isRecord(value, ['id']) && isHeroId(value.id) ? { id: value.id, cell: { ...heroStartCells[value.id] }, walk: null, task: null, carrying: null } : null;
  }
  // Versions 2 and 3 had no tasks.
  const keys = ['id', 'cell', 'walk'] as const;
  const added = [...(schemaVersion < 4 ? [] : ['task'] as const), ...(schemaVersion < 8 ? [] : ['carrying'] as const)];
  if (!isRecord(value, [...keys, ...added]) || !isHeroId(value.id)) return null;
  const cell = readCell(value.cell);
  if (!cell) return null;
  const walk = value.walk === null ? null : readWalk(value.walk, cell);
  if (value.walk !== null && !walk) return null;
  const carrying = schemaVersion < 8 || value.carrying === null ? null : readFood(value.carrying);
  if (schemaVersion >= 8 && value.carrying !== null && !carrying) return null;
  if (schemaVersion < 4 || value.task === null) return { id: value.id, cell, walk, task: null, carrying };
  const task = readTask(value.task, cell, walk);
  return task && { id: value.id, cell, walk, task, carrying };
}

function readHeroes(value: unknown, schemaVersion: number): CharacterState[] | null {
  if (!Array.isArray(value) || value.length !== heroIds.length) return null;
  // Array.from visits the holes of a sparse array, which then fail like any other bad entry.
  const heroes = Array.from(value, (item) => readHero(item, schemaVersion)).filter((hero) => hero !== null);
  // Two heroes that include both IDs cannot hold a duplicate.
  if (!heroIds.every((id) => heroes.some((hero) => hero.id === id))) return null;
  // A target has one owner, whether by walk or by task (Q06).
  const targets = heroes.flatMap(({ walk, task }) =>
    [...new Set([walk?.targetId ?? [], task ? findOperation(task.operationId)!.stationId : []].flat())]);
  const exclusive = targets.filter(target => !Object.hasOwn(startLayout.guestCells.seats, target));
  return new Set(exclusive).size === exclusive.length ? heroes : null;
}

/** The pan went on at a tick already played, and what is in it is a known dish. */
function readStations(value: unknown, tick: number): Stations | null {
  if (!isRecord(value, ['stove'])) return null;
  if (value.stove === null) return { stove: null };
  if (!isRecord(value.stove, ['dishId', 'startTick'])) return null;
  const { dishId, startTick } = value.stove;
  const dish = typeof dishId === 'string' ? findDish(dishId) : undefined;
  return dish && isInteger(startTick, 0, tick) ? { stove: { dishId: dish.id, startTick } } : null;
}

function readArrival(value: unknown, day: number): Arrival | null {
  if (!isRecord(value, ['id', 'tick', 'type', 'budgetMinor', 'returnsDishes', 'patience'])) return null;
  const { id, tick, type, budgetMinor, returnsDishes, patience } = value;
  const tuning = guestTypes.find(item => item.id === type);
  if (typeof id !== 'string' || !new RegExp(`^g${day}-[1-8]$`).test(id) || !tuning ||
      !isInteger(tick, 0) || !isInteger(budgetMinor, tuning.budgetMin, tuning.budgetMax) ||
      typeof returnsDishes !== 'boolean' || !isInteger(patience, 0, tuning.patienceSeconds * 30)) return null;
  return { id, tick, type: tuning.id, budgetMinor, returnsDishes, patience };
}
function readArrivals(value: unknown, day: number, tick: number): Arrival[] | null {
  if (!Array.isArray(value) || value.length > 8) return null;
  const arrivals = value.map(item => readArrival(item, day));
  if (arrivals.some((item, i) => !item || item.tick <= tick || (i > 0 && item.tick <= arrivals[i - 1]!.tick))) return null;
  return arrivals as Arrival[];
}
type GuestPhase = Guest['phase'];
/** Which guest phases hold a table, and since which schema each phase exists. */
const guestPhases: Record<GuestPhase, { seated: boolean; since: number }> = {
  queue: { seated: false, since: 6 }, 'to-table': { seated: true, since: 6 }, ordering: { seated: true, since: 6 },
  'waiting-food': { seated: true, since: 7 }, eating: { seated: true, since: 8 }, 'to-desk': { seated: false, since: 8 },
  paying: { seated: false, since: 8 }, leaving: { seated: false, since: 6 },
};
/** A guest in one of these has exactly one order; no other guest has any. */
const hasOrder = (phase: GuestPhase) => phase === 'waiting-food' || phase === 'eating' || phase === 'to-desk' || phase === 'paying';

function readGuests(value: unknown, day: number, tick: number, schemaVersion: number): Guest[] | null {
  if (!Array.isArray(value) || value.length > 8) return null;
  const keys = ['id', 'tick', 'type', 'budgetMinor', 'returnsDishes', 'patience', 'phase', 'tableId', 'cell', 'path', 'stepTicks'] as const;
  const guests: Guest[] = [];
  for (const item of value) {
    if (!isRecord(item, schemaVersion < 8 ? keys : [...keys, 'sinceTick'])) return null;
    const arrival = readArrival({ id: item.id, tick: item.tick, type: item.type, budgetMinor: item.budgetMinor, returnsDishes: item.returnsDishes, patience: item.patience }, day);
    const cell = readCell(item.cell);
    if (!arrival || arrival.tick > tick || !cell || !isInteger(item.stepTicks, 0, TICKS_PER_CELL - 1) || !Array.isArray(item.path) || item.path.length > maxPathLength) return null;
    if (typeof item.phase !== 'string' || !Object.hasOwn(guestPhases, item.phase)) return null;
    const phase = item.phase as GuestPhase;
    const { seated, since } = guestPhases[phase];
    const tableId = item.tableId;
    if (schemaVersion < since || (seated ? typeof tableId !== 'string' || !Object.hasOwn(startLayout.guestCells.seats, tableId) : tableId !== null)) return null;
    // Only eating and waiting at the desk are timed, and a meal that is over has already ended.
    const sinceTick = schemaVersion < 8 ? 0 : item.sinceTick;
    if (!isInteger(sinceTick, phase === 'eating' ? Math.max(0, tick - EATING_TICKS + 1) : 0, phase === 'eating' || phase === 'paying' ? tick : 0)) return null;
    const path: Cell[] = [];
    for (const part of item.path) {
      const next = readCell(part), prev = path.at(-1) ?? cell;
      if (!next || Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y) !== 1) return null;
      path.push(next);
    }
    const still = phase === 'ordering' || phase === 'waiting-food' || phase === 'eating' || phase === 'paying';
    if ((!path.length && item.stepTicks !== 0) || (still && path.length)) return null;
    const { seats, desk, door } = startLayout.guestCells;
    const target = seated ? seats[tableId as string] : phase === 'to-desk' || phase === 'paying' ? desk : phase === 'leaving' ? door : null;
    const end = path.at(-1) ?? cell;
    if (target && (target.x !== end.x || target.y !== end.y)) return null;
    guests.push({ ...arrival, phase, sinceTick, tableId: tableId as string | null, cell, path, stepTicks: item.stepTicks });
  }
  return guests.filter(g => g.phase === 'queue').length <= startLayout.guestCells.queue.length ? guests : null;
}

/** Returns a new current GameState built from valid data of a known schema version, or null. */
function readState(value: unknown, schemaVersion: number): GameState | null {
  const keys = ['seed', 'rngState', 'tick', 'day', 'phase', 'phaseStartTick', 'activeCharacterId', 'characters'] as const;
  // Versions 1 and 2 had no view choice, so they open focused; before 5 there was nothing on the stove.
  const added = [...(schemaVersion < 3 ? [] : ['view'] as const), ...(schemaVersion < 5 ? [] : ['stations'] as const), ...(schemaVersion < 6 ? [] : ['arrivals', 'guests'] as const), ...(schemaVersion < 7 ? [] : ['orders'] as const), ...(schemaVersion < 8 ? [] : ['pass', 'cashMinor'] as const)];
  if (!isRecord(value, [...keys, ...added])) return null;
  const { seed, rngState, tick, day, phase, phaseStartTick, activeCharacterId, characters } = value;
  const view = schemaVersion < 3 ? 'focus' : value.view;
  if (!isView(view)) return null;
  if (!isInteger(seed, 0, 0xffff_ffff) || !isInteger(rngState, 0, 0xffff_ffff)) return null;
  if (!isInteger(tick, 0) || !isInteger(day, 1)) return null;
  if (!isPhase(phase) || !isInteger(phaseStartTick, 0, tick) || tick - phaseStartTick > maxPhaseTicks[phase]) return null;
  const heroes = readHeroes(characters, schemaVersion);
  if (!heroes || !isHeroId(activeCharacterId)) return null;
  // Only the hero in front of the player works by hand.
  if (heroes.some(({ id, task }) => task?.mode === 'manual' && (id !== activeCharacterId || view !== 'focus'))) return null;
  const stations = schemaVersion < 5 ? { stove: null } : readStations(value.stations, tick);
  if (!stations) return null;
  const pass: (Food | null)[] | null = schemaVersion < 8 ? [] : Array.isArray(value.pass) && value.pass.length <= PASS_PLACES ? Array.from(value.pass, readFood) : null;
  const cashMinor = schemaVersion < 8 ? START_CASH_MINOR : value.cashMinor;
  if (!pass || pass.includes(null) || !isInteger(cashMinor, 0)) return null;
  const state: GameState = {
    seed,
    rngState,
    tick,
    day,
    phase,
    phaseStartTick,
    activeCharacterId,
    view,
    characters: heroes,
    stations,
    arrivals: [],
    guests: [],
    orders: [],
    pass: pass as Food[],
    cashMinor,
  };
  if (schemaVersion < 6) {
    if (phase === 'service') {
      planDay(state);
      state.arrivals = state.arrivals.filter(arrival => arrival.tick > tick);
    }
  } else {
    const arrivals = readArrivals(value.arrivals, day, tick);
    const guests = readGuests(value.guests, day, tick, schemaVersion);
    if (!arrivals || !guests) return null;
    const ids = [...arrivals, ...guests].map(item => item.id);
    const tables = guests.flatMap(guest => guest.tableId ? [guest.tableId] : []);
    if (new Set(ids).size !== ids.length || new Set(tables).size !== tables.length) return null;
    state.arrivals = arrivals;
    state.guests = guests;
  }
  if (schemaVersion >= 7) {
    if (!Array.isArray(value.orders) || value.orders.length > 8) return null;
    for (const item of value.orders) {
      if (!isRecord(item, ['id', 'guestId', 'dishId', 'priceMinor']) || typeof item.id !== 'string' ||
          typeof item.guestId !== 'string' || item.id !== item.guestId || item.dishId !== 'fried-eggs' ||
          !isInteger(item.priceMinor, 0) || !state.guests.some(g => g.id === item.guestId && hasOrder(g.phase)) ||
          state.orders.some(o => o.id === item.id || o.guestId === item.guestId)) return null;
      state.orders.push({ id: item.id, guestId: item.guestId, dishId: item.dishId, priceMinor: item.priceMinor });
    }
    if (state.guests.some(g => hasOrder(g.phase) && !state.orders.some(o => o.guestId === g.id))) return null;
  }
  return state;
}

/**
 * Validates data read from storage or an import and migrates it to the current schema. The
 * input is never changed, and an accepted snapshot shares no objects with it. Versions are checked first, because another version may
 * have other fields.
 */
export function readSnapshot(data: unknown): SnapshotResult {
  const corrupt: SnapshotResult = { ok: false, reason: 'corrupt' };
  const unsupported: SnapshotResult = { ok: false, reason: 'unsupported-version' };
  if (typeof data !== 'object' || data === null) return corrupt;
  const { schemaVersion, contentVersion } = data as Partial<Record<'schemaVersion' | 'contentVersion', unknown>>;
  if (!isInteger(schemaVersion, 1)) return corrupt;
  if (schemaVersion > SCHEMA_VERSION) return unsupported;
  if (!isInteger(contentVersion, 1)) return corrupt;
  if (contentVersion !== CONTENT_VERSION) return unsupported;
  if (!isRecord(data, ['schemaVersion', 'contentVersion', 'saveRevision', 'savedAt', 'state'])) return corrupt;
  const { saveRevision, savedAt } = data;
  const state = readState(data.state, schemaVersion);
  if (!isInteger(saveRevision, 1) || !isIsoDate(savedAt) || !state) return corrupt;
  return { ok: true, snapshot: { schemaVersion: SCHEMA_VERSION, contentVersion, saveRevision, savedAt, state } };
}
