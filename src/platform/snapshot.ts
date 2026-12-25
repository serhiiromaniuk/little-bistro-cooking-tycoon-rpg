import { findSkill } from '../content/skills.ts';
import { BOOK_DAYS, countOrder, factIds, startBook, trimOrders, type Book, type BookVisit } from '../core/book.ts';
import { items } from '../content/items.ts';
import { heroRoles } from '../content/heroes.ts';
import { writeOff } from '../core/ledger.ts';
// Versioned save envelope (TR §4.2). Stored or imported data is unknown until readSnapshot accepts it.
import { cashDirection, isOnce, LOAN_MINOR, REPAYMENT_FROM_DAY, type DaySums, type Ledger, type LedgerKind, type Loan } from '../core/ledger.ts';
import { emptyTally, HISTORY_DAYS, type DayRecord, type LossReason, type Tally } from '../core/day.ts';
import { ingredients } from '../content/ingredients.ts';
import { EMERGENCY_DISHES, EMERGENCY_INGREDIENTS, EMERGENCY_PORTIONS, hasIngredients, holdsSupplies, startingBatches, type Batch } from '../core/stock.ts';
import { factors, guestTypes } from '../content/guests.ts';
import { START_REPUTATION, type Review } from '../core/reviews.ts';
import { levelCost, startGrowth, type Growth } from '../core/growth.ts';
import { findLesson, findScene } from '../content/story.ts';
import type { Story } from '../core/story.ts';
import { canWarn, PATIENCE_CAP, HATCH_CELL, mealTicks, planDay, type Arrival, type Guest } from '../core/guests.ts';
import { dishes as dishesForPrices, findDish, type Dish, type WareKind } from '../content/dishes.ts';
import { startLayout, STOVE_SLOTS, type Cell } from '../content/layout.ts';
import { findOperation } from '../content/operations.ts';
import { paths, TICKS_PER_CELL } from '../core/movement.ts';
import { ASSEMBLE_ID, MIX_ID, CHOP_ID, isPlated, newFood, nextStep } from '../core/recipes.ts';
import { knownDishes, validPrice } from '../core/items.ts';
import { wareOf, waresInUse } from '../core/wares.ts';
import { HALL_WORK, WARN_ID, workOf } from '../core/tasks.ts';
import { createGameState, heroStartCells, inHomeZone, isInstalled, worksAt, PASS_PLACES, START_CASH_MINOR, WARE_SUPPLY, type CharacterState, type Food, type GameState, type HeroId, type Pan, type Phase, type QueuedTask, type Stations, type TaskState, type View, type Walk } from '../core/state.ts';

/** 2 added hero cells and walks, 3 the view choice, 4 tasks, 5 the stove, 6 guests, 7 orders, 8 food and cash, 9 recipes, 10 ware counts, 11 wares in use, 12 batches, 13 food costs, 14 the day ledger, 15 the tally and history, 16 items and menu, 17 stop list and guest substitutions, 18 the rating, reviews and greetings, 19 the heroes' levels, XP and SP, 20 the lessons learned, the scenes seen and the hint switch, 21 the split of work between the heroes, 22 skills and the guest book, 23 menu prices, 24 the breakfast recipe price, 25 the decorations and the professional knife, 26 the second burner and its pan, 27 the dishwasher batch, 28 D02 order observations, 29 corrected meal timing, 30 lifetime order totals and 30 days of order detail, 31 the warning of a delay: given to a guest, or on its way, 32 the job lined up behind a task, 33 the electronic queue, 34 equipment sold back, 35 the night loan, 36 the emergency supplies. Older versions are migrated on read. */
export const SCHEMA_VERSION = 36;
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
/** Equipment that no save before schema 25 can own. */
const itemsSince25 = ['plant', 'lamp', 'record-player', 'pro-knife'];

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

/** A dish can be assembled from nothing, or the food in hands assembled further or plated. */
function isAssembly(dishId: unknown, carrying: Food | null): dishId is string {
  const dish = typeof dishId === 'string' ? findDish(dishId) : undefined;
  if (!dish) return false;
  if (!carrying) return dish.steps[0] === 'assemble';
  const next = nextStep(carrying);
  return carrying.dishId === dishId && (next === 'assemble' || next === 'plate');
}

/** The board cuts the first step of a new dish into empty hands, or nothing at all, as before recipes needed it. */
const isChopping = (dishId: unknown, carrying: Food | null) =>
  dishId === null || (!carrying && typeof dishId === 'string' && findDish(dishId)?.steps[0] === 'chop');

/** A task that fits the hero: on the way there with a walk to its station, or standing at it. */
function readTask(value: unknown, cell: Cell, walk: Walk | null, carrying: Food | null, schemaVersion: number, owned: readonly string[]): TaskState | null {
  const keys = ['operationId', 'stage', 'mode', 'progress', 'boostTicks'] as const;
  const warns = schemaVersion >= 31 && (value as { operationId?: unknown } | null)?.operationId === WARN_ID;
  if (!isRecord(value, schemaVersion < 9 ? keys : [...keys, 'targetId', 'boosted', 'dishId', ...(warns ? ['guestId'] as const : [])])) return null;
  const { operationId, stage, mode, progress, boostTicks } = value;
  const operation = typeof operationId === 'string' ? findOperation(operationId) : undefined;
  if (!operation || (mode !== 'manual' && mode !== 'passive')) return null;
  // Before recipes there was only work that makes no food, and nobody counted the boost.
  if ((schemaVersion < 9 && operation.id === ASSEMBLE_ID) || (schemaVersion < 10 && operation.id === 'wash')) return null;
  const targetId = schemaVersion < 9 ? operation.stationIds[0]! : value.targetId;
  const boosted = schemaVersion < 9 ? 0 : value.boosted;
  const dishId = schemaVersion < 9 ? null : value.dishId;
  if (typeof targetId !== 'string' || !operation.stationIds.includes(targetId)) return null;
  if (schemaVersion < 11 && operation.id === 'clear') return null;
  if (!isInteger(progress, 0, workOf(operation.id, owned) - 1) || !isInteger(boostTicks, 0, operation.boostTicks + (schemaVersion >= 22 && ['chop', 'assemble', 'mix'].includes(operation.id) ? 1 : 0)) || !isInteger(boosted, 0, progress)) return null;
  if (operation.id === MIX_ID ? !(typeof dishId === 'string' && !carrying && findDish(dishId)?.steps[0] === 'mix') : operation.id === ASSEMBLE_ID ? !isAssembly(dishId, carrying) : operation.id === CHOP_ID ? !isChopping(dishId, carrying) : dishId !== null) return null;
  if (mode === 'passive' && boostTicks > 0) return null;
  // Which guest it is for is checked once the guests are read.
  const guestId = warns ? (value as Record<string, unknown>).guestId : undefined;
  if (operation.id === WARN_ID && (!warns || typeof guestId !== 'string' || mode !== 'passive')) return null;
  if (stage === 'walking') {
    if (walk?.targetId !== targetId || mode !== 'passive' || progress > 0) return null;
  } else if (stage !== 'working' || walk || !isAnchor(targetId, cell)) {
    return null;
  }
  return { operationId: operation.id, targetId, stage, mode, progress, boostTicks, boosted, dishId: dishId as string | null, ...(warns && { guestId: guestId as string }) };
}

