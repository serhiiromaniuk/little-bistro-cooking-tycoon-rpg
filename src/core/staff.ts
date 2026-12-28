import { kettleAvailable } from './kettle.ts';
// Hired staff (TR §3.3 «T23 helper», «T26 staff»): who is on the payroll and on the shift, and the
// work each takes by himself. His walk and task are his reservations, like a hero's.
import { handWorkRate, workingStoves } from './breakdowns.ts';
import { assistantPrepCount } from './assistantPrep.ts';
import { findDish, masteryStages, type Step, type WareKind } from '../content/dishes.ts';
import { unitsOf } from './substitutes.ts';
import { findOperation } from '../content/operations.ts';
import { COOK_WAIT_TICKS, findWorker, LESSON_MINOR, type WorkerJob } from '../content/staff.ts';
import type { GuestEvent } from './guests.ts';
import type { GrowthEvent } from './growth.ts';
import { burnerOf, heatOf } from './heat.ts';
import { post, writeOff } from './ledger.ts';
import { cancelWalk, ownerOf, setOut } from './movement.ts';
import { dueOrders, NO_WARE_WORDS, openOrders, PASS_ID, serveAtTable, takeOrderAtTable, type OrderEvent } from './orders.ts';
import { advanceFood, CHOP_ID, isPlated, holdFor, nextStep, noWare, paidStops, pickupStops, storePrep, takeFood, takeForPrep, takePrep, takePortion, wareSpare } from './recipes.ts';
import { PREP_PLACES } from './stock.ts';
import { breakLeftTicks, isSpent } from './shift.ts';
import { workOf, isSinkWork } from './tasks.ts';
import { hasWashedWare, loadDishwasher, nextAtSink, pickUpFromTable, returnLoad, stackWare, takeFromRack, unloadAtSink, unloadDishwasher, wareOf, washAtSink } from './wares.ts';
import { HANDS_LOAD, inZone, PASS_PLACES, type Food, type GameState, type WorkerState, type WorkerTask } from './state.ts';

export type StaffRejection = 'wrong-phase' | 'skill-locked' | 'unknown-worker' | 'already-hired' | 'not-hired' | 'bad-jobs';

export type LessonRejection = 'wrong-phase' | 'not-hired' | 'unknown-dish' | 'already-known' | 'already-learning' | 'not-mastered' | 'not-enough-money';

export const FAMILY_SKILL = 'J02';

export type StaffEvent =
  | { type: 'WORKER_HIRED' | 'WORKER_DISMISSED'; workerId: string }
  | { type: 'SHIFT_SET'; workerId: string; works: boolean }
  /** `count` is the tables cleared, the plates and cups washed or brought to the sink, or the dishes brought to the pass. */
  | { type: 'WORKER_DONE'; workerId: string; operationId: WorkerJob; count: number; dishId?: string }
  | { type: 'JOBS_SET'; workerId: string }
  | { type: 'ASSISTANT_PREP_SET' }
  | { type: 'FAMILY_DISH_SET' }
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
  state.staff.push({ id: workerId, works: true, xp: 0, level: 1, jobs: [...worker.jobs], cell: { ...worker.startCell }, walk: null, task: null, carrying: null });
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

/** One level per ten results, up to a 40% passive work bonus (TUNE). */
export const workerLevel = (xp: number) => Math.min(6, 1 + Math.floor(xp / 10));
export const workerSpeed = (xp: number) => 1 + (workerLevel(xp) - 1) * 8 / 100;
const progressRate = (state: GameState, worker: WorkerState, rate: number) =>
  handWorkRate(state, worker.task!.targetId, rate * workerSpeed(worker.xp));

export function setWorkerJobs(state: GameState, workerId: string, jobs: WorkerJob[]): StaffEvent[] | StaffRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.skills.includes('D12')) return 'skill-locked';
  const worker = state.staff.find(w => w.id === workerId);
  if (!worker) return 'not-hired';
  const allowed = findWorker(workerId)!.jobs;
  if (!Array.isArray(jobs) || jobs.length !== allowed.length || new Set(jobs).size !== allowed.length || jobs.some(job => !allowed.includes(job))) return 'bad-jobs';
  if (jobs.every((job, i) => job === worker.jobs[i])) return [];
  worker.jobs = [...jobs];
  return [{ type: 'JOBS_SET', workerId }];
}

