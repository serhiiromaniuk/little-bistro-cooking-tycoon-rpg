import { variants } from '../content/variants.ts';
import { validLabName, validName, type LabBookEntry } from '../core/lab.ts';
import { knownColours, startBistro } from '../core/decor.ts';
import { breakdownOf } from '../core/breakdowns.ts';
import { temporaryFixOf } from '../core/modifications.ts';
import { TICKS_PER_GAME_HOUR } from '../core/shift.ts';
import { findStrip } from '../content/comics.ts';
import { BREAKS_NEEDED, competingKeystone, findSkill, FUTURE_TIP, KEYSTONE_TIPS, REGULAR_PLACE, TRADITION_TIP } from '../content/skills.ts';
import { BOOK_DAYS, countOrder, MAX_LOYALTY, type Regular, factIds, startBook, startRegular, type Book, type BookVisit } from '../core/book.ts';
import { DISTRICT_FROM_DAY } from '../core/district.ts';
import { items, PREP_TIP } from '../content/items.ts';
import { heroRoles, isShared } from '../content/heroes.ts';
// Versioned save envelope (TR §4.2). Stored or imported data is unknown until readSnapshot accepts it.
import { cashDirection, isOnce, LOAN_MINOR, REPAYMENT_FROM_DAY, type DaySums, type Ledger, type LedgerKind, type Loan } from '../core/ledger.ts';
import { emptyTally, HISTORY_DAYS, wasteCauses, type DayRecord, type LossReason, type Tally } from '../core/day.ts';
import { ingredients, type IngredientId } from '../content/ingredients.ts';
import { suppliers } from '../content/suppliers.ts';
import { CONTAINERS_ID, EMERGENCY_DISHES, EMERGENCY_INGREDIENTS, EMERGENCY_PORTIONS, holdsSupplies, MAX_LINE_COUNT, PREP_PLACES, prepDays, preparedPortions, type Batch, type Delivery, type Prep } from '../core/stock.ts';
import { hasHappened } from '../core/skills.ts';
import { SUBSTITUTES_SKILL, takeRecipe, unitsOf, type Units } from '../core/substitutes.ts';
import { substitutes } from '../content/substitutes.ts';
import { factors, guestTypes } from '../content/guests.ts';
import { START_REPUTATION, type Review } from '../core/reviews.ts';
import { levelCost, startGrowth, type Growth } from '../core/growth.ts';
import { findExplanation, findLesson, findScene } from '../content/story.ts';
import { isLaterSection, type Story } from '../core/story.ts';
import type { NewRecipes } from '../core/newRecipes.ts';
import { canWarn, PATIENCE_CAP, HATCH_CELL, type Arrival, type Guest } from '../core/guests.ts';
import { allDishes, findDish, labDishes, type Dish, type WareKind } from '../content/dishes.ts';
import { STOVE_SLOTS, type Cell } from '../content/layout.ts';
import { findProject } from '../content/projects.ts';
import { findEntry, isTable, roomOf } from '../core/room.ts';
import { closedTables, type Works } from '../core/works.ts';
import { findOperation } from '../content/operations.ts';
import { findWorker, staff, type WorkerJob, type WorkerOperation } from '../content/staff.ts';
import { isTimedPhase } from '../core/clock.ts';
import { standApart, TICKS_PER_CELL } from '../core/movement.ts';
import { cellKey } from '../core/paths.ts';
import { breakLeftTicks, DEV_SHIFT_HOURS, serviceTicks, SHIFT_HOURS } from '../core/shift.ts';
import { ASSEMBLE_ID, MIX_ID, CHOP_ID, TAKE_ID, paidStops, heatAhead, isPlated, nextStep } from '../core/recipes.ts';
import { ASIDE_ID } from '../core/orders.ts';
import { knownDishes, validPrice } from '../core/items.ts';
import { WARE_KINDS, wareOf, waresWhole, roundSize } from '../core/wares.ts';
import { HALL_WORK, HANDLESS_WORK, KITCHEN_WORK, queueRules, WARN_ID, workOf } from '../core/tasks.ts';
import { cookDishes, FAMILY_SKILL, workerLevel } from '../core/staff.ts';
import { dishwasherBatch, findModification, MODIFY_SKILL, stationOwned, type Fitted } from '../core/modifications.ts';
import type { ModStation } from '../content/modifications.ts';
import { createGameState, inHomeZone, inZone, isInstalled, worksAt, HANDS_LOAD, PASS_PLACES, WARE_SUPPLY, type CharacterState, type Errand, type Food, type GameState, type HeroId, type Pan, type Phase, type QueuedTask, type Stations, type TaskState, type View, type Walk, type WorkerState, type WorkerTask } from '../core/state.ts';

/** Raise by one when the shape or meaning of the saved state changes. Older saves are refused, not migrated, until 0.1 (TR §4.2). */
export const SCHEMA_VERSION = 93;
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
/** The layout the saved projects make, and its routes. */
type Room = ReturnType<typeof roomOf>;
/** A route visits no cell twice, apart from the begun step it may have to come back over. */
const maxPathLength = ({ layout }: Room) => layout.size.w * layout.size.h + 1;

/** An object with exactly these fields. An unknown field means the data is damaged. */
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

const isChair = ({ layout }: Room, cell: Cell) => Object.values(layout.guestCells.seats).some(seat => cellKey(seat) === cellKey(cell));

/** A cell somebody can be in: free floor, or a chair for those who `sits` allows one. */
function readCell(value: unknown, room: Room, sits = false): Cell | null {
  if (!isRecord(value, ['x', 'y'])) return null;
  const { x, y } = value;
  if (!isInteger(x, 0) || !isInteger(y, 0)) return null;
  return room.paths.isFree({ x, y }) || (sits && isChair(room, { x, y })) ? { x, y } : null;
}

/** A walk from `from`: single steps over free cells that end where the reserved target is used, or where they wait for it. */
function readWalk(value: unknown, from: Cell, tick: number, room: Room): Walk | null {
  const has = (key: string) => typeof value === 'object' && value !== null && Object.hasOwn(value, key);
  const runs = has('errand'), waits = has('since');
  if (!isRecord(value, ['targetId', 'path', 'stepTicks', ...(runs ? ['errand'] as const : []), ...(waits ? ['since'] as const : [])])) return null;
  const since = waits ? (value as Record<string, unknown>).since : undefined;
  if (waits && !isInteger(since, 0, tick)) return null;
  const errand = runs ? (value as Record<string, unknown>).errand : undefined;
  if (runs && ((errand !== 'put' && errand !== 'take') || value.targetId !== ASIDE_ID)) return null;
  const { targetId, stepTicks } = value;
  if (!isInteger(stepTicks, 0, TICKS_PER_CELL - 1)) return null;
  if (!Array.isArray(value.path) || value.path.length < (waits ? 0 : 1) || value.path.length > maxPathLength(room)) return null;
  if (!value.path.length && stepTicks) return null;
  const path: Cell[] = [];
  for (const item of value.path) {
    const cell = readCell(item, room);
    const previous = path.at(-1) ?? from;
    if (!cell || Math.abs(cell.x - previous.x) + Math.abs(cell.y - previous.y) !== 1) return null;
    path.push(cell);
  }
  // A cancelled walk ends at the nearest free cell, and so does stepping aside for somebody.
  if (targetId === null) return waits ? null : { targetId, path, stepTicks };
  const entry = room.layout.entries.find(({ id }) => id === targetId);
  const end = path.at(-1) ?? from;
  if (!entry || (!waits && !entry.anchors.some(({ x, y }) => x === end.x && y === end.y))) return null;
  return { targetId: entry.id, path, stepTicks, ...(runs && { errand: errand as Errand }), ...(waits && { since: since as number }) };
}

/** Where the entry is used; a cell of a room not built is refused when it is read. */
const isAnchor = (entryId: string, { x, y }: Cell) =>
  findEntry(entryId)?.anchors.some((anchor) => anchor.x === x && anchor.y === y) ?? false;

/** A dish can be assembled from nothing, or the food in hands assembled further or plated. */
function isAssembly(dishId: unknown, carrying: Food | null): dishId is string {
  const dish = typeof dishId === 'string' ? findDish(dishId) : undefined;
  if (!dish) return false;
  // With empty hands, also the next step of a prepared portion.
  if (!carrying) return dish.steps[0] === 'assemble' || (dish.steps[0] === 'chop' && (dish.steps[1] === 'assemble' || dish.steps[1] === 'plate'));
  const next = nextStep(carrying);
  return carrying.dishId === dishId && (next === 'assemble' || next === 'plate');
}

/** The board cuts the first step of a new dish into empty hands, or makes no food at all. */
const isChopping = (dishId: unknown, carrying: Food | null) =>
  dishId === null || (typeof dishId === 'string' && findDish(dishId)?.steps[0] === 'chop' && (!carrying || (carrying.picked && carrying.dishId === dishId)));