/** D11: one hall job behind a task, never the same one again. Who may have it is checked later. */
function readQueued(value: unknown, task: TaskState): QueuedTask | null {
  if (!isRecord(value, ['operationId', 'targetId'])) return null;
  const { operationId, targetId } = value;
  if (typeof operationId !== 'string' || !HALL_WORK.includes(operationId) || typeof targetId !== 'string'
    || !findOperation(operationId)!.stationIds.includes(targetId) || (operationId === task.operationId && targetId === task.targetId)) return null;
  return { operationId, targetId };
}

/** Steps done after the heat include it; the others were counter work. */
const counterSteps = ({ steps }: Dish, stepsDone: number) => steps.slice(0, stepsDone).filter(step => step !== 'heat').length;

function readFood(value: unknown, tick: number, schemaVersion: number): Food | null {
  const keys = ['dishId', 'stepsDone', 'boosted', 'worked', 'doneness', 'platedTick'] as const;
  if (!isRecord(value, schemaVersion < 13 ? keys : [...keys, 'costMinor'])) return null;
  // Older food took nothing from the stock, so it cost nothing.
  const costMinor = schemaVersion < 13 ? 0 : value.costMinor;
  if (!isInteger(costMinor, 0)) return null;
  const { dishId, stepsDone, boosted, worked, doneness, platedTick } = value;
  const dish = typeof dishId === 'string' ? findDish(dishId) : undefined;
  if (!dish || !isInteger(stepsDone, 0, dish.steps.length) || !isInteger(worked, 0) || !isInteger(boosted, 0, worked)) return null;
  if ((worked > 0) !== (counterSteps(dish, stepsDone) > 0)) return null;
  const heat = dish.steps.indexOf('heat');
  const heated = heat >= 0 && stepsDone > heat;
  if (heated ? !isInteger(doneness, 40, 100) : doneness !== null) return null;
  if (stepsDone === dish.steps.length ? !isInteger(platedTick, 0, tick) : platedTick !== null) return null;
  return { dishId: dish.id, stepsDone, boosted, worked, doneness: doneness as number | null, platedTick: platedTick as number | null, costMinor };
}

/**
 * A cooked dish from before recipes: still to be plated in hands, and plated, passively and just
 * now, on the pass.
 */
function upgradeFood(value: unknown, place: 'hands' | 'pass', tick: number): Food | null {
  if (!isRecord(value, ['dishId', 'doneness'])) return null;
  const dish = typeof value.dishId === 'string' ? findDish(value.dishId) : undefined;
  // Every dish of that time went over the stove.
  if (!dish || !dish.steps.includes('heat') || !isInteger(value.doneness, 40, 100)) return null;
  const stepsDone = place === 'pass' ? dish.steps.length : dish.steps.indexOf('heat') + 1;
  return { ...newFood(dish.id, 0), stepsDone, worked: counterSteps(dish, stepsDone) * findOperation(ASSEMBLE_ID)!.work,
    doneness: value.doneness, platedTick: place === 'pass' ? tick : null };
}

/** Version 1 stored only the ID, so its heroes start from their starting cells. */
function readHero(value: unknown, schemaVersion: number, tick: number, owned: readonly string[]): CharacterState | null {
  if (schemaVersion === 1) {
    return isRecord(value, ['id']) && isHeroId(value.id) ? { id: value.id, cell: { ...heroStartCells[value.id] }, walk: null, task: null, carrying: null } : null;
  }
  // Versions 2 and 3 had no tasks.
  const keys = ['id', 'cell', 'walk'] as const;
  const added = [...(schemaVersion < 4 ? [] : ['task'] as const), ...(schemaVersion < 8 ? [] : ['carrying'] as const)];
  const queues = schemaVersion >= 32 && typeof value === 'object' && value !== null && Object.hasOwn(value, 'queued');
  if (!isRecord(value, [...keys, ...added, ...(queues ? ['queued'] as const : [])]) || !isHeroId(value.id)) return null;
  const cell = readCell(value.cell);
  if (!cell) return null;
  const walk = value.walk === null ? null : readWalk(value.walk, cell);
  if (value.walk !== null && !walk) return null;
  let carrying: Food | null = null;
  if (schemaVersion >= 8 && value.carrying !== null) {
    carrying = schemaVersion < 9 ? upgradeFood(value.carrying, 'hands', tick) : readFood(value.carrying, tick, schemaVersion);
    // Nobody can hold what no step has been done to.
    if (!carrying || carrying.stepsDone === 0) return null;
  }
  if (schemaVersion < 4 || value.task === null) return queues ? null : { id: value.id, cell, walk, task: null, carrying };
  const task = readTask(value.task, cell, walk, carrying, schemaVersion, owned);
  if (!task) return null;
  if (!queues) return { id: value.id, cell, walk, task, carrying };
  const queued = readQueued((value as Record<string, unknown>).queued, task);
  return queued && { id: value.id, cell, walk, task, carrying, queued };
}

