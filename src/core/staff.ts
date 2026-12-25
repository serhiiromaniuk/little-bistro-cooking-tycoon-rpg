// Hired staff (TR §3.3 «T23 helper», «T26 staff»): who is on the payroll and on the shift, and the
// work each takes by himself. His walk and task are his reservations, like a hero's.
import { assistantPrepCount } from './assistantPrep.ts';
import { findDish, masteryStages, type Step } from '../content/dishes.ts';
import { findOperation } from '../content/operations.ts';
import { findWorker, LESSON_MINOR, type WorkerJob } from '../content/staff.ts';
import type { GuestEvent } from './guests.ts';
import type { GrowthEvent } from './growth.ts';
import { heatOf } from './heat.ts';
import { post } from './ledger.ts';
import { ownerOf, paths } from './movement.ts';
import { openOrders, PASS_ID, serveAtTable, takeOrderAtTable, type OrderEvent } from './orders.ts';
import { advanceFood, beginFood, CHOP_ID, cutPortions, heldIngredients, nextStep } from './recipes.ts';
import { hasIngredients, PREP_PLACES } from './stock.ts';
import { workOf } from './tasks.ts';
import { clearTable, hasDirtyWare, loadDishwasher, wareOf, washWare } from './wares.ts';
import { PASS_PLACES, stoveSlots, type GameState, type WorkerState, type WorkerTask } from './state.ts';

export type StaffRejection = 'wrong-phase' | 'skill-locked' | 'unknown-worker' | 'already-hired' | 'not-hired';

export type LessonRejection = 'wrong-phase' | 'not-hired' | 'unknown-dish' | 'already-known' | 'already-learning' | 'not-mastered' | 'not-enough-money';

export type StaffEvent =
  | { type: 'WORKER_HIRED' | 'WORKER_DISMISSED'; workerId: string }
  | { type: 'SHIFT_SET'; workerId: string; works: boolean }
  /** `count` is the tables cleared, the plates and cups washed, or the dishes brought to the pass. */
  | { type: 'WORKER_DONE'; workerId: string; operationId: WorkerJob; count: number; dishId?: string }
  | { type: 'ASSISTANT_PREP_SET' }
  | { type: 'LESSON_STARTED'; dishId: string }
  | { type: 'DISHWASHER_STARTED' }
  | OrderEvent | GuestEvent | GrowthEvent;

/** A new worker is on the next shift. Hiring costs nothing; the wage is paid at the end of a day. */
export function hireWorker(state: GameState, workerId: string): StaffEvent[] | StaffRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const worker = findWorker(workerId);
  if (!worker) return 'unknown-worker';
  if (!state.skills.includes(worker.requires)) return 'skill-locked';
  if (state.staff.some(({ id }) => id === workerId)) return 'already-hired';
  state.staff.push({ id: workerId, works: true, cell: { ...worker.startCell }, walk: null, task: null, carrying: null });
  return [{ type: 'WORKER_HIRED', workerId }];
}

export function dismissWorker(state: GameState, workerId: string): StaffEvent[] | StaffRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.staff.some(({ id }) => id === workerId)) return 'not-hired';
  state.staff = state.staff.filter(({ id }) => id !== workerId);
  return [{ type: 'WORKER_DISMISSED', workerId }];
}

export function setShift(state: GameState, workerId: string, works: boolean): StaffEvent[] | StaffRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const worker = state.staff.find(({ id }) => id === workerId);
  if (!worker) return 'not-hired';
  if (worker.works === works) return [];
  worker.works = works;
  return [{ type: 'SHIFT_SET', workerId, works }];
}

/** Choose an ongoing target at night; null leaves the assistant washing only. */
export function setAssistantPrep(state: GameState, dishId: string | null, count: number): StaffEvent[] | StaffRejection | 'unknown-dish' | 'bad-count' {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.staff.some(worker => worker.id === 'assistant-1')) return 'not-hired';
  if (dishId !== null && (!state.menu.includes(dishId) || findDish(dishId)?.steps[0] !== 'chop')) return 'unknown-dish';
  if (dishId !== null && (!Number.isInteger(count) || count < 1 || count > PREP_PLACES)) return 'bad-count';
  state.assistantPrep = dishId === null ? null : { dishId, count };
  return [{ type: 'ASSISTANT_PREP_SET' }];
}

const isCook = (workerId: string) => !!findWorker(workerId)?.jobs.includes('cook');