/** A task that fits the hero: on the way there with a walk to its station, or standing at it. */
function readTask(value: unknown, cell: Cell, walk: Walk | null, carrying: Food | null, owned: readonly string[]): TaskState | null {
  const pending = typeof value === 'object' && value !== null && Object.hasOwn(value, 'guestId');
  const preps = typeof value === 'object' && value !== null && Object.hasOwn(value, 'portions');
  if (!isRecord(value, ['operationId', 'targetId', 'stage', 'mode', 'progress', 'boostTicks', 'boosted', 'dishId', ...(pending ? ['guestId'] as const : []), ...(preps ? ['portions'] as const : [])])) return null;
  const { operationId, targetId, stage, mode, progress, boostTicks, boosted, dishId } = value;
  const operation = typeof operationId === 'string' ? findOperation(operationId) : undefined;
  if (!operation || (mode !== 'manual' && mode !== 'passive')) return null;
  if (typeof targetId !== 'string' || !operation.stationIds.includes(targetId)) return null;
  // A prep is a chop of a named dish; more than one portion needs the containers.
  const portions = preps ? (value as Record<string, unknown>).portions : undefined;
  if (preps && (operation.id !== CHOP_ID || carrying || dishId === null || !isInteger(portions, 1, owned.includes(CONTAINERS_ID) ? PREP_PLACES : 1))) return null;
  if (!isInteger(progress, 0, workOf(operation.id, owned, portions as number | undefined) - 1) || !isInteger(boostTicks, 0, operation.boostTicks + (['chop', 'assemble', 'mix'].includes(operation.id) ? 1 : 0)) || !isInteger(boosted, 0, progress)) return null;
  if (operation.id === TAKE_ID) {
    if (typeof dishId !== 'string' || !findDish(dishId) || (dishId === 'tea') !== (targetId === 'tea-corner')) return null;
    if (carrying) {
      if (pending || !carrying.picked || carrying.dishId !== dishId || !paidStops(carrying).includes(targetId)) return null;
      if (stage === 'walking' && (targetId !== 'fridge' || paidStops(carrying).length !== 2)) return null;
    } else if (!pending || stage !== 'walking') return null;
  } else if (operation.id === MIX_ID) {
    if (typeof dishId !== 'string' || findDish(dishId)?.steps[0] !== 'mix' || (carrying && (!carrying.picked || carrying.dishId !== dishId))) return null;
  } else if (operation.id === ASSEMBLE_ID ? !isAssembly(dishId, carrying) : operation.id === CHOP_ID ? !isChopping(dishId, carrying) : dishId !== null) return null;
  if (mode === 'passive' && boostTicks > 0) return null;
  // Which guest it is for is checked once the guests are read.
  const guestId = pending ? (value as Record<string, unknown>).guestId : undefined;
  if (HANDLESS_WORK.includes(operation.id) && mode !== 'passive') return null;
  if (pending ? typeof guestId !== 'string' || ![WARN_ID, TAKE_ID].includes(operation.id) : operation.id === WARN_ID) return null;
  if (stage === 'walking') {
    if (walk?.targetId !== targetId || mode !== 'passive' || progress > 0) return null;
  } else if (stage !== 'working' || walk || !isAnchor(targetId, cell)) {
    return null;
  }
  return { operationId: operation.id, targetId, stage, mode, progress, boostTicks, boosted, dishId: dishId as string | null, ...(pending && { guestId: guestId as string }), ...(preps && { portions: portions as number }) };
}

/** D11: one hall job behind a task, never the same one again. Who may have it is checked later. */
function readQueued(value: unknown, task: TaskState | null): QueuedTask | null {
  if (!isRecord(value, ['operationId', 'targetId'])) return null;
  const { operationId, targetId } = value;
  if (typeof operationId !== 'string' || !(HALL_WORK.includes(operationId) || KITCHEN_WORK.includes(operationId)) || typeof targetId !== 'string'
    || !findOperation(operationId)!.stationIds.includes(targetId) || (operationId === task?.operationId && targetId === task.targetId)) return null;
  return { operationId, targetId };
}

/** Steps done after the heat include it; the others were counter work. */
const counterSteps = ({ steps }: Dish, stepsDone: number) => steps.slice(0, stepsDone).filter(step => step !== 'heat').length;

/** Ingredients of this recipe that have a substitute, none more often than the recipe holds it. */
function readSwapped(value: unknown, dish: Dish): IngredientId[] | null {
  if (!Array.isArray(value)) return null;
  const left = dish.ingredients.filter(id => substitutes.some(swap => swap.ingredient === id));
  const swapped: IngredientId[] = [];
  for (const id of value) {
    const index = left.indexOf(id as IngredientId);
    if (index < 0) return null;
    swapped.push(...left.splice(index, 1));
  }
  return swapped;
}

function readFood(value: unknown, tick: number): Food | null {
  const picked = typeof value === 'object' && value !== null && Object.hasOwn(value, 'picked');
  const hired = typeof value === 'object' && value !== null && Object.hasOwn(value, 'byStaff');
  const prepared = typeof value === 'object' && value !== null && Object.hasOwn(value, 'fromPrep');
  const swaps = typeof value === 'object' && value !== null && Object.hasOwn(value, 'swapped');
  if (!isRecord(value, ['dishId', 'stepsDone', 'boosted', 'worked', 'doneness', 'platedTick', 'costMinor', ...(hired ? ['byStaff'] as const : []), ...(prepared ? ['fromPrep'] as const : []), ...(swaps ? ['swapped'] as const : []), ...(picked ? ['picked'] as const : [])])) return null;
  if (picked && ((value as Record<string, unknown>).picked !== true || value.stepsDone !== 0 || hired || prepared)) return null;
  if (hired && (value as Record<string, unknown>).byStaff !== true) return null;
  const { dishId, stepsDone, boosted, worked, doneness, platedTick, costMinor } = value;
  if (!isInteger(costMinor, 0)) return null;
  const dish = typeof dishId === 'string' ? findDish(dishId) : undefined;
  if (!dish || !isInteger(stepsDone, 0, dish.steps.length) || !isInteger(worked, 0) || !isInteger(boosted, 0, worked)) return null;
  if (prepared && ((value as Record<string, unknown>).fromPrep !== true || dish.steps[0] !== CHOP_ID || stepsDone < 1)) return null;
  if ((worked > 0) !== (counterSteps(dish, stepsDone) > 0)) return null;
  const heat = dish.steps.indexOf('heat');
  const heated = heat >= 0 && stepsDone > heat;
  if (heated ? !isInteger(doneness, 40, 100) : doneness !== null) return null;
  if (stepsDone === dish.steps.length ? !isInteger(platedTick, 0, tick) : platedTick !== null) return null;
  const swapped = swaps ? readSwapped((value as Record<string, unknown>).swapped, dish) : null;
  if (swaps && !swapped?.length) return null;
  return { dishId: dish.id, stepsDone, boosted, worked, doneness: doneness as number | null, platedTick: platedTick as number | null, costMinor, ...(hired && { byStaff: true as const }), ...(prepared && { fromPrep: true as const }), ...(swapped && { swapped }), ...(picked && { picked: true as const }) };
}

function readHero(value: unknown, tick: number, owned: readonly string[], room: Room): CharacterState | null {
  const has = (key: 'queued' | 'load' | 'stops') => typeof value === 'object' && value !== null && Object.hasOwn(value, key);
  const queues = has('queued'), loaded = has('load'), stopping = has('stops');
  if (!isRecord(value, ['id', 'cell', 'walk', 'task', 'carrying', ...(queues ? ['queued'] as const : []), ...(loaded ? ['load'] as const : []), ...(stopping ? ['stops'] as const : [])]) || !isHeroId(value.id)) return null;
  const cell = readCell(value.cell, room);
  if (!cell) return null;
  const walk = value.walk === null ? null : readWalk(value.walk, cell, tick, room);
  if (value.walk !== null && !walk) return null;
  // Only Lev runs an errand, and in place of any task.
  if (walk?.errand && (value.id !== 'hero-1' || value.task !== null)) return null;
  let carrying: Food | null = null;
  if (value.carrying !== null) {
    carrying = readFood(value.carrying, tick);
    if (!carrying || (carrying.stepsDone === 0 && !carrying.picked)) return null;
  }
  const task = value.task === null ? null : readTask(value.task, cell, walk, carrying, owned);
  // A job lined up behind clearing outlasts the last table, until the ware is down.
  if ((value.task !== null && !task) || (queues && !task && !(value.id === 'hero-2' && loaded))) return null;
  const hero: CharacterState = { id: value.id, cell, walk, task, carrying };
  if (queues) {
    const queued = readQueued((value as Record<string, unknown>).queued, task);
    if (!queued) return null;
    hero.queued = queued;
  }
  if (loaded) {
    const load = readLoad((value as Record<string, unknown>).load, hero);
    if (!load) return null;
    hero.load = load;
  }
  if (stopping) {
    const stops = readStops((value as Record<string, unknown>).stops, hero);
    if (!stops) return null;
    hero.stops = stops;
  }
  return roundSize(hero) > HANDS_LOAD ? null : hero;
}

function readHeroes(value: unknown, tick: number, owned: readonly string[], room: Room): CharacterState[] | null {
  if (!Array.isArray(value) || value.length !== heroIds.length) return null;
  // Array.from visits the holes of a sparse array, which then fail like any other bad entry.
  const heroes = Array.from(value, (item) => readHero(item, tick, owned, room)).filter((hero) => hero !== null);
  // Two heroes that include both IDs cannot hold a duplicate.
  return heroIds.every((id) => heroes.some((hero) => hero.id === id)) ? heroes : null;
}

/** A target has one owner among heroes and workers, whether by walk or by task (Q06). */
function oneOwnerEach(holders: readonly (CharacterState | WorkerState)[]): boolean {
  const targets = holders.flatMap(({ walk, task }) => [...new Set([walk?.targetId ?? [], task?.targetId ?? []].flat())]);
  // The cells at a table, the pass and the rack are held one by one.
  const exclusive = targets.filter(target => !isTable(target) && !isShared(target));
  // Two may walk to a table, but only one of them clears it. A waiter's errand is only a walk:
  // he looks again on arrival, so Mira may be warning the same guest.
  const tasked = holders.flatMap(({ task }) => task && task.operationId !== 'order' && task.operationId !== 'deliver' ? [task.targetId] : []);
  return new Set(exclusive).size === exclusive.length && new Set(tasked).size === tasked.length;
}

/** Where each step of a cook's can be done. */
const cookStations: Partial<Record<WorkerOperation, readonly string[]>> = {
  chop: ['cutting-board'], mix: ['counter'], assemble: ['counter'], heat: STOVE_SLOTS, pass: ['pass'],
};

/** Whether this is the step a new dish begins with here: its first, or the next of a prepared portion. */
function isNewStep(operationId: WorkerOperation, dishId: string): boolean {
  const steps = findDish(dishId)?.steps;
  if (!steps) return false;
  const next = steps[0] === 'chop' && operationId !== CHOP_ID ? steps[1] : steps[0];
  return operationId === (next === 'plate' ? ASSEMBLE_ID : next);
}