function readHeroes(value: unknown, schemaVersion: number, tick: number, owned: readonly string[]): CharacterState[] | null {
  if (!Array.isArray(value) || value.length !== heroIds.length) return null;
  // Array.from visits the holes of a sparse array, which then fail like any other bad entry.
  const heroes = Array.from(value, (item) => readHero(item, schemaVersion, tick, owned)).filter((hero) => hero !== null);
  // Two heroes that include both IDs cannot hold a duplicate.
  if (!heroIds.every((id) => heroes.some((hero) => hero.id === id))) return null;
  // A target has one owner, whether by walk or by task (Q06).
  const targets = heroes.flatMap(({ walk, task }) =>
    [...new Set([walk?.targetId ?? [], task?.targetId ?? []].flat())]);
  const exclusive = targets.filter(target => !Object.hasOwn(startLayout.guestCells.seats, target));
  // Heroes may both walk to a table, but only one of them clears it.
  const tasked = heroes.flatMap(({ task }) => task ? [task.targetId] : []);
  return new Set(exclusive).size === exclusive.length && new Set(tasked).size === tasked.length ? heroes : null;
}

/** Whether a hero stands in their own zone and is on the way to, and at work on, nothing outside it. */
function atHome({ id, cell, walk, task }: CharacterState): boolean {
  return inHomeZone(id, cell)
    && (!walk || (walk.path.every(step => inHomeZone(id, step)) && (walk.targetId === null || worksAt(id, walk.targetId))))
    && (!task || worksAt(id, task.targetId));
}

/** Food in the hall that would still have to be cooked or plated, which nobody there can do. */
const holdsKitchenWork = ({ id, carrying }: CharacterState) => heroRoles[id].zone === 'dining' && carrying !== null && !isPlated(carrying);

/**
 * Before schema 21 either hero did everything. Each one is brought to their own zone and drops what
 * is not theirs; orders, wares and money stay. Food goes on to the pass if it is plated and the cook
 * was out serving it, and to waste if it is still to be cooked or plated in the hall.
 */
function splitWork(state: GameState): void {
  for (const hero of state.characters) {
    const { id, carrying } = hero;
    if (!atHome(hero)) {
      if (!inHomeZone(id, hero.cell)) hero.cell = { ...heroStartCells[id] };
      hero.walk = null;
      // A task still on its way had done nothing yet.
      if (hero.task && (hero.task.stage === 'walking' || !worksAt(id, hero.task.targetId))) hero.task = null;
      // With the pass full the cook keeps it and can put it there later.
      if (heroRoles[id].zone === 'kitchen' && carrying && isPlated(carrying) && state.pass.length < PASS_PLACES) {
        state.pass.push(carrying);
        hero.carrying = null;
      }
    }
    if (holdsKitchenWork(hero)) {
      writeOff(state, hero.carrying!);
      hero.carrying = null;
    }
  }
}

/** A pan went on at a tick already played, with a food whose next step is the stove. */
function readPan(value: unknown, tick: number, schemaVersion: number): Pan | null {
  if (!isRecord(value, [schemaVersion < 9 ? 'dishId' : 'food', 'startTick'])) return null;
  const pan = value as Record<string, unknown>;
  let food: Food | null = null;
  if (schemaVersion >= 9) food = readFood(pan.food, tick, schemaVersion);
  else if (typeof pan.dishId === 'string' && findDish(pan.dishId)?.steps[0] === 'heat') food = newFood(pan.dishId, 0);
  return food && nextStep(food) === 'heat' && isInteger(pan.startTick, 0, tick) ? { food, startTick: pan.startTick } : null;
}

/** Before schema 26 there was one stove. */
function readStations(value: unknown, tick: number, schemaVersion: number): Stations | null {
  const slots = schemaVersion < 26 ? STOVE_SLOTS.slice(0, 1) : STOVE_SLOTS;
  if (!isRecord(value, slots)) return null;
  const stations: Stations = { stove: null, stove2: null };
  for (const slot of slots) {
    if (value[slot] === null) continue;
    const pan = readPan(value[slot], tick, schemaVersion);
    if (!pan) return null;
    stations[slot] = pan;
  }
  return stations;
}

const guestIdPattern = (day: number) => new RegExp(day === 1 ? `^g${day}-[1-8]$` : `^g${day}-[1-9][0-9]*$`);