/** What a cook can make: what he came knowing and what he has been taught since. */
export function cookDishes({ training }: Pick<GameState, 'training'>, workerId = 'cook-1'): string[] {
  return [...findWorker(workerId)!.dishes ?? [], ...training.taught];
}

/** Why this dish cannot be taught tonight, or null. One dish at a time, and only one Лев has mastered. */
export function lessonRejection(state: GameState, dishId: string): LessonRejection | null {
  if (state.phase !== 'night') return 'wrong-phase';
  const cook = state.staff.find(({ id }) => isCook(id));
  if (!cook) return 'not-hired';
  if (!findDish(dishId)) return 'unknown-dish';
  if (cookDishes(state, cook.id).includes(dishId)) return 'already-known';
  if (state.training.learning) return 'already-learning';
  if ((state.mastery[dishId] ?? 0) < masteryStages.at(-1)!.from) return 'not-mastered';
  return state.cashMinor < LESSON_MINOR ? 'not-enough-money' : null;
}

/** Paid tonight; he knows the dish once he has worked a day with it (`closeBooks`). */
export function teachDish(state: GameState, dishId: string): StaffEvent[] | LessonRejection {
  const refused = lessonRejection(state, dishId);
  if (refused) return refused;
  if (!post(state, 'equipment', LESSON_MINOR, `lesson-${dishId}`)) return 'not-enough-money';
  state.training.learning = dishId;
  return [{ type: 'LESSON_STARTED', dishId }];
}

/** The station of the job of this kind that nobody holds, or undefined. */
const openJob: Record<'clear' | 'wash', (state: GameState) => string | undefined> = {
  // A walk to a table reserves nothing, so only a task holds one.
  clear: state => Object.keys(state.tableWares).find(tableId => state.tableWares[tableId]
    && ![...state.characters, ...state.staff].some(({ task }) => task?.targetId === tableId)),
  wash: state => hasDirtyWare(state) && !ownerOf(state, 'sink') ? 'sink' : undefined,
};

/** A task that is on its way, or already there when he stands where it is done. False when there is no way. */
function setOff(worker: WorkerState, move: Move): boolean {
  const path = paths.pathToEntry(worker.cell, move.targetId, findWorker(worker.id)!.zone)?.slice(1);
  if (!path) return false;
  worker.walk = path.length ? { targetId: move.targetId, path, stepTicks: 0 } : null;
  worker.task = { ...move, stage: path.length ? 'walking' : 'working', progress: 0 };
  return true;
}

type Move = Pick<WorkerTask, 'operationId' | 'targetId' | 'dishId'>;

/** Where a step of a recipe is done now, if it can be: a station nobody else holds. Null is the pass. */
function placeFor(state: GameState, worker: WorkerState, step: Step | null, dishId: string): Move | null {
  const free = (targetId: string) => { const owner = ownerOf(state, targetId); return !owner || owner === worker; };
  if (step === null) return state.pass.length < PASS_PLACES && free(PASS_ID) ? { operationId: 'pass', targetId: PASS_ID } : null;
  if (step === 'heat') {
    const slot = stoveSlots(state.items).find(slot => !state.stations[slot] && free(slot));
    return slot ? { operationId: 'heat', targetId: slot } : null;
  }
  if (step === 'chop') return free('cutting-board') ? { operationId: CHOP_ID, targetId: 'cutting-board' } : null;
  if (step === 'plate' && !state.wares[wareOf(dishId)].clean) return null;
  return free('counter') ? { operationId: step === 'mix' ? 'mix' : 'assemble', targetId: 'counter' } : null;
}

/**
 * What the cook does next, at `at` only when he has just arrived there: take the food in his hands
 * on, or begin the first order he knows for which there is no food. Call with no task of his own,
 * or it would count against itself.
 */
function cookMove(state: GameState, worker: WorkerState, at?: string): Move | null {
  const here = (move: Move | null) => move && (!at || move.targetId === at) ? move : null;
  const { carrying } = worker;
  if (carrying) return here(placeFor(state, worker, nextStep(carrying), carrying.dishId));
  const known = cookDishes(state, worker.id);
  const held = heldIngredients(state);
  for (const { dishId, prepared } of openOrders(state)) {
    if (!known.includes(dishId)) continue;
    const { steps, ingredients } = findDish(dishId)!;
    if (!prepared && !hasIngredients(state.batches, [...held, ...ingredients])) continue;
    const move = here(placeFor(state, worker, steps[prepared ? 1 : 0]!, dishId));
    if (move) return { ...move, dishId };
  }
  return null;
}