/** Whether this is where the food in a cook's hands goes. */
function isNextPlace(operationId: WorkerOperation, food: Food): boolean {
  const next = nextStep(food);
  return operationId === (next === null ? 'pass' : next === 'plate' ? ASSEMBLE_ID : next);
}

/** A cook's task: a step of a recipe at its station, a pan he watches, or the way to the pass. */
function readCookTask(value: unknown, cell: Cell, walk: Walk | null, carrying: Food | null, owned: readonly string[]): WorkerTask | null {
  const begins = typeof value === 'object' && value !== null && Object.hasOwn(value, 'dishId');
  if (!isRecord(value, ['operationId', 'targetId', 'stage', 'progress', ...(begins ? ['dishId'] as const : [])])) return null;
  const { targetId, stage, progress } = value;
  const operationId = value.operationId as WorkerOperation;
  const dishId = begins ? (value as Record<string, unknown>).dishId : undefined;
  if (typeof targetId !== 'string' || !Object.hasOwn(cookStations, operationId) || !cookStations[operationId]!.includes(targetId)) return null;
  // The pan is his with nothing in his hands and no dish still to begin.
  const watching = operationId === 'heat' && stage === 'working';
  if (watching ? carrying !== null || begins : carrying ? begins || !isNextPlace(operationId, carrying) : !(typeof dishId === 'string' && isNewStep(operationId, dishId))) return null;
  const timed = operationId === CHOP_ID || operationId === MIX_ID || operationId === ASSEMBLE_ID;
  if (!isInteger(progress, 0, timed && stage === 'working' ? workOf(operationId, owned) - 1 : 0)) return null;
  if (stage === 'walking') {
    if (walk?.targetId !== targetId) return null;
  } else if (stage !== 'working' || operationId === 'pass' || walk || !isAnchor(targetId, cell)) return null;
  return { operationId, targetId, stage, progress, ...(begins && { dishId: dishId as string }) };
}

/**
 * A worker stands, is on the way to his task, or at work on it. He has a task only on a shift that
 * is running. Only then are a cook's or a waiter's hands full of food, or the helper's of dirty ware.
 */
function readWorker(value: unknown, phase: Phase, tick: number, owned: readonly string[], room: Room): WorkerState | null {
  const loaded = typeof value === 'object' && value !== null && Object.hasOwn(value, 'load');
  if (!isRecord(value, ['id', 'works', 'xp', 'level', 'jobs', 'cell', 'walk', 'task', 'carrying', ...(loaded ? ['load'] as const : [])])) return null;
  const { id, works } = value;
  const worker = typeof id === 'string' ? findWorker(id) : undefined;
  const cell = readCell(value.cell, room);
  if (!worker || typeof works !== 'boolean' || !cell) return null;
  if (!isInteger(value.xp, 0) || !Array.isArray(value.jobs) || value.jobs.length !== worker.jobs.length || new Set(value.jobs).size !== worker.jobs.length || value.jobs.some(job => !worker.jobs.includes(job))) return null;
  const xp = value.xp, level = value.level, jobs = value.jobs as WorkerJob[];
  if (level !== workerLevel(xp)) return null;
  const porter = worker.jobs.includes('carry');
  let load: WareKind[] | undefined;
  if (loaded) {
    const read = readPiecesHeld((value as Record<string, unknown>).load);
    if (!read || !porter) return null;
    load = read;
  }
  const hands = load && { load };
  const cooks = worker.jobs.includes('cook');
  const shift = works && (phase === 'service' || phase === 'closing');
  let carrying: Food | null = null;
  if (value.carrying !== null) {
    carrying = readFood(value.carrying, tick);
    if (!shift || !carrying || (cooks ? !carrying.byStaff || carrying.stepsDone === 0 : !worker.jobs.includes('order') || !isPlated(carrying))) return null;
  }
  const inKitchen = (step: Cell) => !worker.zone || inZone(worker.zone, step);
  if (!inKitchen(cell)) return null;
  const walk = value.walk === null ? null : readWalk(value.walk, cell, tick, room);
  if ((value.walk !== null && !walk) || walk?.errand || (walk && !walk.path.every(inKitchen))) return null;
  // Without a task he only steps aside for somebody, which can also happen in the morning.
  if (load && !shift) return null;
  if (value.task === null) return !walk || (walk.targetId === null && works && (shift || phase === 'morning')) ? { id: worker.id, works, xp, level, jobs, cell, walk, task: null, carrying, ...hands } : null;
  if (!shift) return null;
  if (worker.jobs.includes('order')) {
    if (!isRecord(value.task, ['operationId', 'targetId', 'stage', 'progress'])) return null;
    const { operationId, targetId, stage, progress } = value.task;
    if (typeof targetId !== 'string' || stage !== 'walking' || progress !== 0 || walk?.targetId !== targetId) return null;
    if (operationId === 'order' ? carrying !== null || !Object.hasOwn(room.layout.guestCells.seats, targetId)
      : operationId === 'deliver' ? !carrying || !Object.hasOwn(room.layout.guestCells.seats, targetId)
      : operationId === 'pickup' ? carrying !== null || targetId !== 'pass'
      : operationId === 'return' ? !carrying || targetId !== 'pass' : true) return null;
    return { id: worker.id, works, xp, level, jobs, cell, walk, task: { operationId: operationId as WorkerOperation, targetId, stage, progress }, carrying };
  }
  if (cooks) {
    const task = readCookTask(value.task, cell, walk, carrying, owned);
    return task && { id: worker.id, works, xp, level, jobs, cell, walk, task, carrying };
  }
  if (worker.id === 'assistant-1' && isRecord(value.task, ['operationId', 'targetId', 'stage', 'progress', 'dishId']) && value.task.operationId === CHOP_ID) {
    const task = readCookTask(value.task, cell, walk, null, owned);
    return task && { id: worker.id, works, xp, level, jobs, cell, walk, task, carrying };
  }
  if (!isRecord(value.task, ['operationId', 'targetId', 'stage', 'progress'])) return null;
  const { targetId, stage, progress } = value.task;
  // The helper's trips to the rack and the sink are walks, and his hands tell which he can be on.
  if (value.task.operationId === 'shelve' || value.task.operationId === 'fetch' || value.task.operationId === 'drop') {
    const operationId = value.task.operationId, station = operationId === 'drop' ? 'sink' : 'rack';
    if (!porter || targetId !== station || !!load !== (operationId !== 'fetch')
      || stage !== 'walking' || progress !== 0 || walk?.targetId !== targetId) return null;
    return { id: worker.id, works, xp, level, jobs, cell, walk, task: { operationId, targetId: station, stage, progress }, carrying, ...hands };
  }
  const operationId = value.task.operationId as 'clear' | 'wash' | 'stack';
  if (!((operationId === 'stack' && worker.id === 'assistant-1') || (operationId !== 'stack' && worker.jobs.includes(operationId))) || typeof targetId !== 'string' || !findOperation(operationId)!.stationIds.includes(targetId)
    || !isInteger(progress, 0, workOf(operationId, owned) - 1)) return null;
  // With ware in his hands he only clears further tables, and only while there is room.
  if (load && (operationId !== 'clear' || load.length >= HANDS_LOAD)) return null;
  if (stage === 'walking') {
    if (walk?.targetId !== targetId || progress > 0) return null;
  } else if (stage !== 'working' || value.walk !== null || !isAnchor(targetId, cell)) return null;
  const task: WorkerTask = { operationId, targetId, stage, progress };
  return { id: worker.id, works, xp, level, jobs, cell, walk, task, carrying, ...hands };
}

function readStaff(value: unknown, phase: Phase, tick: number, owned: readonly string[], room: Room): WorkerState[] | null {
  if (!Array.isArray(value)) return null;
  const staff = Array.from(value, item => readWorker(item, phase, tick, owned, room)).filter(worker => worker !== null);
  return staff.length === value.length && new Set(staff.map(({ id }) => id)).size === staff.length ? staff : null;
}

/** Lessons beyond what a cook came knowing: each a dish once, and only with the skill that hires him. */
function readTraining(value: unknown, owned: readonly string[]): GameState['training'] | null {
  if (!isRecord(value, ['taught', 'learning']) || !Array.isArray(value.taught)) return null;
  const { taught, learning } = value;
  const known = [...cookDishes({ training: { taught: [], learning: null } }), ...taught];
  if (new Set(known).size !== known.length || !taught.every(id => typeof id === 'string' && findDish(id))) return null;
  if (learning !== null && !(typeof learning === 'string' && findDish(learning) && !known.includes(learning))) return null;
  if ((taught.length || learning) && !owned.includes('F10')) return null;
  return { taught: [...taught] as string[], learning };
}

/** A cook makes no dish he does not know, and a pan of his stays with him, as his watch stays with its pan. */
function cooksAddUp(state: GameState): boolean {
  const known = cookDishes(state);
  const food = [...state.pass, state.aside, ...[...state.characters, ...state.staff].map(({ carrying }) => carrying),
    ...STOVE_SLOTS.map(slot => state.stations[slot]?.food)];
  if (food.some(item => item?.fromPrep) && !state.items.includes(CONTAINERS_ID)) return false;
  if (food.some(item => item?.byStaff && !known.includes(item.dishId))) return false;
  if (state.staff.some(({ id, task }) => findWorker(id)!.jobs.includes('cook') && task?.dishId !== undefined && !known.includes(task.dishId))) return false;
  return STOVE_SLOTS.every(slot => !!state.stations[slot]?.food.byStaff
    === state.staff.some(({ task }) => task?.operationId === 'heat' && task.stage === 'working' && task.targetId === slot));
}

/** Whether a hero stands in their own zone and is on the way to, and at work on, nothing outside it. */
function atHome({ id, cell, walk, task }: CharacterState): boolean {
  return inHomeZone(id, cell)
    && (!walk || (walk.path.every(step => inHomeZone(id, step)) && (walk.targetId === null || worksAt(id, walk.targetId))))
    && (!task || worksAt(id, task.targetId));
}