/** Choose an ongoing target at night; null leaves the assistant washing only. */
export function setAssistantPrep(state: GameState, dishId: string | null, count: number): StaffEvent[] | StaffRejection | 'unknown-dish' | 'bad-count' {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.staff.some(worker => worker.id === 'assistant-1')) return 'not-hired';
  if (dishId !== null && (!state.menu.includes(dishId) || findDish(dishId)?.steps[1] !== 'chop')) return 'unknown-dish';
  if (dishId !== null && (!Number.isInteger(count) || count < 1 || count > PREP_PLACES)) return 'bad-count';
  state.assistantPrep = dishId === null ? null : { dishId, count };
  return [{ type: 'ASSISTANT_PREP_SET' }];
}

/** J02, at night: null goes back to the usual order. */
export function setFamilyDish(state: GameState, dishId: string | null): StaffEvent[] | StaffRejection | 'unknown-dish' {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!state.skills.includes(FAMILY_SKILL)) return 'skill-locked';
  if (dishId !== null && !state.menu.includes(dishId)) return 'unknown-dish';
  if (state.familyDish === dishId) return [];
  state.familyDish = dishId;
  return [{ type: 'FAMILY_DISH_SET' }];
}

/** Sorts what is the family dish to the front and leaves the rest in their order. */
const familyFirst = <T extends { dishId: string }>(list: readonly T[], { familyDish }: GameState): T[] =>
  [...list].sort((a, b) => Number(b.dishId === familyDish) - Number(a.dishId === familyDish));

const isCook = (workerId: string) => !!findWorker(workerId)?.jobs.includes('cook');

/** What a cook can make: what he came knowing and what he has been taught since. */
export function cookDishes({ training }: Pick<GameState, 'training'>, workerId = 'cook-1'): string[] {
  return [...findWorker(workerId)!.dishes ?? [], ...training.taught];
}

/** Why this dish cannot be taught tonight, or null. One dish at a time, and only one Lev has mastered. */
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

/** A dirty table nobody else sees to. A walk to a table reserves nothing, so only a task or a stop of Mira's round holds one. */
const openTable = (state: GameState): string | undefined => Object.keys(state.tableWares).find(tableId => state.tableWares[tableId]
  && ![...state.characters, ...state.staff].some(({ task }) => task?.targetId === tableId)
  && !state.characters.some(({ stops }) => stops?.includes(tableId)));

/**
 * Whether the helper may bring a load to the sink: nobody holds it, and Lev is not already on that
 * trip. Once spent, Lev can bring nothing there, so he is not waited for.
 */
function sinkAwaits(state: GameState): boolean {
  const lev = state.characters.find(({ id }) => id === 'hero-1')!;
  return !ownerOf(state, 'sink') && (isSpent(state) || (!lev.load && lev.walk?.targetId !== 'rack'));
}

/** A task that is on its way, or already there when he stands where it is done. False when there is no way. */
function setOff(state: GameState, worker: WorkerState, move: Move): boolean {
  if (!setOut(state, worker, move.targetId)) return false;
  worker.task = { ...move, stage: worker.walk ? 'walking' : 'working', progress: 0 };
  return true;
}

/** How many others are on their way to the pass with food for it, or from the hall for what lies there. */
const comingToPass = (state: GameState, worker: WorkerState, withFood: boolean): number =>
  [...state.characters, ...state.staff].filter(other => other !== worker && other.walk?.targetId === PASS_ID
    && !!other.carrying === withFood && (withFood || inZone('dining', other.cell))).length;

/** Whether one more dish will find a place on the pass. */
const passHasRoom = (state: GameState, worker: WorkerState) => state.pass.length + comingToPass(state, worker, true) < PASS_PLACES;

/** What on the pass the waiter has a guest to take to, each dish standing for one order: the family dish first. */
function awaitedOnPass(state: GameState, worker: WorkerState): Food[] {
  const due = dueOrders(state, worker);
  return familyFirst(state.pass, state).filter(({ dishId }) => {
    const order = due.findIndex(o => o.dishId === dishId);
    if (order >= 0) due.splice(order, 1);
    return order >= 0;
  });
}