/** Judged on arrival, like a hero's: what he came for may have been done or called off meanwhile. */
function cookArrives(state: GameState, worker: WorkerState): StaffEvent[] {
  const { targetId } = worker.task!;
  worker.task = null;
  const move = cookMove(state, worker, targetId);
  if (!move) return [];
  if (move.operationId === 'pass') {
    const { dishId } = worker.carrying!;
    state.pass.push(worker.carrying!);
    worker.carrying = null;
    return [{ type: 'WORKER_DONE', workerId: worker.id, operationId: 'cook', count: 1, dishId }];
  }
  if (move.operationId === 'heat') {
    const food = worker.carrying ?? { ...beginFood(state, move.dishId!), byStaff: true as const };
    worker.carrying = null;
    state.stations[targetId as 'stove' | 'stove2'] = { food, startTick: state.tick };
    // The pan is his until he takes the dish off it.
    worker.task = { operationId: 'heat', targetId, stage: 'working', progress: 0 };
    return [];
  }
  worker.task = { ...move, stage: 'working', progress: 0 };
  return [];
}

/** One tick of a cook's task. He takes a dish off the stove as soon as it is ready. */
function cook(state: GameState, worker: WorkerState): StaffEvent[] {
  const task = worker.task!;
  if (task.stage === 'walking') return worker.walk ? [] : cookArrives(state, worker);
  if (task.operationId === 'heat') {
    const slot = task.targetId as 'stove' | 'stove2';
    const pan = state.stations[slot]!;
    const { doneness } = heatOf(pan, state.tick, state.skills);
    if (doneness === null) return [];
    state.stations[slot] = null;
    worker.carrying = { ...pan.food, stepsDone: pan.food.stepsDone + 1, doneness };
    worker.task = null;
    return [];
  }
  const total = workOf(task.operationId, state.items);
  task.progress = Math.min(total, task.progress + findOperation(task.operationId)!.passiveRate);
  if (task.progress < total) return [];
  worker.task = null;
  const food = worker.carrying ??= { ...beginFood(state, task.dishId!, task.operationId === CHOP_ID), byStaff: true };
  advanceFood(state, food, total);
  return [];
}

function takeJob(state: GameState, worker: WorkerState): StaffEvent[] {
  if (findWorker(worker.id)!.jobs.includes('order')) {
    const food = worker.carrying;
    const order = state.orders.find(o => (!food || o.dishId === food.dishId) && state.guests.some(g => g.id === o.guestId && g.phase === 'waiting-food' && g.tableId));
    const tableId = order && state.guests.find(g => g.id === order.guestId)!.tableId!;
    const passOwner = ownerOf(state, PASS_ID);
    const move: Move | null = food ? (tableId ? { operationId: 'deliver', targetId: tableId } : state.pass.length < PASS_PLACES && (!passOwner || passOwner === worker) ? { operationId: 'return', targetId: PASS_ID } : null)
      : state.pass.some(f => state.orders.some(o => o.dishId === f.dishId && state.guests.some(g => g.id === o.guestId && g.phase === 'waiting-food'))) && (!passOwner || passOwner === worker) ? { operationId: 'pickup', targetId: PASS_ID } : null;
    if (move) return setOff(worker, move) && !worker.walk ? waiterArrives(state, worker) : [];
    if (food) return [];
    const guest = state.guests.find(g => g.phase === 'ordering' && g.tableId && ![...state.characters, ...state.staff].some(actor => actor.task?.targetId === g.tableId));
    if (guest?.tableId && setOff(worker, { operationId: 'order', targetId: guest.tableId }) && !worker.walk) return waiterArrives(state, worker);
    return [];
  }
  if (isCook(worker.id)) {
    const move = cookMove(state, worker);
    // Already there: it is done at once, as for a hero.
    return move && setOff(worker, move) && !worker.walk ? cookArrives(state, worker) : [];
  }
  const prep = state.assistantPrep;
  if (worker.id === 'assistant-1' && prep && !ownerOf(state, 'cutting-board') && assistantPrepCount(state, prep.dishId, prep.count) > 0) {
    if (setOff(worker, { operationId: CHOP_ID, targetId: 'cutting-board', dishId: prep.dishId })) return [];
  }
  for (const job of findWorker(worker.id)!.jobs as readonly ('clear' | 'wash')[]) {
    const targetId = openJob[job](state);
    // He crosses both zones.
    if (targetId && setOff(worker, { operationId: job, targetId })) break;
  }
  return [];
}