/** Food in the hall that would still have to be cooked or plated, which nobody there can do. */
const holdsKitchenWork = ({ id, carrying }: CharacterState) => heroRoles[id].zone === 'dining' && carrying !== null && !isPlated(carrying);

/** A pan went on at a tick already played, with a food whose next step is the stove. */
function readPan(value: unknown, tick: number): Pan | null {
  if (!isRecord(value, ['food', 'startTick'])) return null;
  const food = readFood(value.food, tick);
  return food && !food.picked && nextStep(food) === 'heat' && isInteger(value.startTick, 0, tick) ? { food, startTick: value.startTick } : null;
}

function readStations(value: unknown, tick: number): Stations | null {
  if (!isRecord(value, STOVE_SLOTS)) return null;
  const stations: Stations = { stove: null, stove2: null };
  for (const slot of STOVE_SLOTS) {
    if (value[slot] === null) continue;
    const pan = readPan(value[slot], tick);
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
/** `waiting`: in service, somebody due who cannot come in yet is still among them. */
function readArrivals(value: unknown, day: number, tick: number, waiting: boolean): Arrival[] | null {
  if (!Array.isArray(value) || value.length > (day === 1 ? 8 : 1000)) return null;
  const arrivals = value.map(item => readArrival(item, day));
  if (arrivals.some((item, i) => !item || (!waiting && item.tick <= tick) || (i > 0 && item.tick <= arrivals[i - 1]!.tick))) return null;
  return arrivals as Arrival[];
}
type GuestPhase = Guest['phase'];
/** Which guest phases hold a table. */
const seatedPhases: Record<GuestPhase, boolean> = {
  queue: false, 'to-table': true, ordering: true, 'waiting-food': true, eating: true, 'to-desk': false, paying: false, leaving: false,
};
/** A guest in one of these has exactly one order; no other guest has any. */
const hasOrder = (phase: GuestPhase) => phase === 'waiting-food' || phase === 'eating' || phase === 'to-desk' || phase === 'paying';

function readGuests(value: unknown, day: number, tick: number, room: Room): Guest[] | null {
  if (!Array.isArray(value) || value.length > (day === 1 ? 8 : 1000)) return null;
  const keys = ['id', 'tick', 'type', 'budgetMinor', 'returnsDishes', 'patience', 'phase', 'tableId', 'cell', 'path', 'stepTicks', 'sinceTick', 'quality', 'ware', 'substituted', 'greeted', 'warned'] as const;
  const guests: Guest[] = [];
  for (const item of value) {
    if (!isRecord(item, keys)) return null;
    const { substituted, greeted, warned } = item;
    if (typeof substituted !== 'boolean' || typeof greeted !== 'boolean' || typeof warned !== 'boolean') return null;
    const arrival = readArrival({ id: item.id, tick: item.tick, type: item.type, budgetMinor: item.budgetMinor, returnsDishes: item.returnsDishes, patience: item.patience }, day,
      // A greeting, chairs and a warning raise it above the type's own.
      30 * PATIENCE_CAP);
    const cell = readCell(item.cell, room, true);
    if (!arrival || arrival.tick > tick || !cell || !isInteger(item.stepTicks, 0, TICKS_PER_CELL - 1) || !Array.isArray(item.path) || item.path.length > maxPathLength(room)) return null;
    if (typeof item.phase !== 'string' || !Object.hasOwn(seatedPhases, item.phase)) return null;
    const phase = item.phase as GuestPhase;
    const seated = seatedPhases[phase];
    const tableId = item.tableId;
    if (seated ? typeof tableId !== 'string' || !Object.hasOwn(room.layout.guestCells.seats, tableId) : tableId !== null) return null;
    const sinceTick = item.sinceTick;
    const timed = phase === 'waiting-food' || phase === 'eating' || phase === 'paying';
    if (!isInteger(sinceTick, 0, timed ? tick : 0)) return null;
    // Only a guest who was served has a quality.
    const quality = item.quality;
    const served = phase === 'eating' || phase === 'to-desk' || phase === 'paying' || phase === 'leaving';
    if (quality !== null && (!served || !isInteger(quality, 0, 100))) return null;
    const ware = item.ware;
    if (ware !== null && ware !== 'plate' && ware !== 'cup') return null;
    const path: Cell[] = [];
    for (const part of item.path) {
      const next = readCell(part, room, true), prev = path.at(-1) ?? cell;
      if (!next || Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y) !== 1) return null;
      path.push(next);
    }
    const still = phase === 'ordering' || phase === 'waiting-food' || phase === 'eating' || phase === 'paying';
    if ((!path.length && item.stepTicks !== 0) || (still && path.length)) return null;
    const { seats, desk, deskNext, door } = room.layout.guestCells;
    const targets = seated ? [seats[tableId as string]!] : phase === 'to-desk' ? [desk, ...deskNext] : phase === 'paying' ? [desk] : phase === 'leaving' ? [door] : null;
    const end = path.at(-1) ?? cell;
    if (targets && !targets.some(target => target.x === end.x && target.y === end.y)) return null;
    // A guest is only on their own chair, or getting up from one: there, or finishing the step onto it.
    const own = seated ? cellKey(seats[tableId as string]!) : null;
    if ([cell, ...path].some((part, i) => isChair(room, part) && (own ? cellKey(part) !== own : i > (item.stepTicks ? 1 : 0)))) return null;
    guests.push({ ...arrival, substituted, greeted, warned, phase, sinceTick, quality: quality as number | null, ware, tableId: tableId as string | null, cell, path, stepTicks: item.stepTicks });
  }
  return guests.filter(g => g.phase === 'queue').length <= room.layout.guestCells.queue.length ? guests : null;
}

function readBatches(value: unknown, day: number): Batch[] | null {
  if (!Array.isArray(value)) return null;
  const result: Batch[] = [];
  for (const item of value) {
    const emergency = typeof item === 'object' && item !== null && Object.hasOwn(item, 'emergency');
    if (!isRecord(item, ['id', 'ingredientId', 'count', 'unitCostMinor', 'expiresDay', ...(emergency ? ['emergency'] as const : [])]) ||
        typeof item.id !== 'string' || !item.id || result.some(batch => batch.id === item.id) ||
        !isInteger(item.count, 0) || !isInteger(item.unitCostMinor, 0)) return null;
    const ingredient = ingredients.find(({ id }) => id === item.ingredientId);
    if (!ingredient) return null;
    // Bought on some night from 0 to today; free supplies and what keeps forever have no date.
    const shelfDays = emergency ? null : ingredient.shelfDays;
    if (shelfDays === null ? item.expiresDay !== null : !isInteger(item.expiresDay, shelfDays, day + shelfDays + freshestDays(ingredient.id))) return null;
    // A free supply is one of the four, once each.
    if (emergency && (item.emergency !== true || item.unitCostMinor !== 0 || item.count > EMERGENCY_PORTIONS
      || !EMERGENCY_INGREDIENTS.some(id => id === item.ingredientId) || result.some(batch => batch.emergency && batch.ingredientId === item.ingredientId))) return null;
    result.push({ id: item.id, ingredientId: ingredient.id, count: item.count, unitCostMinor: item.unitCostMinor, expiresDay: item.expiresDay as number | null, ...(emergency && { emergency: true as const }) });
  }
  return result;
}

/** How much longer than the market's the freshest goods of this kind keep. */
const freshestDays = (ingredientId: IngredientId) => Math.max(...suppliers.filter(({ goods }) => !goods || goods.includes(ingredientId)).map(({ freshDays }) => freshDays));

/**
 * Orders still on their way: from a supplier who takes more than a night, due after today, with what
 * was quoted for that morning. Only one ordered tonight is as far off as its supplier takes.
 */
function readDeliveries(value: unknown, day: number, phase: Phase, stock: readonly Batch[]): Delivery[] | null {
  if (!Array.isArray(value)) return null;
  const ids = new Set(stock.map(({ id }) => id));
  const result: Delivery[] = [];
  for (const item of value) {
    if (!isRecord(item, ['supplierId', 'day', 'batches'])) return null;
    const supplier = suppliers.find(({ id }) => id === item.supplierId);
    if (!supplier?.delayDays || !isInteger(item.day, day + 1, day + supplier.delayDays + (phase === 'night' ? 1 : 0))) return null;
    if (!Array.isArray(item.batches) || !item.batches.length) return null;
    const batches: Batch[] = [];
    for (const batch of item.batches) {
      if (!isRecord(batch, ['id', 'ingredientId', 'count', 'unitCostMinor', 'expiresDay']) || typeof batch.id !== 'string' || !batch.id || ids.has(batch.id)
        || !isInteger(batch.count, 1, MAX_LINE_COUNT) || !isInteger(batch.unitCostMinor, 0)) return null;
      const ingredient = ingredients.find(({ id }) => id === batch.ingredientId);
      if (!ingredient || (supplier.goods && !supplier.goods.includes(ingredient.id))) return null;
      const expiresDay = ingredient.shelfDays === null ? null : item.day - 1 + ingredient.shelfDays + supplier.freshDays;
      if (batch.expiresDay !== expiresDay) return null;
      ids.add(batch.id);
      batches.push({ id: batch.id, ingredientId: ingredient.id, count: batch.count, unitCostMinor: batch.unitCostMinor, expiresDay });
    }
    result.push({ supplierId: supplier.id, day: item.day, batches });
  }
  return result;
}

/** What was cut lately and is still good, no more than the containers hold. */
function readPreps(value: unknown, day: number): Prep[] | null {
  if (!Array.isArray(value)) return null;
  const preps: Prep[] = [];
  for (const item of value) {
    const swaps = typeof item === 'object' && item !== null && Object.hasOwn(item, 'swapped');
    if (!isRecord(item, ['id', 'dishId', 'costsMinor', 'boosted', 'worked', 'lastDay', ...(swaps ? ['swapped'] as const : [])])) return null;
    const { id, dishId, costsMinor, boosted, worked, lastDay } = item;
    if (typeof id !== 'string' || !id || preps.some(prep => prep.id === id)
      || typeof dishId !== 'string' || findDish(dishId)?.steps[0] !== 'chop'
      || !Array.isArray(costsMinor) || !costsMinor.length || costsMinor.length > PREP_PLACES || !Array.from(costsMinor).every(cost => isInteger(cost, 0))
      || !isInteger(worked, 1) || !isInteger(boosted, 0, worked) || !isInteger(lastDay, day, day + prepDays(['F08']))) return null;
    // One list per portion, and at least one of them holds a swap.
    const lists = (item as Record<string, unknown>).swapped;
    const swapped = Array.isArray(lists) && lists.length === costsMinor.length ? Array.from(lists, list => readSwapped(list, findDish(dishId)!)) : null;
    if (swaps && !(swapped?.every(list => list !== null) && swapped.some(list => list!.length))) return null;
    preps.push({ id, dishId, costsMinor: [...costsMinor] as number[], ...(swaps && { swapped: swapped as IngredientId[][] }), boosted, worked, lastDay });
  }
  return preparedPortions(preps) <= PREP_PLACES ? preps : null;
}

/** A dish begun by a task and not yet taken: its prepared portion or its ingredients are still there. */
function canFinish({ task, carrying }: CharacterState | WorkerState, free: Units, preps: Prep[], substitute: boolean): boolean {
  if (!task?.dishId || task.stage !== 'working' || carrying) return true;
  const dish = findDish(task.dishId)!;
  if (task.operationId !== CHOP_ID && dish.steps[0] === 'chop') return preps.some(prep => prep.dishId === dish.id);
  const portions = 'portions' in task ? task.portions ?? 1 : 1;
  for (let i = 0; i < portions; i++) {
    if (!takeRecipe(free, dish.ingredients, substitute)) return false;
  }
  return true;
}

/** Returns a new GameState built from valid data, or null. */
function readState(value: unknown): GameState | null {
  if (!isRecord(value, ['seed', 'rngState', 'tick', 'day', 'phase', 'phaseStartTick', 'activeCharacterId', 'characters', 'staff', 'view', 'stations', 'arrivals', 'guests', 'orders', 'pass', 'aside', 'cashMinor', 'reachedBuildMoney', 'wares', 'rack', 'drainer', 'tableWares', 'batches', 'deliveries', 'ledger', 'tally', 'history', 'items', 'menu', 'stopList', 'reputation', 'reviews', 'growth', 'story', 'newRecipes', 'skills', 'lab', 'book', 'regular', 'criticPraiseDay', 'prices', 'dishwasher', 'fitted', 'soldItems', 'loan', 'mastery', 'preps', 'wroteOff', 'seatingStopped', 'earlyCloseTicks', 'shiftHours', 'devShift', 'breakTick', 'repairTick', 'patchTicks', 'breaks', 'training', 'assistantPrep', 'familyDish', 'works', 'built', 'bistro'])) return null;
  const { seed, rngState, tick, day, phase, phaseStartTick, activeCharacterId, view, characters, cashMinor } = value;
  if (!isView(view)) return null;
  if (!isInteger(seed, 0, 0xffff_ffff) || !isInteger(rngState, 0, 0xffff_ffff)) return null;
  if (!isInteger(tick, 0) || !isInteger(day, 1)) return null;
  if (!isPhase(phase) || !isInteger(phaseStartTick, 0, tick) || tick - phaseStartTick > maxPhaseTicks[phase]) return null;
  // The finished projects make the room that everything else is judged in.
  const { built } = value;
  if (!Array.isArray(built) || new Set(built).size !== built.length
    || !built.every(id => typeof id === 'string' && findProject(id) && day >= findProject(id)!.days + 2)) return null;
  const works = value.works === null ? null : readWorks(value.works, built, day, phase);
  if (value.works !== null && !works) return null;
  const room = roomOf({ built });
  // The knife changes how far a chop can have got; the list itself is checked further down.
  const heroes = readHeroes(characters, tick, Array.isArray(value.items) ? value.items : [], room);
  if (!heroes || !isHeroId(activeCharacterId) || !heroes.every(hero => atHome(hero) && !holdsKitchenWork(hero))) return null;
  // Only the hero in front of the player works by hand.
  if (heroes.some(({ id, task }) => task?.mode === 'manual' && (id !== activeCharacterId || view !== 'focus'))) return null;
  const staff = readStaff(value.staff, phase, tick, Array.isArray(value.items) ? value.items : [], room);
  if (!staff || !oneOwnerEach([...heroes, ...staff])) return null;
  const stations = readStations(value.stations, tick);
  if (!stations) return null;
  const pass = Array.isArray(value.pass) && value.pass.length <= PASS_PLACES ? Array.from(value.pass, item => readFood(item, tick)) : null;
  // Only plated food goes on the pass.
  if (!pass || !pass.every(food => food !== null && nextStep(food) === null) || !isInteger(cashMinor, 0)) return null;
  if (typeof value.reachedBuildMoney !== 'boolean') return null;
  // Only a hero's begun dish that still has to go on the stove is set aside, and closing clears it.
  const aside = value.aside === null ? null : readFood(value.aside, tick);
  if (value.aside !== null && (!aside || (!aside.stepsDone && !aside.picked) || !heatAhead(aside) || aside.byStaff || phase === 'evening' || phase === 'night')) return null;
  const wares = readWares(value.wares);
  const rack = readPieces(value.rack);
  const drainer = readPieces(value.drainer);
  const tableWares = readTableWares(value.tableWares, room);
  const batches = readBatches(value.batches, day);
  const preps = readPreps(value.preps, day);
  const deliveries = batches && readDeliveries(value.deliveries, day, phase, batches);
  if (!deliveries) return null;
  if (!wares || !rack || !drainer || !tableWares || !batches || !preps || typeof value.wroteOff !== 'boolean') return null;
  // A first step takes the ingredients only when it finishes, so they must still be there.
  // The assistant reserves nothing and looks again on every tick.
  const substitute = Array.isArray(value.skills) && value.skills.includes(SUBSTITUTES_SKILL);
  // All cooks draw on the same stock, in workInProgress order, including substitutes.
  const free = unitsOf(batches);
  if (![...heroes, ...staff.filter(({ id }) => id !== 'assistant-1')].every(holder => canFinish(holder, free, preps, substitute))) return null;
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
    staff,
    training: { taught: [], learning: null },
    assistantPrep: null,
    familyDish: null,
    stations,
    batches,
    deliveries,
    preps,
    wroteOff: value.wroteOff,
    wares,
    rack,
    drainer,
    dishwasher: null,
    fitted: {},
    works,
    built: [...built] as string[],
    tableWares,
    arrivals: [],
    seatingStopped: false,
    earlyCloseTicks: null,
    shiftHours: 6,
    devShift: null,
    breakTick: null,
    repairTick: null,
    patchTicks: [],
    breaks: 0,
    guests: [],
    orders: [],
    pass: pass as Food[],
    aside,
    cashMinor,
    reachedBuildMoney: value.reachedBuildMoney,
    ledger: { openingMinor: cashMinor, entries: [] },
    loan: null,
    tally: emptyTally(),
    history: [],
    items: [],
    bistro: startBistro(),
    soldItems: [],
    menu: createGameState(0).menu,
    prices: createGameState(0).prices,
    stopList: [],
    reputation: START_REPUTATION,
    reviews: [],
    growth: startGrowth(),
    story: { learned: [], opened: [], hints: false },
    newRecipes: createGameState(0).newRecipes,
    skills: [],
    lab: { sequence: 0, latest: null, book: [] },
    book: startBook(),
    regular: startRegular(),
    criticPraiseDay: null,
    mastery: {},
  };
  const { bistro } = value;
  if (!isRecord(bistro, ['name', 'floor', 'wall']) || typeof bistro.name !== 'string' || !validName(bistro.name) || !knownColours(bistro.floor, bistro.wall)) return null;
  state.bistro = { name: bistro.name, floor: bistro.floor as string, wall: bistro.wall as string };
  const mastery = readCounts(value.mastery, name => findDish(name) !== undefined);
  if (!mastery) return null;
  state.mastery = mastery;
  if (!isRecord(value.prices, allDishes.map(dish => dish.id))) return null;
  for (const dish of allDishes) {
    if (!validPrice(dish.priceMinor, value.prices[dish.id])) return null;
    state.prices[dish.id] = value.prices[dish.id] as number;
  }
  if (!Array.isArray(value.skills) || value.skills.some(id => typeof id !== 'string' || !findSkill(id)) || new Set(value.skills).size !== value.skills.length) return null;
  const owned: string[] = value.skills;
  if (owned.some(id => competingKeystone(id, owned))) return null;
  if (owned.some(id => findSkill(id)!.prerequisites.some(required => !owned.includes(required)))) return null;
  state.skills = [...owned];
  if (!isRecord(value.lab, ['sequence', 'latest', 'book']) || !isInteger(value.lab.sequence, 0) || !Array.isArray(value.lab.book)) return null;
  const labBook: LabBookEntry[] = [];
  for (const entry of value.lab.book) {
    if (!isRecord(entry, ['variantId', 'name']) || typeof entry.variantId !== 'string' || typeof entry.name !== 'string'
      || !variants.some(v => v.id === entry.variantId && v.quality === 'good') || labBook.some(e => e.variantId === entry.variantId)
      || !validLabName(entry.name, labBook)) return null;
    labBook.push({ variantId: entry.variantId, name: entry.name });
  }
  const latest = value.lab.latest;
  if (latest !== null && (!isRecord(latest, ['sequence', 'variantId', 'costMinor']) || latest.sequence !== value.lab.sequence
    || typeof latest.variantId !== 'string' || !variants.some(v => v.id === latest.variantId) || !isInteger(latest.costMinor, 0))) return null;
  if ((value.lab.sequence === 0 && latest !== null) || ((latest !== null || labBook.length > 0) && !owned.includes('J01'))) return null;
  state.lab = { sequence: value.lab.sequence, latest: latest as typeof state.lab.latest, book: labBook };

  // F12's breaks are judged below, once they are read.
  if (owned.map(id => findSkill(id)!).some(skill => skill.comingSoon
    || (skill.unlock !== 'breaks' && !hasHappened(skill, { day, wroteOff: state.wroteOff, breaks: 0, mastery })))) return null;
  // Only F08 keeps a portion two days past the one it was cut on.
  if (preps.some(prep => prep.lastDay > day + prepDays(owned))) return null;
  if (state.staff.some(({ id }) => !owned.includes(findWorker(id)!.requires))) return null;
  if (!owned.includes('D12') && state.staff.some(({ id, jobs }) => jobs.some((job, i) => job !== findWorker(id)!.jobs[i]))) return null;
  const training = readTraining(value.training, owned);
  if (!training) return null;
  state.training = training;
  // Coverage depends on the saved menu, including family dishes.
  if (!Array.isArray(value.items) || value.items.some(id => typeof id !== 'string' || !items.some(item => item.id === id)) || new Set(value.items).size !== value.items.length) return null;
  if (!Array.isArray(value.menu) || !value.menu.length || value.menu.some(id => typeof id !== 'string' || !knownDishes({ day, phase, items: value.items as string[], lab: state.lab }).some(dish => dish.id === id)) || new Set(value.menu).size !== value.menu.length) return null;
  state.items = [...value.items];
  state.menu = [...value.menu];
  const newRecipes = readNewRecipes(value.newRecipes);
  if (!newRecipes) return null;
  state.newRecipes = newRecipes;
  // J02: a chosen dish stays chosen when the menu drops it.
  const { familyDish } = value;
  if (familyDish !== null && !(typeof familyDish === 'string' && findDish(familyDish) && owned.includes(FAMILY_SKILL))) return null;
  state.familyDish = familyDish;
  // D05: the sign hangs only in service, and a day closed early is past its service.
  const { seatingStopped, earlyCloseTicks } = value;
  if (typeof seatingStopped !== 'boolean' || (seatingStopped && !(phase === 'service' && owned.includes('D05')))) return null;
  const shiftHours = SHIFT_HOURS.find(hours => hours === value.shiftHours);
  if (!shiftHours) return null;
  state.shiftHours = shiftHours;
  const devShift = value.devShift === null ? null : DEV_SHIFT_HOURS.find(hours => hours === value.devShift);
  if (devShift === undefined) return null;
  state.devShift = devShift;
  // At night the choice is already for tomorrow, and from the evening a cook paid short is off the
  // shift: either may be shorter than the day just closed.
  const played = phase === 'night' || phase === 'evening' ? maxPhaseTicks.service : serviceTicks(state);
  if (earlyCloseTicks !== null && !(isInteger(earlyCloseTicks, 0, played - 1)
    // D05 given back at night leaves the day it closed on record.
    && (((phase === 'closing' || phase === 'evening') && owned.includes('D05')) || phase === 'night'))) return null;
  state.seatingStopped = seatingStopped;
  state.earlyCloseTicks = earlyCloseTicks;
  // F11: at most one break a shift, none before the day is open, and F12 only after three of them.
  // The count outlives F11 being given back.
  const { breakTick, breaks } = value;
  if (!isInteger(breaks, 0, day) || (owned.includes('F12') && breaks < BREAKS_NEEDED)) return null;
  if (breakTick !== null && !(isInteger(breakTick, 0, tick) && breaks > 0 && phase !== 'morning')) return null;
  state.breaks = breaks;
  state.breakTick = breakTick;
  if (breakLeftTicks(state) && heroes.some(({ id, task, walk }) => id === 'hero-1' && (task || walk?.targetId))) return null;
  if (!owned.includes('F01') && heroes.some(hero => hero.task && hero.task.boostTicks > findOperation(hero.task.operationId)!.boostTicks)) return null;
  if (!isRecord(value.book, ['visits', 'facts', 'orders', 'totals']) || typeof value.book.visits !== 'object' || value.book.visits === null || Array.isArray(value.book.visits) || typeof value.book.facts !== 'object' || value.book.facts === null || Array.isArray(value.book.facts)) return null;
  for (const [id, count] of Object.entries(value.book.visits)) {
    if (!guestTypes.some(type => type.id === id) || !isInteger(count, 1)) return null;
    state.book.visits[id as keyof typeof state.book.visits] = count;
  }
  for (const [id, fact] of Object.entries(value.book.facts)) {
    if (!factIds.includes(id) || !isRecord(fact, ['count', 'day']) || !isInteger(fact.count, 1) || !isInteger(fact.day, 1, day)) return null;
    state.book.facts[id] = { count: fact.count, day: fact.day };
  }
  if (!Array.isArray(value.book.orders)) return null;
  for (const visit of value.book.orders) {
    if (!isRecord(visit, ['id', 'type', 'day', 'dishId', 'priceMinor', 'budgetMinor', 'orderedTick', 'servedTick']) ||
        typeof visit.id !== 'string' || !guestTypes.some(type => type.id === visit.type) || !isInteger(visit.day, Math.max(1, day - BOOK_DAYS + 1), day) ||
        typeof visit.dishId !== 'string' || !findDish(visit.dishId) || !isInteger(visit.priceMinor, 0) ||
        !isInteger(visit.budgetMinor, 0) || !isInteger(visit.orderedTick, 0, tick) ||
        !(visit.servedTick === null || isInteger(visit.servedTick, visit.orderedTick as number, tick)) ||
        state.book.orders.some(item => item.id === visit.id)) return null;
    state.book.orders.push(visit as unknown as typeof state.book.orders[number]);
  }
  const totals = readTotals(value.book.totals, state.book.orders);
  // What the book holds is kept when D01 is given back, so none of it is rewarded twice.
  if (!totals) return null;
  state.book.totals = totals;
  const regular = readRegular(value.regular, day);
  if (!regular) return null;
  state.regular = regular;
  if (value.criticPraiseDay !== null && !isInteger(value.criticPraiseDay, DISTRICT_FROM_DAY, day)) return null;
  state.criticPraiseDay = value.criticPraiseDay;
  if (value.assistantPrep !== null) {
    if (!isRecord(value.assistantPrep, ['dishId', 'count']) || typeof value.assistantPrep.dishId !== 'string' || findDish(value.assistantPrep.dishId)?.steps[0] !== 'chop' || !isInteger(value.assistantPrep.count, 1, PREP_PLACES)) return null;
    state.assistantPrep = { dishId: value.assistantPrep.dishId, count: value.assistantPrep.count };
  }
  // What is kept, and what is being cut for keeping, fits the containers that are there.
  const cutting = state.characters.reduce((sum, { task }) => sum + (state.items.includes(CONTAINERS_ID) ? task?.portions ?? 0 : 0), 0);
  if ((preps.length && !state.items.includes(CONTAINERS_ID)) || preparedPortions(preps) + cutting > PREP_PLACES) return null;
  const sold = value.soldItems;
  if (!Array.isArray(sold) || sold.some(id => !items.some(item => item.id === id)) || new Set(sold).size !== sold.length) return null;
  state.soldItems = [...sold];
  const fitted = readFitted(value.fitted, state.skills, state.items);
  if (!fitted) return null;
  state.fitted = fitted;
  if (value.dishwasher !== null) {
    const batch = value.dishwasher;
    // Without what skills hasten: a batch may have started before one was learned or given back.
    const { load, ticks } = dishwasherBatch(fitted);
    if (!isRecord(batch, ['plate', 'cup', 'remaining']) || !isInteger(batch.plate, 0, load) || !isInteger(batch.cup, 0, WARE_SUPPLY.cup)
      || batch.plate + batch.cup < 1 || batch.plate + batch.cup > load || !isInteger(batch.remaining, 0, ticks)
      || !state.items.includes('dishwasher')) return null;
    state.dishwasher = { plate: batch.plate, cup: batch.cup, remaining: batch.remaining };
  }
  // Only what is in the room holds a pan or is walked to.
  if (STOVE_SLOTS.some(slot => !isInstalled(state, slot) && (state.stations[slot] || state.characters.some(({ walk }) => walk?.targetId === slot)))) return null;
  if (!Array.isArray(value.stopList) || value.stopList.some(id => typeof id !== 'string' || !state.menu.includes(id)) || new Set(value.stopList).size !== value.stopList.length) return null;
  state.stopList = [...value.stopList];
  const arrivals = readArrivals(value.arrivals, day, tick, phase === 'service');
  const guests = readGuests(value.guests, day, tick, room);
  if (!arrivals || !guests) return null;
  const ids = [...arrivals, ...guests].map(item => item.id);
  const tables = guests.flatMap(guest => guest.tableId ? [guest.tableId] : []);
  if (new Set(ids).size !== ids.length || new Set(tables).size !== tables.length) return null;
  // Nobody sits where the weather has closed.
  const closed = closedTables(state);
  if (tables.some(table => closed.includes(table))) return null;
  state.arrivals = arrivals;
  state.guests = guests;
  // Evening and night have nobody on their feet, and a worker hired then may find a hero on his starting cell.
  if (isTimedPhase(phase) && !standApart(state)) return null;
  const reviews = readReviews(value.reviews, day);
  // Only somebody who is leaving or gone has judged the visit.
  const inside = new Set([...state.arrivals, ...state.guests.filter(guest => guest.phase !== 'leaving')].map(({ id }) => id));
  if (!isInteger(value.reputation, 0, 10_000) || !reviews || reviews.some(review => inside.has(review.guestId))) return null;
  state.reputation = value.reputation;
  state.reviews = reviews;
  const growth = readGrowth(value.growth);
  const story = readStory(value.story);
  if (!growth || !story) return null;
  state.growth = growth;
  state.story = story;
  // Each order is a guest's, so there are never more of them than guests.
  if (!Array.isArray(value.orders) || value.orders.length > state.guests.length) return null;
  for (const item of value.orders) {
    const tipped = typeof item === 'object' && item !== null && Object.hasOwn(item, 'tipMinor');
    if (!isRecord(item, ['id', 'guestId', 'dishId', 'priceMinor', ...(tipped ? ['tipMinor'] as const : [])]) || typeof item.id !== 'string' ||
        typeof item.guestId !== 'string' || item.id !== item.guestId || typeof item.dishId !== 'string' || !findDish(item.dishId) ||
        !isInteger(item.priceMinor, 0) || !state.guests.some(g => g.id === item.guestId && hasOrder(g.phase)) ||
        state.orders.some(o => o.id === item.id || o.guestId === item.guestId)) return null;
    const tip = tipped ? (item as Record<string, unknown>).tipMinor : 0;
    const prepAllowed = state.items.includes(CONTAINERS_ID) && findDish(item.dishId)!.steps[0] === CHOP_ID;
    const guestType = state.guests.find(g => g.id === item.guestId)!.type;
    const choiceTips = [0, ...state.skills.includes('J03') ? [TRADITION_TIP.minor] : [], ...state.skills.includes('J04') ? [FUTURE_TIP.minor] : [],
      ...state.skills.includes('J05') && REGULAR_PLACE.guests.includes(guestType) ? [REGULAR_PLACE.tipMinor] : []];
    const validTip = choiceTips.some(extra => tip === extra || (prepAllowed && tip === PREP_TIP.minor + extra));
    if (!validTip || (tipped && (tip === 0 || state.guests.some(g => g.id === item.guestId && g.phase === 'waiting-food')))) return null;
    state.orders.push({ id: item.id, guestId: item.guestId, dishId: item.dishId, priceMinor: item.priceMinor, ...(tipped && { tipMinor: tip as number }) });
  }
  if (state.guests.some(g => hasOrder(g.phase) && !state.orders.some(o => o.guestId === g.id))) return null;
  // A warning is only on its way to the guest still waiting for food at that table.
  if (state.characters.some(({ task }) => task?.guestId !== undefined && (task.operationId === TAKE_ID
    ? !state.orders.some(order => order.guestId === task.guestId && order.dishId === task.dishId && state.guests.some(g => g.id === task.guestId && g.phase === 'waiting-food'))
    : !(state.skills.includes('D04') && state.guests.some(g => g.id === task.guestId && g.tableId === task.targetId && canWarn(g)))))) return null;
  if (state.characters.some(({ id, queued }) => queued && !(state.skills.includes(queueRules[id].skill)
    && queueRules[id].work.includes(queued.operationId) && (queued.operationId !== 'board' || state.items.includes('chalkboard'))
    && (queued.operationId !== 'clear' || Object.hasOwn(state.tableWares, queued.targetId))))) return null;
  const ledger = readLedger(value.ledger, day, cashMinor, state.orders.map(order => order.id));
  if (!ledger) return null;
  state.ledger = ledger;
  // T36: a repair is today's, and its payment is in the ledger.
  const { repairTick } = value;
  if (repairTick !== null && !isInteger(repairTick, 0, state.tick)) return null;
  const fullRepair = ledger.entries.filter(({ kind, entityId }) => kind === 'repair' && entityId === String(day));
  if ((repairTick !== null) !== (fullRepair.length === 1)) return null;
  if (!Array.isArray(value.patchTicks) || value.patchTicks.some((t, i, all) => !isInteger(t, 0, state.tick) || (i > 0 && t - all[i - 1] < 2 * TICKS_PER_GAME_HOUR) || (repairTick !== null && t > repairTick))) return null;
  const patches = ledger.entries.filter(({ kind, entityId }) => kind === 'repair' && entityId.startsWith(`${day}:patch:`));
  if (patches.length !== value.patchTicks.length || patches.some((entry, i) => entry.entityId !== `${day}:patch:${i + 1}`) || (patches.length && !state.skills.includes('D10'))) return null;
  const fault = breakdownOf(state.seed, day, [...state.items, ...state.soldItems]);
  if ((patches.length || fullRepair.length) && (!fault || patches.some(entry => entry.amountMinor !== temporaryFixOf(fault).costMinor) || fullRepair.some(entry => entry.amountMinor !== fault.repairMinor))) return null;
  state.patchTicks = [...value.patchTicks];
  state.repairTick = repairTick;
  if (value.loan !== null) {
    const loan = readLoan(value.loan, day);
    if (!loan) return null;
    state.loan = loan;
  }
  // A loan taken tonight is the one that is kept.
  if (state.ledger.entries.some(({ kind }) => kind === 'loan') && state.loan?.borrowedDay !== day) return null;
  const tally = readTally(value.tally);
  const history = readHistory(value.history, day);
  // The evening begins only once the house is empty.
  if (!tally || !history || ((phase === 'evening' || phase === 'night') && (state.arrivals.length || state.guests.length || state.orders.length))) return null;
  state.tally = tally;
  state.history = history;
  // Free supplies are gone by the evening, and until then their two dishes stay on the menu.
  if (holdsSupplies(state.batches) && (phase === 'evening' || EMERGENCY_DISHES.some(id => !state.menu.includes(id)))) return null;
  return waresAddUp(state) && cooksAddUp(state) && onlySavedDishes(state) ? state : null;
}