const mira = (state: GameState) => state.characters.find(({ id }) => id === 'hero-2')!;

/**
 * Whether what a waiter or the helper is still walking to needs them. A guest may have left, or a hero
 * taken the job over; then the claim is given up on the way and not at the end of it.
 */
function stillWanted(state: GameState, worker: WorkerState): boolean {
  const { operationId, targetId } = worker.task!;
  const { carrying } = worker;
  const hero = mira(state);
  if (operationId === 'order') return hero.walk?.targetId !== targetId && state.guests.some(g => g.tableId === targetId && g.phase === 'ordering');
  if (operationId === 'pickup') return awaitedOnPass(state, worker).length > comingToPass(state, worker, false);
  if (operationId === 'deliver') {
    return !(hero.walk?.targetId === targetId && hero.carrying?.dishId === carrying!.dishId)
      && state.guests.some(g => g.tableId === targetId && g.phase === 'waiting-food' && state.orders.some(o => o.guestId === g.id && o.dishId === carrying!.dishId));
  }
  if (operationId === 'return') return !dueOrders(state, worker).some(o => o.dishId === carrying!.dishId);
  // Lev may have gone for the rack or the sink himself.
  if (operationId === 'fetch') return state.rack.plate + state.rack.cup > 0 && sinkAwaits(state);
  return true;
}

/** Why a waiter, by name, stands with a dish in her hands; null while she does not. */
export function waiterWaits(state: GameState): { name: string; words: string } | null {
  if (state.phase !== 'service' && state.phase !== 'closing') return null;
  const worker = state.staff.find(({ id, works }) => works && findWorker(id)!.jobs.includes('deliver'));
  const dishId = worker?.carrying?.dishId;
  if (!dishId || worker.task || passHasRoom(state, worker) || dueOrders(state, worker).some(o => o.dishId === dishId)) return null;
  return { name: findWorker(worker.id)!.name, words: 'чекає: видача заповнена' };
}

/** Why the kitchen helper, by name, stands with a prep tray; null while she does not. */
export function assistantWaits(state: GameState): { name: string; words: string } | null {
  if (state.phase !== 'service' && state.phase !== 'closing') return null;
  const worker = state.staff.find(({ id, works }) => works && findWorker(id)!.jobs.includes('chop'));
  if (!worker?.carrying?.prep || worker.task || !ownerOf(state, 'cutting-board')) return null;
  return { name: findWorker(worker.id)!.name, words: 'чекає: дошка зайнята' };
}

type Move = Pick<WorkerTask, 'operationId' | 'targetId' | 'dishId'>;

/**
 * Where a step of a recipe is done now, if it can be: a station nobody else holds. A null step is the
 * pass. The cook's burner is the second one, which leaves Lev his own; he takes the first when that
 * is all there is, and keeps to the one he has walked to (`at`).
 */
function placeFor(state: GameState, worker: WorkerState, step: Step | null, dishId: string, at?: string): Move | null {
  const free = (targetId: string) => { const owner = ownerOf(state, targetId); return !owner || owner === worker; };
  if (step === null) return passHasRoom(state, worker) ? { operationId: 'pass', targetId: PASS_ID } : null;
  if (step === 'heat') {
    const open = workingStoves(state).filter(slot => !state.stations[slot] && free(slot));
    const slot = open.find(slot => slot === at) ?? open.at(-1);
    return slot ? { operationId: 'heat', targetId: slot } : null;
  }
  if (step === 'chop') return free('cutting-board') ? { operationId: CHOP_ID, targetId: 'cutting-board' } : null;
  if (step === 'plate' && !state.wares[wareOf(dishId)].clean) return null;
  return free('counter') ? { operationId: step === 'mix' ? 'mix' : 'assemble', targetId: 'counter' } : null;
}

/** Whether the hired help can still bring back a clean ware of this kind: a washer, with what to wash or somebody to bring it. */
function helpWashes(state: GameState, kind: WareKind): boolean {
  const onShift = (job: WorkerJob) => state.staff.some(({ works, jobs }) => works && jobs.includes(job));
  return onShift('wash') && (onShift('carry') || state.wares[kind].dirty + state.drainer[kind] > 0);
}

