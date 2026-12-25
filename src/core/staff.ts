// Hired staff (TR §3.3 «T23 helper»): who is on the payroll and on the shift, and the work he takes
// by himself. His walk and task are his reservations, like a hero's.
import { findOperation } from '../content/operations.ts';
import { findWorker, type WorkerJob } from '../content/staff.ts';
import { ownerOf, paths } from './movement.ts';
import { workOf } from './tasks.ts';
import { clearTable, hasDirtyWare, loadDishwasher, washWare } from './wares.ts';
import type { GameState, WorkerState } from './state.ts';

export type StaffRejection = 'wrong-phase' | 'skill-locked' | 'unknown-worker' | 'already-hired' | 'not-hired';

export type StaffEvent =
  | { type: 'WORKER_HIRED' | 'WORKER_DISMISSED'; workerId: string }
  | { type: 'SHIFT_SET'; workerId: string; works: boolean }
  /** `count` is the tables cleared, or the plates and cups washed. */
  | { type: 'WORKER_DONE'; workerId: string; operationId: WorkerJob; count: number }
  | { type: 'DISHWASHER_STARTED' };

/** A new worker is on the next shift. Hiring costs nothing; the wage is paid at the end of a day. */
export function hireWorker(state: GameState, workerId: string): StaffEvent[] | StaffRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const worker = findWorker(workerId);
  if (!worker) return 'unknown-worker';
  if (!state.skills.includes(worker.requires)) return 'skill-locked';
  if (state.staff.some(({ id }) => id === workerId)) return 'already-hired';
  state.staff.push({ id: workerId, works: true, cell: { ...worker.startCell }, walk: null, task: null });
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

/** The station of the job of this kind that nobody holds, or undefined. */
const openJob: Record<WorkerJob, (state: GameState) => string | undefined> = {
  // A walk to a table reserves nothing, so only a task holds one.
  clear: state => Object.keys(state.tableWares).find(tableId => state.tableWares[tableId]
    && ![...state.characters, ...state.staff].some(({ task }) => task?.targetId === tableId)),
  wash: state => hasDirtyWare(state) && !ownerOf(state, 'sink') ? 'sink' : undefined,
};

function takeJob(state: GameState, worker: WorkerState): void {
  for (const operationId of findWorker(worker.id)!.jobs) {
    const targetId = openJob[operationId](state);
    if (!targetId) continue;
    // He crosses both zones.
    const path = paths.pathToEntry(worker.cell, targetId)?.slice(1);
    if (!path) continue;
    worker.walk = path.length ? { targetId, path, stepTicks: 0 } : null;
    worker.task = { operationId, targetId, stage: path.length ? 'walking' : 'working', progress: 0 };
    return;
  }
}

/** One tick at his task, at the passive rate. Work starts on the tick after arrival, as a hero's does. */
function work(state: GameState, worker: WorkerState): StaffEvent[] {
  const task = worker.task!;
  if (task.stage === 'walking') {
    if (!worker.walk) task.stage = 'working';
    return [];
  }
  const done = (count: number): StaffEvent => ({ type: 'WORKER_DONE', workerId: worker.id, operationId: task.operationId, count });
  if (task.operationId === 'wash' && loadDishwasher(state)) {
    worker.task = null;
    return [{ type: 'DISHWASHER_STARTED' }, done(state.dishwasher!.plate + state.dishwasher!.cup)];
  }
  const total = workOf(task.operationId, state.items);
  task.progress = Math.min(total, task.progress + findOperation(task.operationId)!.passiveRate);
  if (task.progress < total) return [];
  worker.task = null;
  // The other hero may have done it first: a lined up job or the dishwasher takes no notice of him.
  if (task.operationId === 'wash') return washWare(state) ? [done(1)] : [];
  const dirty = !!state.tableWares[task.targetId];
  clearTable(state, task.targetId);
  return dirty ? [done(1)] : [];
}

/** Runs at the end of a tick, after the heroes, so their lined up jobs come first. */
export function advanceStaff(state: GameState): StaffEvent[] {
  if (state.phase !== 'service' && state.phase !== 'closing') return [];
  return state.staff.filter(worker => worker.works).flatMap(worker => {
    const events = worker.task ? work(state, worker) : [];
    if (!worker.task) takeJob(state, worker);
    return events;
  });
}