/**
 * A variation the family book does not hold is no dish of this game: nothing may name it, apart from
 * its price and the trial that made it. An ID stands in the data as a whole string.
 */
function onlySavedDishes({ lab, prices: _, ...rest }: GameState): boolean {
  const saved = JSON.stringify(rest);
  return labDishes.every(({ id }) => lab.book.some(entry => entry.variantId === id) || !saved.includes(`"${id}"`));
}

/** D09: one known modification per station, each made for it, on equipment that is owned. */
function readFitted(value: unknown, skills: readonly string[], owned: readonly string[]): Fitted | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const fitted: Partial<Record<ModStation, string>> = {};
  for (const [station, id] of Object.entries(value) as [ModStation, unknown][]) {
    const part = typeof id === 'string' ? findModification(id) : undefined;
    if (!part || !part.stations.includes(station) || !skills.includes(MODIFY_SKILL) || !stationOwned(owned, station)) return null;
    fitted[station] = part.id;
  }
  return fitted;
}

/** A project that is bought and not open yet, with as many days counted as have closed since. */
function readWorks(value: unknown, built: readonly unknown[], day: number, phase: Phase): Works | null {
  if (!isRecord(value, ['projectId', 'daysLeft'])) return null;
  const { projectId, daysLeft } = value;
  const project = typeof projectId === 'string' ? findProject(projectId) : undefined;
  if (!project || built.includes(project.id) || !isInteger(daysLeft, 0, project.days)) return null;
  // Bought on a night, so the first day it counts is the one after; the last one is opened in the morning.
  const counted = project.days - daysLeft;
  const closed = phase === 'evening' || phase === 'night';
  if (day < counted + (closed ? 1 : 2) || (phase === 'evening' && !counted) || (!daysLeft && !closed)) return null;
  return { projectId: project.id, daysLeft };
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
function readLedger(value: unknown, day: number, cashMinor: number, unpaid: string[]): Ledger | null {
  if (!isRecord(value, ['openingMinor', 'entries']) || !isInteger(value.openingMinor, 0) || !Array.isArray(value.entries)) return null;
  const kinds: LedgerKind[] = ['sale', 'purchase', 'equipment', 'upkeep', 'wages', 'cogs', 'waste', 'resale', 'loan', 'repayment', 'repair'];
  const entries: Ledger['entries'] = [];
  let cash = value.openingMinor;
  for (const item of value.entries) {
    if (!isRecord(item, ['id', 'day', 'kind', 'amountMinor', 'entityId']) || item.day !== day ||
        typeof item.kind !== 'string' || !kinds.includes(item.kind as LedgerKind) ||
        !isInteger(item.amountMinor, 0) || typeof item.entityId !== 'string' || !item.entityId ||
        item.id !== `${day}-${entries.length + 1}`) return null;
    const kind = item.kind as LedgerKind;
    if (isOnce(kind) && entries.some(e => e.kind === kind && e.entityId === item.entityId)) return null;
    // The upkeep and a repair are filed under their day, which is what keeps them from being taken twice.
    if (kind === 'upkeep' && item.entityId !== String(day)) return null;
    if (kind === 'repair' && item.entityId !== String(day) && !new RegExp(`^${day}:patch:[1-9][0-9]*$`).test(item.entityId)) return null;
    // A wage is filed under its worker, who may have been dismissed since.
    if (kind === 'wages' && !(item.amountMinor <= (findWorker(item.entityId)?.wageMinor ?? -1))) return null;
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
    const named = isRecord(item, ['guestId', 'type', 'scores', 'score', 'dishId']);
    if (!named && !isRecord(item, ['guestId', 'type', 'scores', 'score'])) return null;
    const { guestId, score } = item;
    const dishId = named ? item.dishId : undefined;
    if (named && (item.type !== 'critic' || typeof dishId !== 'string' || !findDish(dishId))) return null;
    const type = guestTypes.find(({ id }) => id === item.type)?.id;
    const scores = readCounts(item.scores, name => factors.some(factor => factor === name), 0, 100);
    if (typeof guestId !== 'string' || !guestIdPattern(day).test(guestId) || reviews.some(review => review.guestId === guestId)
      || !type || !scores || !Object.hasOwn(scores, 'speed') || !isInteger(score, 0, 100)) return null;
    reviews.push({ guestId, type, scores, score, ...(typeof dishId === 'string' && { dishId }) });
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
  if (!isRecord(value, ['learned', 'opened', 'hints']) || typeof value.hints !== 'boolean' || !Array.isArray(value.learned) || !Array.isArray(value.opened)) return null;
  const opened = Array.from(value.opened).filter(isLaterSection);
  if (opened.length !== value.opened.length || new Set(opened).size !== opened.length) return null;
  const learned = Array.from(value.learned, id => typeof id === 'string' ? (findLesson(id) ?? findExplanation(id) ?? findScene(id) ?? findStrip(id))?.id : undefined).filter(id => id !== undefined);
  return learned.length === value.learned.length && new Set(learned).size === learned.length ? { learned, opened, hints: value.hints } : null;
}

function readNewRecipes(value: unknown): NewRecipes | null {
  if (!isRecord(value, ['announced', 'seen', 'accepted', 'unbought']) || typeof value.unbought !== 'boolean') return null;
  const read = (list: unknown): string[] | null => Array.isArray(list) && list.every(id => typeof id === 'string' && findDish(id)) && new Set(list).size === list.length ? [...list] as string[] : null;
  const announced = read(value.announced), seen = read(value.seen), accepted = read(value.accepted);
  return announced && seen && accepted && accepted.every(id => announced.includes(id)) ? { announced, seen, accepted, unbought: value.unbought } : null;
}

function readTally(value: unknown): Tally | null {
  if (!isRecord(value, ['arrived', 'paid', 'tipsMinor', 'lost', 'served', 'servedByStaff', 'missing', 'wasted', 'helped']) || !isInteger(value.arrived, 0) || !isInteger(value.paid, 0)) return null;
  // A day may hold the tips of a joint choice given back since. All tips are whole hryvnias.
  if (!isInteger(value.tipsMinor, 0, value.paid * (PREP_TIP.minor + Math.max(...KEYSTONE_TIPS))) || value.tipsMinor % 100 !== 0) return null;
  const lost = readCounts(value.lost, name => lossReasons.some(reason => reason === name));
  const served = readCounts(value.served, name => findDish(name) !== undefined);
  const missing = readCounts(value.missing, name => findDish(name) !== undefined);
  const wasted = readCounts(value.wasted, name => wasteCauses.some(cause => cause === name));
  const helped = readCounts(value.helped, name => staff.some(worker => worker.jobs.some(job => job === name)));
  const servedByStaff = readCounts(value.servedByStaff, name => findDish(name) !== undefined);
  if (!servedByStaff || !served || Object.entries(servedByStaff).some(([id, count]) => count > (served[id] ?? 0))) return null;
  return lost && missing && wasted && helped ? { arrived: value.arrived, paid: value.paid, tipsMinor: value.tipsMinor, lost, served, servedByStaff, missing, wasted, helped } : null;
}

/** A usual is known only of somebody who has come. */
function readRegular(value: unknown, today: number): Regular | null {
  if (!isRecord(value, ['loyalty', 'favorite', 'lastDay'])) return null;
  const { loyalty, favorite, lastDay } = value;
  if (!isInteger(loyalty, 0, MAX_LOYALTY) || !(lastDay === null || isInteger(lastDay, DISTRICT_FROM_DAY, today))) return null;
  if (!(favorite === null || (lastDay !== null && typeof favorite === 'string' && findDish(favorite)))) return null;
  return { loyalty, favorite, lastDay };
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

const sumKeys: readonly (keyof DaySums)[] = ['revenueMinor', 'cogsMinor', 'wasteMinor', 'upkeepMinor', 'repairMinor', 'wagesMinor', 'purchasesMinor', 'equipmentMinor', 'resaleMinor', 'loanMinor', 'repaymentMinor'];

/** Finished days in order, each with sums that lead from its opening cash to its closing cash. */
function readHistory(value: unknown, today: number): DayRecord[] | null {
  if (!Array.isArray(value) || value.length > HISTORY_DAYS) return null;
  const history: DayRecord[] = [];
  for (const item of value) {
    if (!isRecord(item, ['day', 'openingMinor', 'closingMinor', 'tally', ...sumKeys, 'reputation', 'reviewCount'])) return null;
    const { reputation, reviewCount } = item;
    if (!isInteger(reputation, 0, 10_000) || !isInteger(reviewCount, 0)) return null;
    const { day, openingMinor, closingMinor } = item;
    const tally = readTally(item.tally);
    if (!tally || !isInteger(day, (history.at(-1)?.day ?? 0) + 1, today - 1) || !isInteger(openingMinor, 0) || !isInteger(closingMinor, 0)
      || sumKeys.some(key => !isInteger(item[key], 0))) return null;
    const sums = Object.fromEntries(sumKeys.map(key => [key, item[key]])) as unknown as DaySums;
    if (openingMinor + sums.revenueMinor + sums.resaleMinor + sums.loanMinor - sums.upkeepMinor - sums.repairMinor - sums.wagesMinor - sums.purchasesMinor - sums.equipmentMinor - sums.repaymentMinor !== closingMinor) return null;
    history.push({ day, openingMinor, closingMinor, ...sums, tally, reputation, reviewCount });
  }
  return history;
}

function readWares(value: unknown): GameState['wares'] | null {
  if (!isRecord(value, WARE_KINDS)) return null;
  const wares = createGameState(0).wares;
  for (const kind of WARE_KINDS) {
    const count = value[kind];
    if (!isRecord(count, ['clean', 'dirty']) || !isInteger(count.clean, 0, WARE_SUPPLY[kind]) || !isInteger(count.dirty, 0, WARE_SUPPLY[kind])) return null;
    wares[kind] = { clean: count.clean, dirty: count.dirty };
  }
  return wares;
}

/** A count of each ware, for the rack and the drainer. */
function readPieces(value: unknown): GameState['rack'] | null {
  if (!isRecord(value, WARE_KINDS)) return null;
  const { plate, cup } = value;
  return isInteger(plate, 0, WARE_SUPPLY.plate) && isInteger(cup, 0, WARE_SUPPLY.cup) ? { plate, cup } : null;
}

/** The dirty pieces in a hero's hands, never beside food or work that ends with food there. */
function readLoad(value: unknown, { id, carrying, task }: CharacterState): WareKind[] | null {
  if (carrying || task?.dishId) return null;
  // With ware in her hands Mira only clears further tables.
  if (id === 'hero-2' && task && task.operationId !== 'clear') return null;
  // Whoever washes has put theirs down first, and only washed pieces are stacked.
  if ((task?.operationId === 'wash' && task.stage === 'working') || task?.operationId === 'stack') return null;
  return readPiecesHeld(value);
}

/** The pieces in somebody's hands: at least one, and no more than they hold. */
function readPiecesHeld(value: unknown): WareKind[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > HANDS_LOAD) return null;
  const load = Array.from(value).filter(kind => WARE_KINDS.some(known => known === kind)) as WareKind[];
  return load.length === value.length ? load : null;
}

/** Tables still to clear after the one Mira is on. Whether each is dirty is checked with the wares. */
function readStops(value: unknown, { id, task }: CharacterState): string[] | null {
  if (id !== 'hero-2' || task?.operationId !== 'clear' || !Array.isArray(value) || value.length < 1) return null;
  const stops = Array.from(value).filter((stop): stop is string => typeof stop === 'string' && stop !== task.targetId && isTable(stop));
  return stops.length === value.length && new Set(stops).size === stops.length ? stops : null;
}

function readTableWares(value: unknown, { layout }: Room): GameState['tableWares'] | null {
  const tables = Object.keys(layout.guestCells.seats);
  if (!isRecord(value, tables)) return null;
  const tableWares: GameState['tableWares'] = {};
  for (const tableId of tables) {
    const ware = value[tableId];
    if (ware !== null && ware !== 'plate' && ware !== 'cup') return null;
    tableWares[tableId] = ware;
  }
  return tableWares;
}

/** No piece is lost or doubled, and every ware in use is where its kind can be. */
function waresAddUp(state: GameState): boolean {
  for (const guest of state.guests) {
    const order = state.orders.find(o => o.guestId === guest.id);
    if (guest.ware && guest.ware !== (order && wareOf(order.dishId))) return false;
    // A meal has its ware; afterwards only a guest still on the way to the rack does.
    if (guest.phase === 'eating') {
      if (!guest.ware) return false;
    } else if (guest.ware && !(guest.phase === 'to-desk' && guest.returnsDishes
      && guest.path.some(({ x, y }) => x === HATCH_CELL.x && y === HATCH_CELL.y))) return false;
  }
  // A dirty table has no guest, and only a dirty one is cleared.
  if (state.guests.some(g => g.tableId && state.tableWares[g.tableId])) return false;
  if ([...state.characters, ...state.staff].some(({ task }) => task?.operationId === 'clear' && !state.tableWares[task.targetId])) return false;
  // A stop of the round is a dirty table that nobody else is clearing.
  if (state.characters.some(({ stops }) => stops?.some(stop => !state.tableWares[stop] || state.staff.some(({ task }) => task?.targetId === stop)))) return false;
  if (state.characters.some(({ id, task }) => task?.operationId === 'board' && (id !== 'hero-2' || !state.items.includes('chalkboard')))) return false;
  // Closing time empties every hand.
  if (!isTimedPhase(state.phase) && [...state.characters, ...state.staff].some(({ load }) => load)) return false;
  return waresWhole(state);
}

/**
 * Validates data read from storage or an import. The input is never changed, and an accepted
 * snapshot shares no objects with it. Versions are checked first, because another version may
 * have other fields.
 */
export function readSnapshot(data: unknown): SnapshotResult {
  const corrupt: SnapshotResult = { ok: false, reason: 'corrupt' };
  const unsupported: SnapshotResult = { ok: false, reason: 'unsupported-version' };
  if (typeof data !== 'object' || data === null) return corrupt;
  const { schemaVersion, contentVersion } = data as Partial<Record<'schemaVersion' | 'contentVersion', unknown>>;
  if (!isInteger(schemaVersion, 1)) return corrupt;
  if (schemaVersion !== SCHEMA_VERSION) return unsupported;
  if (!isInteger(contentVersion, 1)) return corrupt;
  if (contentVersion !== CONTENT_VERSION) return unsupported;
  if (!isRecord(data, ['schemaVersion', 'contentVersion', 'saveRevision', 'savedAt', 'state'])) return corrupt;
  const { saveRevision, savedAt } = data;
  const state = readState(data.state);
  if (!isInteger(saveRevision, 1) || !isIsoDate(savedAt) || !state) return corrupt;
  return { ok: true, snapshot: { schemaVersion: SCHEMA_VERSION, contentVersion, saveRevision, savedAt, state } };
}