/**
 * Whether the dish in his hands can get no ware while Lev is spent: none is clean or in the
 * dishwasher, and the help can wash none.
 */
const neverPlated = (state: GameState, food: NonNullable<WorkerState['carrying']>) =>
  nextStep(food) === 'plate' && !state.wares[wareOf(food.dishId)].clean && !state.dishwasher?.[wareOf(food.dishId)]
  && isSpent(state) && !helpWashes(state, wareOf(food.dishId))
  && !state.characters.some(({ task }) => task && isSinkWork(task.operationId));

/** Whether Lev can begin an order now: he has work time left, is not on a break and nothing is on his hands. */
function headCookFree(state: GameState): boolean {
  const head = state.characters.find(({ id }) => id === 'hero-1')!;
  return !isSpent(state) && !breakLeftTicks(state) && !head.task && !head.walk?.targetId && !head.carrying;
}

/** Why the cook, by name, stands with food in his hands; null while he does not. Lev's pans are Lev's to lift. */
export function cookWaits(state: GameState): { for: 'burner' | 'board' | 'counter' | 'ware' | 'pass'; name: string; words: string } | null {
  if (state.phase !== 'service' && state.phase !== 'closing') return null;
  const worker = state.staff.find(({ id, works }) => works && isCook(id));
  if (!worker?.carrying || worker.task) return null;
  const { dishId } = worker.carrying, step = nextStep(worker.carrying);
  if (placeFor(state, worker, step, dishId)) return null;
  const { name } = findWorker(worker.id)!;
  if (step === null) return { for: 'pass', name, words: 'чекає: видача заповнена' };
  if (step === 'heat') return { for: 'burner', name, words: `чекає: ${workingStoves(state).length > 1 ? 'обидві конфорки зайняті' : 'плита зайнята'}` };
  if (step === 'chop') return { for: 'board', name, words: 'чекає: дошка зайнята' };
  if (step === 'plate' && !state.wares[wareOf(dishId)].clean) return { for: 'ware', name, words: `чекає: ${NO_WARE_WORDS[noWare(dishId)].toLowerCase()}` };
  return { for: 'counter', name, words: 'чекає: стільниця зайнята' };
}

/** The order Lev is on his way to collect, from its source or as a portion from the shelf. */
function headClaim(state: GameState, open: ReturnType<typeof openOrders>) {
  const head = state.characters.find(({ id }) => id === 'hero-1')!;
  if (head.carrying) return undefined;
  if (head.walk?.targetId === 'shelf' && !state.aside && !head.load) return open.find(({ prepared }) => prepared);
  return open.find(({ orderId }) => orderId === head.task?.guestId);
}

/**
 * What the cook does next, at `at` only when he has just arrived there: take the food in his hands
 * on, or begin the first order he knows for which there is no food and will be a ware. A new order
 * is Lev's for `COOK_WAIT_TICKS` while Lev is free, unless the cook has already set off for that
 * dish (`claimed`). The order Lev is walking to collect stays his, with its products and its ware,
 * even if the cook would touch them first. Call with no task of his own, or it would count against itself.
 */
function cookMove(state: GameState, worker: WorkerState, at?: string, claimed?: string): Move | null {
  const here = (move: Move | null) => move && (!at || move.targetId === at) ? move : null;
  const { carrying } = worker;
  if (carrying) return here(placeFor(state, worker, nextStep(carrying), carrying.dishId, at));
  const known = cookDishes(state, worker.id);
  const free = unitsOf(state.batches);
  const lev = state.characters[0]!;
  const yields = headCookFree(state);
  const finishing = !isSpent(state) && !breakLeftTicks(state) && (lev.carrying ||
    Object.values(state.stations).some(pan => pan && !pan.food.byStaff));
  const open = openOrders(state);
  const claim = headClaim(state, open);
  if (claim && !claim.prepared) holdFor(state, free, claim.dishId);
  for (const order of familyFirst(open, state)) {
    const { dishId, prepared, waitedTicks } = order;
    if (order === claim || !known.includes(dishId)) continue;
    if ((dishId === 'tea' && !kettleAvailable(state)) || !wareSpare(state, dishId, claim && wareOf(claim.dishId) === wareOf(dishId) ? 1 : 0)) continue;
    if ((yields || (finishing && order === open[0])) && dishId !== claimed && waitedTicks < COOK_WAIT_TICKS) continue;
    if (prepared) {
      if (!state.aside && !ownerOf(state, 'shelf') && (!at || at === 'shelf')) return { operationId: 'portion', targetId: 'shelf', dishId };
      continue;
    }
    const recipe = takePortion(state, new Map(free), dishId);
    if (!recipe) continue;
    const targetId = pickupStops(dishId, recipe.ingredients)[0]!;
    if ((!at || at === targetId) && !ownerOf(state, targetId)) return { operationId: 'take', targetId, dishId };
  }
  return null;
}