/** `perSecond` is the most ticks of patience a second of the type's tuning can have become. */
function readArrival(value: unknown, day: number, perSecond = 33): Arrival | null {
  if (!isRecord(value, ['id', 'tick', 'type', 'budgetMinor', 'returnsDishes', 'patience'])) return null;
  const { id, tick, type, budgetMinor, returnsDishes, patience } = value;
  const tuning = guestTypes.find(item => item.id === type);
  if (typeof id !== 'string' || !guestIdPattern(day).test(id) || !tuning ||
      !isInteger(tick, 0) || !isInteger(budgetMinor, tuning.budgetMin, tuning.budgetMax) ||
      typeof returnsDishes !== 'boolean' || !isInteger(patience, 0, tuning.patienceSeconds * perSecond)) return null;
  return { id, tick, type: tuning.id, budgetMinor, returnsDishes, patience };
}
function readArrivals(value: unknown, day: number, tick: number): Arrival[] | null {
  if (!Array.isArray(value) || value.length > (day === 1 ? 8 : 1000)) return null;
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
  if (!Array.isArray(value) || value.length > (day === 1 ? 8 : 1000)) return null;
  const keys = ['id', 'tick', 'type', 'budgetMinor', 'returnsDishes', 'patience', 'phase', 'tableId', 'cell', 'path', 'stepTicks'] as const;
  const guests: Guest[] = [];
  for (const item of value) {
    if (!isRecord(item, [...keys, ...(schemaVersion < 8 ? [] : ['sinceTick'] as const), ...(schemaVersion < 9 ? [] : ['quality'] as const), ...(schemaVersion < 11 ? [] : ['ware'] as const), ...(schemaVersion < 17 ? [] : ['substituted'] as const), ...(schemaVersion < 18 ? [] : ['greeted'] as const), ...(schemaVersion < 31 ? [] : ['warned'] as const)])) return null;
    if (schemaVersion >= 31 && typeof item.warned !== 'boolean') return null;
    if (schemaVersion >= 18 && typeof item.greeted !== 'boolean') return null;
    if (schemaVersion >= 17 && typeof item.substituted !== 'boolean') return null;
    const arrival = readArrival({ id: item.id, tick: item.tick, type: item.type, budgetMinor: item.budgetMinor, returnsDishes: item.returnsDishes, patience: item.patience }, day,
      // A greeting and chairs raise it from schema 16, a warning too from schema 31.
      schemaVersion < 16 ? 33 : schemaVersion < 31 ? 37.5 : 30 * PATIENCE_CAP);
    const cell = readCell(item.cell);
    if (!arrival || arrival.tick > tick || !cell || !isInteger(item.stepTicks, 0, TICKS_PER_CELL - 1) || !Array.isArray(item.path) || item.path.length > maxPathLength) return null;
    if (typeof item.phase !== 'string' || !Object.hasOwn(guestPhases, item.phase)) return null;
    const phase = item.phase as GuestPhase;
    const { seated, since } = guestPhases[phase];
    const tableId = item.tableId;
    if (schemaVersion < since || (seated ? typeof tableId !== 'string' || !Object.hasOwn(startLayout.guestCells.seats, tableId) : tableId !== null)) return null;
    // Only eating and waiting at the desk are timed, and a meal that is over has already ended.
    const duration = mealTicks(arrival.type);
    const savedDuration = schemaVersion < 29 ? duration * 2 : duration;
    const savedSince = schemaVersion < 8 ? 0 : item.sinceTick;
    if (!isInteger(savedSince, phase === 'eating' ? Math.max(0, tick - savedDuration + 1) : 0, phase === 'eating' || phase === 'paying' ? tick : 0)) return null;
    // A meal already past the corrected time ends on the first active tick, never during load.
    const sinceTick = phase === 'eating' ? Math.max(savedSince, tick - duration + 1) : savedSince;
    // Only a guest who was served has a quality; one served before recipes keeps none.
    const quality = schemaVersion < 9 ? null : item.quality;
    const served = phase === 'eating' || phase === 'to-desk' || phase === 'paying' || phase === 'leaving';
    if (quality !== null && (!served || !isInteger(quality, 0, 100))) return null;
    const ware = schemaVersion < 11 ? null : item.ware;
    if (ware !== null && ware !== 'plate' && ware !== 'cup') return null;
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
    guests.push({ ...arrival, substituted: schemaVersion < 17 ? false : item.substituted as boolean, greeted: schemaVersion < 18 ? false : item.greeted as boolean, warned: schemaVersion < 31 ? false : item.warned as boolean, phase, sinceTick, quality: quality as number | null, ware, tableId: tableId as string | null, cell, path, stepTicks: item.stepTicks });
  }
  return guests.filter(g => g.phase === 'queue').length <= startLayout.guestCells.queue.length ? guests : null;
}

function readBatches(value: unknown, schemaVersion: number): Batch[] | null {
  if (!Array.isArray(value)) return null;
  const result: Batch[] = [];
  for (const item of value) {
    const emergency = schemaVersion >= 36 && typeof item === 'object' && item !== null && Object.hasOwn(item, 'emergency');
    if (!isRecord(item, ['id', 'ingredientId', 'count', 'unitCostMinor', ...(emergency ? ['emergency'] as const : [])]) ||
        typeof item.id !== 'string' || !item.id || result.some(batch => batch.id === item.id) ||
        !ingredients.some(ingredient => ingredient.id === item.ingredientId) ||
        !isInteger(item.count, 0) || !isInteger(item.unitCostMinor, 0)) return null;
    // A free supply is one of the four, once each.
    if (emergency && (item.emergency !== true || item.unitCostMinor !== 0 || item.count > EMERGENCY_PORTIONS
      || !EMERGENCY_INGREDIENTS.some(id => id === item.ingredientId) || result.some(batch => batch.emergency && batch.ingredientId === item.ingredientId))) return null;
    result.push({ id: item.id, ingredientId: item.ingredientId as Batch['ingredientId'], count: item.count, unitCostMinor: item.unitCostMinor, ...(emergency && { emergency: true as const }) });
  }
  return result;
}