function waiterArrives(state: GameState, worker: WorkerState): StaffEvent[] {
  const { targetId, operationId } = worker.task!;
  worker.task = null;
  if (operationId === 'pickup') {
    const index = state.pass.findIndex(food => state.orders.some(o => o.dishId === food.dishId && state.guests.some(g => g.id === o.guestId && g.phase === 'waiting-food')));
    if (index >= 0) worker.carrying = state.pass.splice(index, 1)[0]!;
    return [];
  }
  if (operationId === 'return') {
    if (worker.carrying && state.pass.length < PASS_PLACES) { state.pass.push(worker.carrying); worker.carrying = null; }
    return [];
  }
  if (operationId === 'deliver') {
    const events = serveAtTable(state, worker, targetId);
    return events.some(event => event.type === 'FOOD_SERVED') ? [...events, { type: 'WORKER_DONE', workerId: worker.id, operationId: 'deliver', count: 1 }] : events;
  }
  const events = takeOrderAtTable(state, targetId);
  return events.some(event => event.type === 'ORDER_TAKEN')
    ? [...events, { type: 'WORKER_DONE', workerId: worker.id, operationId: 'order', count: 1 }] : events;
}

/** One tick at his task, at the passive rate. Work starts on the tick after arrival, as a hero's does. */
function work(state: GameState, worker: WorkerState): StaffEvent[] {
  if (isCook(worker.id)) return cook(state, worker);
  if (['order', 'pickup', 'deliver', 'return'].includes(worker.task!.operationId)) return worker.walk ? [] : waiterArrives(state, worker);
  const task = worker.task!;
  if (worker.id === 'assistant-1' && task.operationId === CHOP_ID) {
    if (task.stage === 'walking' && worker.walk) return [];
    // Exclude her own task: orders that arrived meanwhile must retain their stock.
    worker.task = null;
    const prep = state.assistantPrep;
    if (!prep || prep.dishId !== task.dishId || assistantPrepCount(state, prep.dishId, prep.count) < 1) return [];
    worker.task = task;
    if (task.stage === 'walking') { task.stage = 'working'; return []; }
    const total = workOf(CHOP_ID, state.items);
    task.progress = Math.min(total, task.progress + findOperation(CHOP_ID)!.passiveRate);
    if (task.progress < total) return [];
    worker.task = null;
    const { costsMinor, lastDay } = cutPortions(state.batches, prep.dishId, 1, state.day);
    state.preps.push({ id: `prep-${state.tick}`, dishId: prep.dishId, costsMinor, lastDay, boosted: 0, worked: total });
    return [];
  }
  if (task.stage === 'walking') {
    if (!worker.walk) task.stage = 'working';
    return [];
  }
  const job = task.operationId as 'clear' | 'wash';
  const done = (count: number): StaffEvent => ({ type: 'WORKER_DONE', workerId: worker.id, operationId: job, count });
  if (job === 'wash' && loadDishwasher(state)) {
    worker.task = null;
    return [{ type: 'DISHWASHER_STARTED' }, done(state.dishwasher!.plate + state.dishwasher!.cup)];
  }
  const total = workOf(job, state.items);
  task.progress = Math.min(total, task.progress + findOperation(job)!.passiveRate);
  if (task.progress < total) return [];
  worker.task = null;
  // The other hero may have done it first: a lined up job or the dishwasher takes no notice of him.
  if (job === 'wash') return washWare(state) ? [done(1)] : [];
  const dirty = !!state.tableWares[task.targetId];
  clearTable(state, task.targetId);
  return dirty ? [done(1)] : [];
}

/** Runs at the end of a tick, after the heroes, so their lined up jobs come first. */
export function advanceStaff(state: GameState): StaffEvent[] {
  if (state.phase !== 'service' && state.phase !== 'closing') return [];
  return state.staff.filter(worker => worker.works).flatMap(worker => {
    const events = worker.task ? work(state, worker) : [];
    if (!worker.task) events.push(...takeJob(state, worker));
    return events;
  });
}