/** Judged on arrival, like a hero's: what he came for may have been done or called off meanwhile. */
function cookArrives(state: GameState, worker: WorkerState): StaffEvent[] {
  const { targetId, dishId: claimed } = worker.task!;
  worker.task = null;
  const move = cookMove(state, worker, targetId, claimed);
  if (!move) return [];
  if (move.operationId === 'pass') {
    const { dishId } = worker.carrying!;
    state.pass.push(worker.carrying!);
    worker.carrying = null;
    return [{ type: 'WORKER_DONE', workerId: worker.id, operationId: 'cook', count: 1, dishId }];
  }
  if (move.operationId === 'portion') {
    worker.carrying = { ...takePrep(state, move.dishId!), byStaff: true };
    return [];
  }
  if (move.operationId === 'take') {
    const recipe = takePortion(state, unitsOf(state.batches), move.dishId!)!;
    worker.carrying = { ...takeFood(state, move.dishId!, recipe), byStaff: true };
    worker.task = { operationId: 'take', targetId, stage: 'working', progress: 0 };
    return [];
  }
  if (move.operationId === 'heat') {
    const food = worker.carrying!;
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
    const { doneness } = heatOf(pan, state.tick, state.skills, burnerOf(state, slot));
    if (doneness === null) return [];
    state.stations[slot] = null;
    worker.carrying = { ...pan.food, stepsDone: pan.food.stepsDone + 1, doneness };
    worker.task = null;
    return [];
  }
  const total = workOf(task.operationId, state.items);
  task.progress = Math.min(total, task.progress + progressRate(state, worker, findOperation(task.operationId)!.passiveRate));
  if (task.progress < total) return [];
  worker.task = null;
  advanceFood(state, worker.carrying!, total);
  return [];
}

function assistantArrives(state: GameState, worker: WorkerState) {
  const task = worker.task!;
  const prep = state.assistantPrep;
  if (!prep || prep.dishId !== task.dishId || assistantPrepCount(state, prep.dishId, prep.count) < 1) {
    worker.task = null;
    return;
  }
  worker.carrying = takeForPrep(state, prep.dishId, 1, true);
  delete task.dishId;
  task.stage = 'working';
}

/** Staff finish the paid route even if the order goes away. */
function collect(state: GameState, worker: WorkerState): StaffEvent[] {
  const task = worker.task!;
  if (task.stage === 'walking') {
    if (worker.walk) return [];
    if (worker.carrying) task.stage = 'working';
    else if (worker.id === 'assistant-1') assistantArrives(state, worker);
    else return cookArrives(state, worker);
    return [];
  }
  if (++task.progress < workOf('take', state.items)) return [];
  if (task.targetId === 'dry-shelf' && paidStops(worker.carrying!).includes('fridge')) {
    if (ownerOf(state, 'fridge')) { task.progress--; return []; }
    setOff(state, worker, { operationId: 'take', targetId: 'fridge' });
  } else worker.task = null;
  return [];
}