/** Returns a new current GameState built from valid data of a known schema version, or null. */
function readState(value: unknown, schemaVersion: number): GameState | null {
  const keys = ['seed', 'rngState', 'tick', 'day', 'phase', 'phaseStartTick', 'activeCharacterId', 'characters'] as const;
  // Versions 1 and 2 had no view choice, so they open focused; before 5 there was nothing on the stove.
  const added = [...(schemaVersion < 3 ? [] : ['view'] as const), ...(schemaVersion < 5 ? [] : ['stations'] as const), ...(schemaVersion < 6 ? [] : ['arrivals', 'guests'] as const), ...(schemaVersion < 7 ? [] : ['orders'] as const), ...(schemaVersion < 8 ? [] : ['pass', 'cashMinor'] as const), ...(schemaVersion < 10 ? [] : ['wares'] as const), ...(schemaVersion < 11 ? [] : ['tableWares'] as const), ...(schemaVersion < 12 ? [] : ['batches'] as const), ...(schemaVersion < 14 ? [] : ['ledger'] as const), ...(schemaVersion < 15 ? [] : ['tally', 'history'] as const), ...(schemaVersion < 16 ? [] : ['items', 'menu'] as const), ...(schemaVersion < 17 ? [] : ['stopList'] as const), ...(schemaVersion < 18 ? [] : ['reputation', 'reviews'] as const), ...(schemaVersion < 19 ? [] : ['growth'] as const), ...(schemaVersion < 20 ? [] : ['story'] as const), ...(schemaVersion < 22 ? [] : ['skills', 'book'] as const), ...(schemaVersion < 23 ? [] : ['prices'] as const), ...(schemaVersion < 27 ? [] : ['dishwasher'] as const), ...(schemaVersion < 34 ? [] : ['soldItems'] as const), ...(schemaVersion < 35 ? [] : ['loan'] as const)];
  if (!isRecord(value, [...keys, ...added])) return null;
  const { seed, rngState, tick, day, phase, phaseStartTick, activeCharacterId, characters } = value;
  const view = schemaVersion < 3 ? 'focus' : value.view;
  if (!isView(view)) return null;
  if (!isInteger(seed, 0, 0xffff_ffff) || !isInteger(rngState, 0, 0xffff_ffff)) return null;
  if (!isInteger(tick, 0) || !isInteger(day, 1)) return null;
  if (!isPhase(phase) || !isInteger(phaseStartTick, 0, tick) || tick - phaseStartTick > maxPhaseTicks[phase]) return null;
  // The knife changes how far a chop can have got; the list itself is checked further down.
  const heroes = readHeroes(characters, schemaVersion, tick, Array.isArray(value.items) ? value.items : []);
  if (!heroes || !isHeroId(activeCharacterId)) return null;
  if (schemaVersion >= 21 && !heroes.every(hero => atHome(hero) && !holdsKitchenWork(hero))) return null;
  // Only the hero in front of the player works by hand.
  if (heroes.some(({ id, task }) => task?.mode === 'manual' && (id !== activeCharacterId || view !== 'focus'))) return null;
  const stations = schemaVersion < 5 ? { stove: null, stove2: null } : readStations(value.stations, tick, schemaVersion);
  if (!stations) return null;
  const readPassed = (item: unknown) => schemaVersion < 9 ? upgradeFood(item, 'pass', tick) : readFood(item, tick, schemaVersion);
  const pass: (Food | null)[] | null = schemaVersion < 8 ? [] : Array.isArray(value.pass) && value.pass.length <= PASS_PLACES ? Array.from(value.pass, readPassed) : null;
  const cashMinor = schemaVersion < 8 ? START_CASH_MINOR : value.cashMinor;
  // Only plated food goes on the pass.
  if (!pass || !pass.every(food => food !== null && nextStep(food) === null) || !isInteger(cashMinor, 0)) return null;
  const wares = schemaVersion < 10 ? createGameState(0).wares : readWares(value.wares);
  const tableWares = schemaVersion < 11 ? createGameState(0).tableWares : readTableWares(value.tableWares);
  if (!wares || !tableWares) return null;
  const batches = schemaVersion < 12 ? startingBatches() : readBatches(value.batches, schemaVersion);
  if (!batches) return null;
  // A first step takes the ingredients only when it finishes, so they must still be there.
  if (heroes.some(({ task, carrying }) => task?.dishId && task.stage === 'working' && !carrying
    && !hasIngredients(batches, findDish(task.dishId)!.ingredients))) return null;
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
    batches,
    wares,
    dishwasher: null,
    tableWares,
    arrivals: [],
    guests: [],
    orders: [],
    pass: pass as Food[],
    cashMinor,
    ledger: { openingMinor: cashMinor, entries: [] },
    loan: null,
    tally: emptyTally(),
    history: [],
    items: [],
    soldItems: [],
    menu: createGameState(0).menu,
    prices: createGameState(0).prices,
    stopList: [],
    reputation: START_REPUTATION,
    reviews: [],
    growth: startGrowth(),
    // A game from before hints has had its first service; the pause screen can still turn them on.
    story: { learned: [], hints: false },
    skills: [],
    book: startBook(),
  };
  if (schemaVersion >= 23) {
    const priceDishes = schemaVersion < 24 ? dishesForPrices.filter(dish => dish.id !== 'pancakes') : dishesForPrices;
    if (!isRecord(value.prices, priceDishes.map(dish => dish.id)) || Object.keys(value.prices).length !== priceDishes.length) return null;
    for (const dish of priceDishes) {
      if (!validPrice(dish.priceMinor, value.prices[dish.id])) return null;
      state.prices[dish.id] = value.prices[dish.id] as number;
    }
  }
  if (schemaVersion >= 22) {
    if (!Array.isArray(value.skills) || value.skills.some(id => typeof id !== 'string' || !findSkill(id)) || new Set(value.skills).size !== value.skills.length) return null;
    const owned: string[] = value.skills;
    if (owned.some(id => findSkill(id)!.prerequisites.some(required => !owned.includes(required)))) return null;
    state.skills = [...owned];
    if (!owned.includes('F01') && heroes.some(hero => hero.task && hero.task.boostTicks > findOperation(hero.task.operationId)!.boostTicks)) return null;
    if (!isRecord(value.book, schemaVersion < 28 ? ['visits', 'facts'] : schemaVersion < 30 ? ['visits', 'facts', 'orders'] : ['visits', 'facts', 'orders', 'totals']) || typeof value.book.visits !== 'object' || value.book.visits === null || Array.isArray(value.book.visits) || typeof value.book.facts !== 'object' || value.book.facts === null || Array.isArray(value.book.facts)) return null;
    for (const [id, count] of Object.entries(value.book.visits)) {
      if (!guestTypes.some(type => type.id === id) || !isInteger(count, 1)) return null;
      state.book.visits[id as keyof typeof state.book.visits] = count;
    }
    for (const [id, fact] of Object.entries(value.book.facts)) {
      if (!factIds.includes(id) || !isRecord(fact, ['count', 'day']) || !isInteger(fact.count, 1) || !isInteger(fact.day, 1, day)) return null;
      state.book.facts[id] = { count: fact.count, day: fact.day };
    }
    if (schemaVersion >= 28) {
      if (!('orders' in value.book) || !Array.isArray(value.book.orders)) return null;
      for (const visit of value.book.orders) {
        if (!isRecord(visit, ['id', 'type', 'day', 'dishId', 'priceMinor', 'budgetMinor', 'orderedTick', 'servedTick']) ||
            typeof visit.id !== 'string' || !guestTypes.some(type => type.id === visit.type) || !isInteger(visit.day, schemaVersion < 30 ? 1 : Math.max(1, day - BOOK_DAYS + 1), day) ||
            typeof visit.dishId !== 'string' || !findDish(visit.dishId) || !isInteger(visit.priceMinor, 0) ||
            !isInteger(visit.budgetMinor, 0) || !isInteger(visit.orderedTick, 0, tick) ||
            !(visit.servedTick === null || isInteger(visit.servedTick, visit.orderedTick as number, tick)) ||
            state.book.orders.some(item => item.id === visit.id)) return null;
        state.book.orders.push(visit as unknown as typeof state.book.orders[number]);
      }
      if (!state.skills.includes('D01') && state.book.orders.length) return null;
    }
    if (schemaVersion < 30) {
      // Every visit of an older save is counted before the old ones are dropped.
      for (const visit of state.book.orders) countOrder(state.book, visit);
      trimOrders(state.book, day);
    } else {
      const totals = 'totals' in value.book ? readTotals(value.book.totals, state.book.orders) : null;
      if (!totals || (!state.skills.includes('D01') && Object.keys(totals).length)) return null;
      state.book.totals = totals;
    }
    if (!state.skills.includes('D01') && (Object.keys(state.book.facts).length || Object.keys(state.book.visits).length)) return null;
  }
  if (schemaVersion >= 16) {
    if (!Array.isArray(value.items) || value.items.some(id => typeof id !== 'string' || !items.some(item => item.id === id)) || new Set(value.items).size !== value.items.length) return null;
    if (schemaVersion < 25 && value.items.some(id => itemsSince25.includes(id as string))) return null;
    if (schemaVersion < 26 && value.items.includes('second-burner')) return null;
    if (schemaVersion < 27 && value.items.includes('dishwasher')) return null;
    if (schemaVersion < 33 && value.items.includes('e-queue')) return null;
    if (!Array.isArray(value.menu) || !value.menu.length || value.menu.some(id => typeof id !== 'string' || !knownDishes({ day, phase, items: value.items as string[] }).some(dish => dish.id === id)) || new Set(value.menu).size !== value.menu.length) return null;
    state.items = [...value.items];
    state.menu = [...value.menu];
  }
  if (schemaVersion >= 34) {
    const sold = value.soldItems;
    if (!Array.isArray(sold) || sold.some(id => !items.some(item => item.id === id)) || new Set(sold).size !== sold.length) return null;
    state.soldItems = [...sold];
  }
  if (schemaVersion >= 27 && value.dishwasher !== null) {
    const batch = value.dishwasher;
    if (!isRecord(batch, ['plate', 'cup', 'remaining']) || !isInteger(batch.plate, 0, 6) || !isInteger(batch.cup, 0, 2)
      || batch.plate + batch.cup < 1 || batch.plate + batch.cup > 6 || !isInteger(batch.remaining, 1, 120)
      || !state.items.includes('dishwasher')) return null;
    state.dishwasher = { plate: batch.plate, cup: batch.cup, remaining: batch.remaining };
  }
  // Only what is in the room holds a pan or is walked to.
  if (STOVE_SLOTS.some(slot => !isInstalled(state.items, slot) && (state.stations[slot] || state.characters.some(({ walk }) => walk?.targetId === slot)))) return null;
  if (schemaVersion >= 17) {
    if (!Array.isArray(value.stopList) || value.stopList.some(id => typeof id !== 'string' || !state.menu.includes(id)) || new Set(value.stopList).size !== value.stopList.length) return null;
    state.stopList = [...value.stopList];
  }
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
  if (schemaVersion >= 18) {
    const reviews = readReviews(value.reviews, day);
    // Only somebody who is leaving or gone has judged the visit.
    const inside = new Set([...state.arrivals, ...state.guests.filter(guest => guest.phase !== 'leaving')].map(({ id }) => id));
    if (!isInteger(value.reputation, 0, 10_000) || !reviews || reviews.some(review => inside.has(review.guestId))) return null;
    state.reputation = value.reputation;
    state.reviews = reviews;
  }
  if (schemaVersion >= 19) {
    const growth = readGrowth(value.growth);
    if (!growth) return null;
    state.growth = growth;
  } else if (day > 1 || phase === 'evening' || phase === 'night') {
    // The gift of the evening of Day 1, for a save that is already past it.
    state.growth['hero-2'].sp = 1;
  }
  if (schemaVersion >= 20) {
    const story = readStory(value.story);
    if (!story) return null;
    state.story = story;
  }
  if (schemaVersion >= 7) {
    if (!Array.isArray(value.orders) || value.orders.length > 8) return null;
    for (const item of value.orders) {
      if (!isRecord(item, ['id', 'guestId', 'dishId', 'priceMinor']) || typeof item.id !== 'string' ||
          typeof item.guestId !== 'string' || item.id !== item.guestId || typeof item.dishId !== 'string' || !findDish(item.dishId) ||
          !isInteger(item.priceMinor, 0) || !state.guests.some(g => g.id === item.guestId && hasOrder(g.phase)) ||
          state.orders.some(o => o.id === item.id || o.guestId === item.guestId)) return null;
      state.orders.push({ id: item.id, guestId: item.guestId, dishId: item.dishId, priceMinor: item.priceMinor });
    }
    if (state.guests.some(g => hasOrder(g.phase) && !state.orders.some(o => o.guestId === g.id))) return null;
  }
  // A warning is only on its way to the guest still waiting for food at that table.
  if (state.characters.some(({ task }) => task?.guestId !== undefined && !(state.skills.includes('D04')
    && state.guests.some(g => g.id === task.guestId && g.tableId === task.targetId && canWarn(g))))) return null;
  if (state.characters.some(({ id, queued }) => queued && !(id === 'hero-2' && state.skills.includes('D11')
    && (queued.operationId !== 'board' || state.items.includes('chalkboard'))))) return null;
  if (schemaVersion >= 14) {
    const ledger = readLedger(value.ledger, day, cashMinor, state.orders.map(order => order.id), schemaVersion);
    if (!ledger) return null;
    state.ledger = ledger;
  }
  if (schemaVersion >= 35 && value.loan !== null) {
    const loan = readLoan(value.loan, day);
    if (!loan) return null;
    state.loan = loan;
  }
  // A loan taken tonight is the one that is kept.
  if (state.ledger.entries.some(({ kind }) => kind === 'loan') && state.loan?.borrowedDay !== day) return null;
  if (schemaVersion >= 15) {
    const tally = readTally(value.tally);
    const history = readHistory(value.history, day, schemaVersion);
    // The evening begins only once the house is empty.
    if (!tally || !history || ((phase === 'evening' || phase === 'night') && (state.arrivals.length || state.guests.length || state.orders.length))) return null;
    state.tally = tally;
    state.history = history;
  }
  // Free supplies are gone by the evening, and until then their two dishes stay on the menu.
  if (holdsSupplies(state.batches) && (phase === 'evening' || EMERGENCY_DISHES.some(id => !state.menu.includes(id)))) return null;
  if (schemaVersion < 11) bringIntoUse(state);
  if (schemaVersion < 21) splitWork(state);
  return waresAddUp(state, schemaVersion) ? state : null;
}