function takeJob(state: GameState, worker: WorkerState): StaffEvent[] {
  // Finish washing before starting another job.
  if (worker.id === 'assistant-1' && !worker.carrying && worker.jobs.includes('wash') && sinkAwaits(state) && !nextAtSink(state) && (hasWashedWare(state) || state.dishwasher?.remaining === 0)) {
    if (!ownerOf(state, 'drainer')) setOff(state, worker, { operationId: 'stack', targetId: 'drainer' });
    return [];
  }
  // With ware in his hands he only takes more off the tables, or puts it on the rack.
  if (worker.load) {
    const tableId = worker.load.length < HANDS_LOAD ? openTable(state) : undefined;
    if (tableId && setOff(state, worker, { operationId: 'clear', targetId: tableId })) return [];
    return setOff(state, worker, { operationId: 'shelve', targetId: 'rack' }) && !worker.walk ? porterArrives(state, worker) : [];
  }
  // A carried dish must reach its destination before any new job can begin.
  const jobs = worker.carrying && worker.jobs.includes('deliver') ? ['deliver' as const] : worker.carrying?.prep ? ['chop' as const] : worker.jobs;
  for (const job of jobs) {
    if (job === 'cook') {
      // Lev may have plated into the last ware first: the dish is thrown out, so as not to hold up the rest.
      if (worker.carrying && neverPlated(state, worker.carrying)) {
        writeOff(state, worker.carrying);
        worker.carrying = null;
      }
      const move = cookMove(state, worker);
      if (move && setOff(state, worker, move)) return !worker.walk ? cookArrives(state, worker) : [];
    } else if (job === 'deliver') {
      const food = worker.carrying;
      const tableId = food && dueOrders(state, worker).find(o => o.dishId === food.dishId)?.tableId;
      const move: Move | null = food ? (tableId ? { operationId: 'deliver', targetId: tableId } : passHasRoom(state, worker) ? { operationId: 'return', targetId: PASS_ID } : null)
        : awaitedOnPass(state, worker).length > comingToPass(state, worker, false) ? { operationId: 'pickup', targetId: PASS_ID } : null;
      if (move && setOff(state, worker, move)) return !worker.walk ? waiterArrives(state, worker) : [];
    } else if (job === 'order') {
      // A table Mira is walking to is hers.
      const guest = state.guests.find(g => g.phase === 'ordering' && g.tableId && mira(state).walk?.targetId !== g.tableId && ![...state.characters, ...state.staff].some(actor => actor.task?.targetId === g.tableId));
      if (guest?.tableId && setOff(state, worker, { operationId: 'order', targetId: guest.tableId })) return !worker.walk ? waiterArrives(state, worker) : [];
    } else if (job === 'chop') {
      if (worker.carrying) {
        if (!ownerOf(state, 'cutting-board')) setOff(state, worker, { operationId: CHOP_ID, targetId: 'cutting-board' });
        return [];
      }
      const prep = state.assistantPrep;
      if (!prep || assistantPrepCount(state, prep.dishId, prep.count) < 1) continue;
      const targetId = pickupStops(prep.dishId, findDish(prep.dishId)!.ingredients)[0]!;
      if (!ownerOf(state, targetId) && setOff(state, worker, { operationId: 'take', targetId, dishId: prep.dishId })) {
        if (!worker.walk) assistantArrives(state, worker);
        return [];
      }
    } else if (job === 'clear') {
      const tableId = openTable(state);
      if (tableId && setOff(state, worker, { operationId: job, targetId: tableId })) return [];
    } else if (job === 'carry') {
      if (state.rack.plate + state.rack.cup && sinkAwaits(state) && setOff(state, worker, { operationId: 'fetch', targetId: 'rack' })) {
        return !worker.walk ? porterArrives(state, worker) : [];
      }
    } else if (nextAtSink(state)) {
      if (sinkAwaits(state) && setOff(state, worker, { operationId: 'wash', targetId: 'sink' })) return [];
    } else if (sinkAwaits(state) && (hasWashedWare(state) || state.dishwasher?.remaining === 0) && !ownerOf(state, 'drainer')) {
      if (setOff(state, worker, { operationId: 'stack', targetId: 'drainer' })) return [];
    }
  }
  return [];
}