/** Owed in part with no last day, or paid off on a day that payments can have reached. */
function readLoan(value: unknown, day: number): Loan | null {
  if (!isRecord(value, ['borrowedDay', 'owedMinor', 'repaidDay'])) return null;
  const { borrowedDay, owedMinor, repaidDay } = value;
  if (!isInteger(borrowedDay, 1, day) || !isInteger(owedMinor, 0, LOAN_MINOR)) return null;
  if (owedMinor) return repaidDay === null ? { borrowedDay, owedMinor, repaidDay } : null;
  return isInteger(repaidDay, borrowedDay + REPAYMENT_FROM_DAY, day) ? { borrowedDay, owedMinor, repaidDay } : null;
}

/** Validate the journal and its cash balance before trusting a stored game. */
function readLedger(value: unknown, day: number, cashMinor: number, unpaid: string[], schemaVersion: number): Ledger | null {
  if (!isRecord(value, ['openingMinor', 'entries']) || !isInteger(value.openingMinor, 0) || !Array.isArray(value.entries)) return null;
  const kinds: LedgerKind[] = ['sale', 'purchase', 'equipment', 'upkeep', 'cogs', 'waste', ...(schemaVersion < 34 ? [] : ['resale'] as const), ...(schemaVersion < 35 ? [] : ['loan', 'repayment'] as const)];
  const entries: Ledger['entries'] = [];
  let cash = value.openingMinor;
  for (const item of value.entries) {
    if (!isRecord(item, ['id', 'day', 'kind', 'amountMinor', 'entityId']) || item.day !== day ||
        typeof item.kind !== 'string' || !kinds.includes(item.kind as LedgerKind) ||
        !isInteger(item.amountMinor, 0) || typeof item.entityId !== 'string' || !item.entityId ||
        item.id !== `${day}-${entries.length + 1}`) return null;
    const kind = item.kind as LedgerKind;
    if (isOnce(kind) && entries.some(e => e.kind === kind && e.entityId === item.entityId)) return null;
    // The upkeep is filed under its day, which is what keeps it from being taken twice.
    if (kind === 'upkeep' && item.entityId !== String(day)) return null;
    if (kind === 'sale' && unpaid.includes(item.entityId)) return null;
    cash += cashDirection(kind) * item.amountMinor;
    if (!Number.isSafeInteger(cash) || cash < 0) return null;
    entries.push({ id: item.id as string, day, kind, amountMinor: item.amountMinor, entityId: item.entityId });
  }
  return cash === cashMinor ? { openingMinor: value.openingMinor, entries } : null;
}

const lossReasons: readonly LossReason[] = ['full', 'queue', 'service', 'food', 'refused', 'stockout', 'priced-out', 'informed', 'closed'];

/** Numbers under known names only; a name that never happened is absent. */
function readCounts(value: unknown, known: (name: string) => boolean, min = 1, max = Number.MAX_SAFE_INTEGER): Record<string, number> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const counts: Record<string, number> = {};
  for (const [name, count] of Object.entries(value)) {
    if (!known(name) || !isInteger(count, min, max)) return null;
    counts[name] = count;
  }
  return counts;
}

/**
 * One review per guest. The score is not worked out again: a save must outlive a change of the
 * weights. Every review says something of the speed.
 */
function readReviews(value: unknown, day: number): Review[] | null {
  if (!Array.isArray(value) || value.length > (day === 1 ? 8 : 1000)) return null;
  const reviews: Review[] = [];
  for (const item of value) {
    if (!isRecord(item, ['guestId', 'type', 'scores', 'score'])) return null;
    const { guestId, score } = item;
    const type = guestTypes.find(({ id }) => id === item.type)?.id;
    const scores = readCounts(item.scores, name => factors.some(factor => factor === name), 0, 100);
    if (typeof guestId !== 'string' || !guestIdPattern(day).test(guestId) || reviews.some(review => review.guestId === guestId)
      || !type || !scores || !Object.hasOwn(scores, 'speed') || !isInteger(score, 0, 100)) return null;
    reviews.push({ guestId, type, scores, score });
  }
  return reviews;
}

/** No hero has more SP than levels gained, plus the gift of the story for the daughter. */
function readGrowth(value: unknown): Growth | null {
  if (!isRecord(value, heroIds)) return null;
  const growth = startGrowth();
  for (const id of heroIds) {
    const item = value[id];
    if (!isRecord(item, ['level', 'xp', 'sp', 'today'])) return null;
    const { level, xp, sp, today } = item;
    if (!isInteger(level, 1) || !isInteger(xp, 0, levelCost(level) - 1) || !isInteger(sp, 0, level - (id === 'hero-2' ? 0 : 1)) || !isInteger(today, 0)) return null;
    growth[id] = { level, xp, sp, today };
  }
  return growth;
}

function readStory(value: unknown): Story | null {
  if (!isRecord(value, ['learned', 'hints']) || typeof value.hints !== 'boolean' || !Array.isArray(value.learned)) return null;
  const learned = Array.from(value.learned, id => typeof id === 'string' ? (findLesson(id) ?? findScene(id))?.id : undefined).filter(id => id !== undefined);
  return learned.length === value.learned.length && new Set(learned).size === learned.length ? { learned, hints: value.hints } : null;
}

function readTally(value: unknown): Tally | null {
  if (!isRecord(value, ['arrived', 'paid', 'lost', 'served']) || !isInteger(value.arrived, 0) || !isInteger(value.paid, 0)) return null;
  const lost = readCounts(value.lost, name => lossReasons.some(reason => reason === name));
  const served = readCounts(value.served, name => findDish(name) !== undefined);
  return lost && served ? { arrived: value.arrived, paid: value.paid, lost, served } : null;
}

/** Lifetime totals by guest type, which hold at least the orders still kept one by one. */
function readTotals(value: unknown, orders: readonly BookVisit[]): Book['totals'] | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const totals: Book['totals'] = {};
  for (const [id, item] of Object.entries(value)) {
    const type = guestTypes.find(guest => guest.id === id);
    if (!type || !isRecord(item, ['dishes', 'cheap', 'fast'])) return null;
    const dishes = readCounts(item.dishes, name => findDish(name) !== undefined);
    if (!dishes) return null;
    const count = Object.values(dishes).reduce((sum, n) => sum + n, 0);
    if (!count || !isInteger(item.cheap, 0, count) || !isInteger(item.fast, 0, count)) return null;
    totals[type.id] = { dishes, cheap: item.cheap, fast: item.fast };
  }
  const kept = startBook();
  for (const visit of orders) countOrder(kept, visit);
  const holds = Object.entries(kept.totals).every(([id, least]) => {
    const total = totals[id as keyof typeof totals];
    return total && total.cheap >= least.cheap && total.fast >= least.fast &&
      Object.entries(least.dishes).every(([dishId, n]) => (total.dishes[dishId] ?? 0) >= n);
  });
  return holds ? totals : null;
}