/** The helper at the rack or the sink: he puts his load down, or takes one and sets off with it. */
function porterArrives(state: GameState, worker: WorkerState): StaffEvent[] {
  const { operationId } = worker.task!;
  worker.task = null;
  if (operationId === 'shelve') {
    returnLoad(state, worker);
    return [];
  }
  if (operationId === 'drop') return [{ type: 'WORKER_DONE', workerId: worker.id, operationId: 'carry', count: unloadAtSink(state, worker) }];
  // Judged on arrival: the sink may have been taken, or the rack emptied.
  if (!sinkAwaits(state) || !takeFromRack(state, worker)) return [];
  if (!setOff(state, worker, { operationId: 'drop', targetId: 'sink' })) {
    returnLoad(state, worker);
    return [];
  }
  return worker.walk ? [] : porterArrives(state, worker);
}

function waiterArrives(state: GameState, worker: WorkerState): StaffEvent[] {
  const { targetId, operationId } = worker.task!;
  worker.task = null;
  if (operationId === 'pickup') {
    const wanted = awaitedOnPass(state, worker)[0];
    if (wanted) worker.carrying = state.pass.splice(state.pass.indexOf(wanted), 1)[0]!;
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
  if (worker.task!.operationId === 'take') return collect(state, worker);
  if (isCook(worker.id)) return cook(state, worker);
  if (['order', 'pickup', 'deliver', 'return'].includes(worker.task!.operationId)) return worker.walk ? [] : waiterArrives(state, worker);
  if (['shelve', 'fetch', 'drop'].includes(worker.task!.operationId)) return worker.walk ? [] : porterArrives(state, worker);
  const task = worker.task!;
  if (worker.id === 'assistant-1' && task.operationId === CHOP_ID) {
    if (worker.walk) return [];
    if (task.stage === 'walking') { task.stage = 'working'; return []; }
    const total = workOf(CHOP_ID, state.items);
    task.progress = Math.min(total, task.progress + progressRate(state, worker, findOperation(CHOP_ID)!.passiveRate));
    if (task.progress < total) return [];
    const food = worker.carrying!;
    storePrep(state, food.dishId, food.prep!, 0, total);
    worker.carrying = null;
    worker.task = null;
    return [{ type: 'WORKER_DONE', workerId: worker.id, operationId: 'chop', count: 1 }];
  }
  if (task.stage === 'walking') {
    if (!worker.walk) task.stage = 'working';
    return [];
  }
  if (task.operationId === 'stack') {
    const total = workOf('stack', state.items);
    task.progress = Math.min(total, task.progress + progressRate(state, worker, findOperation('stack')!.passiveRate));
    if (task.progress < total) return [];
    worker.task = null;
    unloadDishwasher(state);
    stackWare(state);
    return [];
  }
  const job = task.operationId as 'clear' | 'wash';
  const done = (count: number): StaffEvent => ({ type: 'WORKER_DONE', workerId: worker.id, operationId: job, count });
  if (job === 'wash' && loadDishwasher(state)) {
    worker.task = null;
    return [{ type: 'DISHWASHER_STARTED' }, done(state.dishwasher!.plate + state.dishwasher!.cup)];
  }
  const total = workOf(job, state.items);
  task.progress = Math.min(total, task.progress + progressRate(state, worker, findOperation(job)!.passiveRate));
  if (task.progress < total) return [];
  worker.task = null;
  // The other hero may have done it first: a lined up job or the dishwasher takes no notice of him.
  if (job === 'wash') {
    const washed = !!nextAtSink(state);
    washAtSink(state);
    return washed ? [done(1)] : [];
  }
  const dirty = !!state.tableWares[task.targetId];
  pickUpFromTable(state, worker, task.targetId);
  return dirty ? [done(1)] : [];
}

/** Runs at the end of a tick, after the heroes, so their lined up jobs come first. */
export function advanceStaff(state: GameState): StaffEvent[] {
  if (state.phase !== 'service' && state.phase !== 'closing') return [];
  return state.staff.filter(worker => worker.works).flatMap(worker => {
    if (worker.task && worker.walk && !stillWanted(state, worker)) {
      worker.task = null;
      cancelWalk(state, worker);
    }
    const events = worker.task ? work(state, worker) : [];
    if (!worker.task) events.push(...takeJob(state, worker));
    worker.xp += events.filter(event => event.type === 'WORKER_DONE').length;
    worker.level = workerLevel(worker.xp);
    return events;
  });
}