const sumKeys: readonly (keyof DaySums)[] = ['revenueMinor', 'cogsMinor', 'wasteMinor', 'upkeepMinor', 'purchasesMinor', 'equipmentMinor', 'resaleMinor', 'loanMinor', 'repaymentMinor'];

/** Finished days in order, each with sums that lead from its opening cash to its closing cash. */
function readHistory(value: unknown, today: number, schemaVersion: number): DayRecord[] | null {
  if (!Array.isArray(value) || value.length > HISTORY_DAYS) return null;
  // Nothing could be sold back before schema 34, nor borrowed before 35.
  const stored = sumKeys.filter(key => (schemaVersion >= 34 || key !== 'resaleMinor') && (schemaVersion >= 35 || (key !== 'loanMinor' && key !== 'repaymentMinor')));
  const history: DayRecord[] = [];
  for (const item of value) {
    if (!isRecord(item, ['day', 'openingMinor', 'closingMinor', 'tally', ...stored, ...(schemaVersion < 18 ? [] : ['reputation', 'reviewCount'] as const)])) return null;
    // Before reviews the rating stood where it starts.
    const reputation = schemaVersion < 18 ? START_REPUTATION : item.reputation;
    const reviewCount = schemaVersion < 18 ? 0 : item.reviewCount;
    if (!isInteger(reputation, 0, 10_000) || !isInteger(reviewCount, 0)) return null;
    const { day, openingMinor, closingMinor } = item;
    const tally = readTally(item.tally);
    if (!tally || !isInteger(day, (history.at(-1)?.day ?? 0) + 1, today - 1) || !isInteger(openingMinor, 0) || !isInteger(closingMinor, 0)
      || stored.some(key => !isInteger(item[key], 0))) return null;
    const sums = Object.fromEntries(sumKeys.map(key => [key, stored.includes(key) ? item[key] : 0])) as unknown as DaySums;
    if (openingMinor + sums.revenueMinor + sums.resaleMinor + sums.loanMinor - sums.upkeepMinor - sums.purchasesMinor - sums.equipmentMinor - sums.repaymentMinor !== closingMinor) return null;
    history.push({ day, openingMinor, closingMinor, ...sums, tally, reputation, reviewCount });
  }
  return history;
}

const wareKinds = Object.keys(WARE_SUPPLY) as WareKind[];

function readWares(value: unknown): GameState['wares'] | null {
  if (!isRecord(value, wareKinds)) return null;
  const wares = createGameState(0).wares;
  for (const kind of wareKinds) {
    const count = value[kind];
    if (!isRecord(count, ['clean', 'dirty']) || !isInteger(count.clean, 0, WARE_SUPPLY[kind]) || !isInteger(count.dirty, 0, WARE_SUPPLY[kind])) return null;
    wares[kind] = { clean: count.clean, dirty: count.dirty };
  }
  return wares;
}

function readTableWares(value: unknown): GameState['tableWares'] | null {
  const tables = Object.keys(startLayout.guestCells.seats);
  if (!isRecord(value, tables)) return null;
  const tableWares = createGameState(0).tableWares;
  for (const tableId of tables) {
    const ware = value[tableId];
    if (ware !== null && ware !== 'plate' && ware !== 'cup') return null;
    tableWares[tableId] = ware;
  }
  return tableWares;
}

/**
 * Before schema 11 plating took no ware, so the dishes in use come out of the counts now, clean
 * ones first. There could be more plated food than wares: what gets none in hands is to be plated
 * again, and on the pass it is gone.
 */
function bringIntoUse(state: GameState): void {
  const take = (kind: WareKind) => {
    const count = state.wares[kind];
    if (count.clean) count.clean--;
    else if (count.dirty) count.dirty--;
    else return false;
    return true;
  };
  // Meals first: there are never more of them than wares.
  for (const guest of state.guests) {
    if (guest.phase !== 'eating') continue;
    const ware = wareOf(state.orders.find(o => o.guestId === guest.id)!.dishId);
    if (take(ware)) guest.ware = ware;
  }
  for (const hero of state.characters) {
    const food = hero.carrying;
    if (!food || !isPlated(food) || take(wareOf(food.dishId))) continue;
    food.stepsDone--;
    food.platedTick = null;
    food.worked -= findOperation(ASSEMBLE_ID)!.work;
    food.boosted = Math.min(food.boosted, food.worked);
  }
  state.pass = state.pass.filter(food => take(wareOf(food.dishId)));
  // Plating under way can no longer finish without a clean ware.
  for (const hero of state.characters) {
    const { task, carrying } = hero;
    if (task?.operationId === ASSEMBLE_ID && carrying && nextStep(carrying) === 'plate' && !state.wares[wareOf(carrying.dishId)].clean) hero.task = null;
  }
}

/** Nothing is bought or broken yet, and every ware in use is where its kind can be. */
function waresAddUp(state: GameState, schemaVersion: number): boolean {
  for (const guest of state.guests) {
    const order = state.orders.find(o => o.guestId === guest.id);
    if (guest.ware && guest.ware !== (order && wareOf(order.dishId))) return false;
    // A meal has its ware; afterwards only a guest still on the way to the hatch does.
    if (guest.phase === 'eating') {
      if (!guest.ware && schemaVersion >= 11) return false;
    } else if (guest.ware && !(guest.phase === 'to-desk' && guest.returnsDishes
      && guest.path.some(({ x, y }) => x === HATCH_CELL.x && y === HATCH_CELL.y))) return false;
  }
  // A dirty table has no guest, and only a dirty one is cleared.
  if (state.guests.some(g => g.tableId && state.tableWares[g.tableId])) return false;
  if (state.characters.some(({ task }) => task?.operationId === 'clear' && !state.tableWares[task.targetId])) return false;
  if (state.characters.some(({ id, task }) => task?.operationId === 'board' && (id !== 'hero-2' || !state.items.includes('chalkboard')))) return false;
  const used = waresInUse(state);
  return wareKinds.every(kind => state.wares[kind].clean + state.wares[kind].dirty + used[kind] === WARE_SUPPLY[kind]);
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
