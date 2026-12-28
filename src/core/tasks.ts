// Station tasks (TR §3.3, T11). A task is plain saved data: it holds its station from the order
// until it ends, and ticks advance its progress.
import { handWorkRate } from './breakdowns.ts';
import { AUTO_STOP_LIST, writeBoard } from './board.ts';
import { items } from '../content/items.ts';
import { findOperation } from '../content/operations.ts';
import { cancelWalk, orderWalk, ownerOf, setOut, type WalkRejection } from './movement.ts';
import { pickupFor, type OrderEvent } from './orders.ts';
import { canWarn, warnGuest, type GuestEvent } from './guests.ts';
import { prepDishes, ASSEMBLE_ID, MIX_ID, TAKE_ID, counterOperation, assembleRejection, CHOP_ID, chopRejection, finishPrep, finishStep, paidStops, prepQuote, prepStops, takeForPrep, takeFood, type AssembleRejection, type PrepRejection, type RecipeEvent, type StartRejection } from './recipes.ts';
import { handsHoldWare, pickUpFromTable, roundSize, sinkJob, stackWare, takesFromRack, unloadAtSink, unloadDishwasher, useRack, washAtSink, type WareEvent } from './wares.ts';
import { RACK_ENTRY_ID } from '../content/heroes.ts';
import { breakLeftTicks, isSpent } from './shift.ts';
import { HANDS_LOAD, worksAt, type CharacterState, type GameState, type HeroId, type QueuedTask, type TaskMode, type TaskState } from './state.ts';

export type TaskEvent =
  | { type: 'INGREDIENTS_TAKEN'; characterId: HeroId; dishId: string; portions: number }
  | { type: 'TASK_ASSIGNED'; characterId: HeroId; operationId: string }
  | { type: 'TASK_CANCELLED'; characterId: HeroId; operationId: string }
  | { type: 'TASK_MODE_CHANGED'; characterId: HeroId; mode: TaskMode }
  | { type: 'TASK_BOOSTED'; characterId: HeroId }
  | { type: 'TASK_COMPLETED'; characterId: HeroId; operationId: string }
  /** Another dirty table joins Mira's round. */
  | { type: 'STOP_ADDED'; characterId: HeroId; targetId: string }
  | { type: 'TASK_QUEUED' | 'TASK_UNQUEUED'; characterId: HeroId; operationId: string }
  | { type: 'TASK_QUEUE_SKIPPED'; characterId: HeroId; targetId: string; reason: TaskRejection };

export type QueueRejection = 'target-reserved' | 'skill-locked' | 'other-hero' | 'no-task' | 'queue-full' | 'not-hall-work' | 'not-kitchen-work' | 'unknown-target' | 'duplicate-task' | 'nothing-to-clear' | 'no-board' | 'nothing-to-wash' | 'nothing-to-cook' | 'spent' | 'hands-full';

export type TaskRejection = 'spent' | 'unknown-operation' | 'no-task' | 'not-manual' | WalkRejection | StartRejection | AssembleRejection | PrepRejection | 'nothing-to-wash' | 'nothing-to-clear' | 'no-board' | 'nothing-to-warn' | 'hands-full';

export const WARN_ID = 'warn';
const WASH_ID = 'wash';
const STACK_ID = 'stack';
/** Warnings, stacking and pickup take their own time. Literal IDs avoid the recipes import cycle. */
export const HANDLESS_WORK: readonly string[] = [WARN_ID, STACK_ID, 'take'];
/** Washing and stacking are one job at the sink. */
export const isSinkWork = (operationId: string): boolean => operationId === WASH_ID || operationId === STACK_ID;
/** What can be lined up behind another task: Mira's by D11 and Lev's by F09. */
export const HALL_WORK: readonly string[] = ['clear', 'board'];
// Literal IDs: the modules that name them import this one.
export const KITCHEN_WORK: readonly string[] = ['chop', 'assemble', 'wash'];
export const queueRules: Readonly<Record<HeroId, { skill: string; work: readonly string[] }>> = {
  'hero-1': { skill: 'F09', work: KITCHEN_WORK },
  'hero-2': { skill: 'D11', work: HALL_WORK },
};

/**
 * Progress units of one finished operation: less of a chop with a better knife, and half as much
 * again for each further portion of a prep (TUNE).
 */
export function workOf(operationId: string, owned: readonly string[], portions = 1): number {
  const { work } = findOperation(operationId)!;
  if (operationId !== CHOP_ID) return work;
  const cut = items.reduce((sum, item) => owned.includes(item.id) ? sum + (item.chopCutPercent ?? 0) : sum, 0);
  const one = Math.round(work * (100 - cut) / 100);
  return one + (portions - 1) * Math.round(one / 2);
}

/** Only the active hero in focus view can work by hand, so there is at most one manual task. */
function handsOn(state: GameState, character: CharacterState): boolean {
  return state.view === 'focus' && state.activeCharacterId === character.id;
}

/** Changes a working task's mode. Leaving manual drops the boost and keeps the progress. */
function setMode(character: CharacterState, mode: TaskMode): TaskEvent[] {
  const { task } = character;
  if (!task || task.stage !== 'working' || task.mode === mode || (mode === 'manual' && HANDLESS_WORK.includes(task.operationId))) return [];
  task.mode = mode;
  task.boostTicks = 0;
  return [{ type: 'TASK_MODE_CHANGED', characterId: character.id, mode }];
}

/**
 * Gives a hero the operation: reserves its station and sends the hero there, replacing any other
 * walk or task. Asking again for the task the hero already has takes it back into their hands.
 */
export function assignTask(state: GameState, character: CharacterState, operationId: string, targetId?: string): TaskEvent[] | TaskRejection {
  const operation = findOperation(operationId);
  if (!operation) return 'unknown-operation';
  let stationId = targetId ?? operation.stationIds[0]!;
  if (!operation.stationIds.includes(stationId)) return 'unknown-target';
  if (!worksAt(character.id, stationId)) return 'other-hero';
  if (operationId === TAKE_ID) return assignPickup(state, character, stationId);
  if (operationId === 'board' && (!state.items.includes('chalkboard') || state.items.includes(AUTO_STOP_LIST))) return 'no-board';
  const { task } = character;
  // A tap for either part of the sink job goes on with what is left of it.
  if (isSinkWork(operationId)) {
    if (task && isSinkWork(task.operationId)) return handsOn(state, character) ? setMode(character, 'manual') : [];
    const job = sinkJob(state, character);
    if (!job) return 'nothing-to-wash';
    if (job === WASH_ID && isSpent(state)) return 'spent';
    operationId = job;
    stationId = findOperation(job)!.stationIds[0]!;
  }
  if (task && task.targetId === stationId && (task.operationId === operationId || ([ASSEMBLE_ID, MIX_ID].includes(task.operationId) && [ASSEMBLE_ID, MIX_ID].includes(operationId)))) return handsOn(state, character) ? setMode(character, 'manual') : [];
  // Another dirty table before the rack is one more stop, not a change of mind.
  const onRound = operationId === 'clear' && (task?.operationId === 'clear' || !!character.load);
  if (operationId === 'clear') {
    if (character.carrying) return 'hands-full';
    if (!state.tableWares[stationId]) return 'nothing-to-clear';
    // A walk to a table reserves nothing, but two heroes cannot clear one.
    if ([...state.characters, ...state.staff].some(other => other !== character && other.task?.targetId === stationId)) return 'target-reserved';
    if (character.stops?.includes(stationId)) return [];
    if (roundSize(character) >= HANDS_LOAD) return 'hands-full';
    if (task?.operationId === 'clear') {
      (character.stops ??= []).push(stationId);
      return [{ type: 'STOP_ADDED', characterId: character.id, targetId: stationId }];
    }
  } else if (handsHoldWare(character)) return 'hands-full';
  let guestId: string | undefined;
  if (operationId === WARN_ID) {
    const guest = state.guests.find(g => g.tableId === stationId);
    if (!state.skills.includes('D04') || !guest || !canWarn(guest)) return 'nothing-to-warn';
    guestId = guest.id;
  }
  let dishId: string | null = null;
  const refused = ((): TaskRejection | null => {
    if (operationId === ASSEMBLE_ID || operationId === MIX_ID) {
      // A busy counter is the better reason than the dish its owner is already making.
      const owner = ownerOf(state, stationId);
      if (owner && owner !== character) return 'target-reserved';
      const reason = assembleRejection(state, character);
      if (reason) return reason;
      dishId = character.carrying!.dishId;
      operationId = counterOperation(character.carrying!);
    }
    if (operationId === CHOP_ID) {
      const reason = chopRejection(character);
      if (reason) return reason;
      dishId = character.carrying!.dishId;
    }
    return null;
  })();
  if (refused) return refused;
  // A hero already walking to the station keeps that walk.
  if (character.walk?.targetId !== stationId) {
    const ordered = orderWalk(state, character, stationId);
    if (typeof ordered === 'string') return ordered;
  }
  // Other work in place of the current one also drops what was to follow it.
  if (!onRound) delete character.queued;
  delete character.stops;
  const working = !character.walk;
  if (working && operationId === WASH_ID) unloadAtSink(state, character);
  const mode = working && !HANDLESS_WORK.includes(operationId) && handsOn(state, character) ? 'manual' : 'passive';
  const portions = operationId === CHOP_ID ? character.carrying?.prep?.costsMinor.length : undefined;
  character.task = { operationId, targetId: stationId, stage: working ? 'working' : 'walking', mode, progress: 0, boostTicks: 0, boosted: 0, dishId, ...(guestId && { guestId }), ...(portions && { portions }) };
  return [{ type: 'TASK_ASSIGNED', characterId: character.id, operationId }];
}

type Pickup = Exclude<ReturnType<typeof pickupFor>, string>;

/** A walk names the guest but holds no stock or ware. A tap from the first stop touches it at once. */
function assignPickup(state: GameState, hero: CharacterState, source: string): TaskEvent[] | WalkRejection | StartRejection | 'hands-full' {
  const pickup = pickupFor(state, hero, source);
  if (typeof pickup === 'string') return pickup;
  const targetId = pickup.stops[0]!;
  if (hero.walk?.targetId !== targetId) {
    const ordered = orderWalk(state, hero, targetId);
    if (typeof ordered === 'string') return ordered;
  }
  delete hero.queued;
  hero.task = { operationId: TAKE_ID, targetId, stage: 'walking', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0,
    dishId: pickup.order.dishId, guestId: pickup.order.guestId };
  const events: TaskEvent[] = [{ type: 'TASK_ASSIGNED', characterId: hero.id, operationId: TAKE_ID }];
  if (!hero.walk) events.push(beginPickup(state, hero, pickup));
  return events;
}

function beginPickup(state: GameState, hero: CharacterState, pickup: Pickup) {
  hero.carrying = takeFood(state, pickup.order.dishId, pickup.recipe);
  delete hero.task!.guestId;
  hero.task!.stage = 'working';
  return { type: 'INGREDIENTS_TAKEN' as const, characterId: hero.id, dishId: hero.carrying.dishId, portions: 1 };
}

/** A priority change can send him to the other end of the products before he touches either. */
export function redirectPickup(state: GameState): (TaskEvent | OrderEvent | WareEvent)[] {
  const hero = state.characters.find(({ id }) => id === 'hero-1')!;
  const { task } = hero;
  if (task?.operationId !== TAKE_ID || !task.guestId) return [];
  const first = state.orders[0]!;
  if (first.guestId === task.guestId || (first.dishId === 'tea') !== (task.targetId === 'tea-corner')) return [];
  const result = assignPickup(state, hero, task.targetId);
  if (typeof result !== 'string') return result;
  return [...cancelTask(state, hero), { type: 'ACTION_SKIPPED', characterId: hero.id, targetId: task.targetId, reason: result }];
}

/** Check again at first touch. If someone else started this order, never take the next one instead. */
function touchPickup(state: GameState, hero: CharacterState): OrderEvent | TaskEvent | null {
  const task = hero.task!;
  if (task.portions && !hero.carrying) {
    const quote = prepQuote(state, hero, task.dishId!, task.portions);
    if (quote.rejection) {
      hero.task = null;
      return { type: 'ACTION_SKIPPED', characterId: hero.id, targetId: task.targetId, reason: quote.rejection };
    }
    const first = prepStops(task.dishId!, quote.swapped)[0]!;
    if (first !== task.targetId) {
      task.targetId = first;
      setOut(state, hero, first);
      return null;
    }
    hero.carrying = takeForPrep(state, task.dishId!, task.portions);
    task.stage = 'working';
    return { type: 'INGREDIENTS_TAKEN', characterId: hero.id, dishId: task.dishId!, portions: task.portions };
  }
  if (!task.guestId) {
    task.stage = 'working';
    return null;
  }
  const pickup = pickupFor(state, hero, task.targetId);
  if (typeof pickup === 'string' || pickup.order.guestId !== task.guestId) {
    hero.task = null;
    return { type: 'ACTION_SKIPPED', characterId: hero.id, targetId: task.targetId, reason: typeof pickup === 'string' ? pickup : 'nothing-to-cook' };
  }
  // A change in substitutes can move the first stop while Lev is walking.
  if (pickup.stops[0] !== task.targetId) {
    task.targetId = pickup.stops[0]!;
    setOut(state, hero, task.targetId);
    return null;
  }
  return beginPickup(state, hero, pickup);
}

/** Collect the requested portions before heading to the board. */
export function assignPrep(state: GameState, character: CharacterState, dishId: string, portions: number): TaskEvent[] | TaskRejection {
  if (!worksAt(character.id, 'cutting-board')) return 'other-hero';
  const { task } = character;
  if (task?.portions === portions && task.dishId === dishId) return handsOn(state, character) ? setMode(character, 'manual') : [];
  const quote = prepQuote(state, character, dishId, portions);
  if (quote.rejection) return quote.rejection;
  const targetId = prepStops(dishId, quote.swapped)[0]!;
  if (character.walk?.targetId !== targetId) {
    const ordered = orderWalk(state, character, targetId);
    if (typeof ordered === 'string') return ordered;
  }
  delete character.queued;
  character.task = { operationId: TAKE_ID, targetId, stage: 'walking', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId, portions };
  const events: TaskEvent[] = [{ type: 'TASK_ASSIGNED', characterId: character.id, operationId: TAKE_ID }];
  const touched = !character.walk && touchPickup(state, character);
  if (touched && touched.type === 'INGREDIENTS_TAKEN') events.push(touched);
  return events;
}

/** Drops the task and its progress, which releases the station. A begun step is still finished. */
export function cancelTask(state: GameState, character: CharacterState): (TaskEvent | WareEvent)[] {
  const { task } = character;
  if (!task) return [];
  if (task.stage === 'walking') cancelWalk(state, character);
  character.task = null;
  delete character.queued;
  delete character.stops;
  return [{ type: 'TASK_CANCELLED', characterId: character.id, operationId: task.operationId },
    // What she has picked up already does not stay in her hands.
    ...handsHoldWare(character) ? takeToRack(state, character) : []];
}

/** Sends a hero to the rack, to put a load down or to take one. One who stands there does so at once. */
export function takeToRack(state: GameState, hero: CharacterState): (TaskEvent | WareEvent)[] {
  return setOut(state, hero, RACK_ENTRY_ID) && !hero.walk ? arriveAtRack(state, hero) : [];
}

/** What a hero does at the rack. What Lev takes off it he carries on to the sink and washes. */
export function arriveAtRack(state: GameState, hero: CharacterState): (TaskEvent | WareEvent)[] {
  const events = useRack(state, hero);
  return events[0]?.type === 'WARE_TAKEN' ? [...events, ...startSinkJob(state, hero)] : events;
}

/**
 * Sends Lev on with whatever is left of the job at the sink. Where a hired washer holds the sink he
 * stays as he is, load and all, until it is tapped.
 */
export function startSinkJob(state: GameState, hero: CharacterState): TaskEvent[] {
  const job = sinkJob(state, hero);
  if (!job) return [];
  const targetId = findOperation(job)!.stationIds[0]!;
  const owner = ownerOf(state, targetId);
  if ((owner && owner !== hero) || !setOut(state, hero, targetId)) return [];
  const working = !hero.walk;
  if (working && job === WASH_ID) unloadAtSink(state, hero);
  const mode = working && job === WASH_ID && handsOn(state, hero) ? 'manual' : 'passive';
  hero.task = { operationId: job, targetId, stage: working ? 'working' : 'walking', mode, progress: 0, boostTicks: 0, boosted: 0, dishId: null };
  return [{ type: 'TASK_ASSIGNED', characterId: hero.id, operationId: job }];
}

/** With a piece on the drainer: on to the next one, or with them all to the stacks. */
function washOn(state: GameState, hero: CharacterState, task: TaskState): TaskEvent[] {
  washAtSink(state);
  if (sinkJob(state, hero) !== 'wash') return startSinkJob(state, hero);
  hero.task = { ...task, progress: 0, boostTicks: 0, boosted: 0 };
  return [{ type: 'TASK_ASSIGNED', characterId: hero.id, operationId: WASH_ID }];
}

/** With a piece just picked up: on to the next table of the round, or with them all to the rack. */
function carryOn(state: GameState, hero: CharacterState): (TaskEvent | WareEvent)[] {
  const targetId = hero.stops?.shift();
  if (!hero.stops?.length) delete hero.stops;
  if (!targetId || !setOut(state, hero, targetId)) return takeToRack(state, hero);
  const working = !hero.walk;
  const mode = working && handsOn(state, hero) ? 'manual' : 'passive';
  hero.task = { operationId: 'clear', targetId, stage: working ? 'working' : 'walking', mode, progress: 0, boostTicks: 0, boosted: 0, dishId: null };
  return [{ type: 'TASK_ASSIGNED', characterId: hero.id, operationId: 'clear' }];
}

/** Why this cannot be lined up behind the hero's task, or null. One job only, of the hero's own kind. */
function queueRejection(state: GameState, character: CharacterState, operationId: string, targetId: string): QueueRejection | null {
  const { skill, work } = queueRules[character.id];
  if (character.id === 'hero-1' && HALL_WORK.includes(operationId)) return 'other-hero';
  if (!state.skills.includes(skill)) return 'skill-locked';
  const { task, queued } = character;
  if (!task) return 'no-task';
  if (queued) return 'queue-full';
  if (!work.includes(operationId)) return character.id === 'hero-1' ? 'not-kitchen-work' : 'not-hall-work';
  if (!findOperation(operationId)!.stationIds.includes(targetId)) return 'unknown-target';
  if (task.operationId === operationId && task.targetId === targetId) return 'duplicate-task';
  // Fetching for a prep goes straight on to this cut.
  if (operationId === CHOP_ID && task.operationId === TAKE_ID && task.portions) return 'duplicate-task';
  if (operationId === 'clear' && character.carrying) return 'hands-full';
  if (operationId === 'clear' && !state.tableWares[targetId]) return 'nothing-to-clear';
  if (operationId === 'clear' && state.staff.some(worker => worker.task?.targetId === targetId)) return 'target-reserved';
  // While she clears, a tap on another table adds it to the round, so there is nothing to line up.
  if (operationId === 'clear' && task.operationId === 'clear') return 'duplicate-task';
  if (operationId === 'board' && (!state.items.includes('chalkboard') || state.items.includes(AUTO_STOP_LIST))) return 'no-board';
  if (operationId === WASH_ID) {
    if (task.operationId === STACK_ID) return 'duplicate-task';
    // A rack load can wait until the food in his hands has been put down.
    if (!sinkJob(state, character) && !(state.rack.plate + state.rack.cup)) return 'nothing-to-wash';
  }
  if (operationId === CHOP_ID && !prepDishes(state).length) return 'nothing-to-cook';
  return null;
}

/** The jobs that can be lined up right now. */
export function followUps(state: GameState, character: CharacterState): QueuedTask[] {
  return queueRules[character.id].work.flatMap(operationId => findOperation(operationId)!.stationIds
    .filter(targetId => !queueRejection(state, character, operationId, targetId))
    .map(targetId => ({ operationId, targetId })));
}

export function queueTask(state: GameState, character: CharacterState, operationId: string, targetId: string): TaskEvent[] | QueueRejection {
  const reason = queueRejection(state, character, operationId, targetId);
  if (reason) return reason;
  character.queued = { operationId, targetId };
  return [{ type: 'TASK_QUEUED', characterId: character.id, operationId }];
}

/** Takes the lined up job off; the current task goes on. */
export function cancelQueued(character: CharacterState): TaskEvent[] | 'nothing-queued' {
  const { queued } = character;
  if (!queued) return 'nothing-queued';
  delete character.queued;
  return [{ type: 'TASK_UNQUEUED', characterId: character.id, operationId: queued.operationId }];
}

/**
 * A hero whose task has ended takes up the lined up job. It is judged now, like a fresh order, and
 * one with nothing left to do is dropped.
 */
export function startQueued(state: GameState): (TaskEvent | WareEvent)[] {
  return state.characters.flatMap((character) => {
    const { task, queued } = character;
    if (queued?.operationId === WASH_ID && task && isSinkWork(task.operationId)) {
      delete character.queued;
      return [];
    }
    // Never interrupt a load, a destination, or Lev's break to start the follow-up.
    if (task || !queued || character.walk?.targetId || (character.id === 'hero-1' && breakLeftTicks(state))) return [];
    if (handsHoldWare(character)) {
      if (queued.operationId !== WASH_ID || isSpent(state)) return [];
      const events = startSinkJob(state, character);
      if (character.task) delete character.queued;
      return events;
    }
    if (queued.operationId === WASH_ID && isSpent(state) && sinkJob(state, character) !== STACK_ID) return [];
    // With nothing waiting at the sink, the washing begins at the rack, which takes free hands.
    if (queued.operationId === WASH_ID && !sinkJob(state, character)) {
      if (character.carrying || state.rack.plate + state.rack.cup > 0 && !takesFromRack(state, character)) return [];
      if (takesFromRack(state, character)) {
        return takeToRack(state, character);
      }
      delete character.queued;
      return [{ type: 'TASK_QUEUE_SKIPPED', characterId: character.id, targetId: queued.targetId, reason: 'nothing-to-wash' }];
    }
    delete character.queued;
    let events = assignTask(state, character, queued.operationId, queued.targetId);
    if (typeof events !== 'string') return events;
    // A held counter or board is waited for only by food that can be worked there once it is free.
    if (events === 'target-reserved') {
      const never = queued.operationId === ASSEMBLE_ID ? assembleRejection(state, character) : queued.operationId === CHOP_ID ? chopRejection(character) : null;
      if (never && never !== 'hands-full') events = never;
    }
    if (events === 'target-reserved' || events === 'hands-full' || events === 'spent') {
      character.queued = queued;
      return [];
    }
    return [{ type: 'TASK_QUEUE_SKIPPED', characterId: character.id, targetId: queued.targetId, reason: events }];
  });
}

export function setPassive(character: CharacterState): TaskEvent[] {
  return setMode(character, 'passive');
}

/** One good stroke. Returns 'not-manual' unless the hero is at work by hand. */
export function stroke(character: CharacterState, state?: GameState): TaskEvent[] | TaskRejection {
  const { task } = character;
  if (!task) return 'no-task';
  if (task.stage !== 'working' || task.mode !== 'manual') return 'not-manual';
  const boostTicks = findOperation(task.operationId)!.boostTicks + (state?.skills.includes('F01') && ['chop', 'assemble', 'mix'].includes(task.operationId) ? 1 : 0);
  if (task.boostTicks === boostTicks) return [];
  task.boostTicks = boostTicks;
  return [{ type: 'TASK_BOOSTED', characterId: character.id }];
}

/** Call after the active hero or the view changed: hands move to whoever is now in front of the player. */
export function followFocus(state: GameState): TaskEvent[] {
  return state.characters.flatMap((character) => setMode(character, handsOn(state, character) ? 'manual' : 'passive'));
}

/** Begin work at the destination, checking stock on first touch. */
function arrive(state: GameState, character: CharacterState): OrderEvent | TaskEvent | null {
  const task = character.task!;
  if (task.operationId === TAKE_ID) return touchPickup(state, character);
  task.stage = 'working';
  if (task.operationId === WASH_ID && isSpent(state)) {
    character.task = null;
    return { type: 'ACTION_SKIPPED', characterId: character.id, targetId: task.targetId, reason: 'spent' };
  }
  if (task.operationId === WASH_ID) unloadAtSink(state, character);
  return null;
}

/** Runs after the walks of a tick. Work starts on the tick after arrival. */
export function advanceTasks(state: GameState): (TaskEvent | RecipeEvent | OrderEvent | GuestEvent | WareEvent)[] {
  const events: (TaskEvent | RecipeEvent | OrderEvent | GuestEvent | WareEvent)[] = [];
  for (const character of state.characters) {
    const { task } = character;
    if (!task) continue;
    if (task.stage === 'walking') {
      if (character.walk) continue;
      const skipped = arrive(state, character);
      if (skipped) events.push(skipped);
      else if (handsOn(state, character)) events.push(...setMode(character, 'manual'));
      continue;
    }
    const { passiveRate, boostRate } = findOperation(task.operationId)!;
    const work = workOf(task.operationId, state.items, task.operationId === CHOP_ID ? task.portions : undefined);
    const boosted = task.boostTicks > 0;
    if (boosted) task.boostTicks -= 1;
    const gain = Math.min(handWorkRate(state, task.targetId, boosted ? boostRate : passiveRate, boosted), work - task.progress);
    task.progress += gain;
    if (boosted) task.boosted += gain;
    if (task.progress < work) continue;
    if (task.operationId === TAKE_ID && task.targetId === 'dry-shelf' && paidStops(character.carrying!).includes('fridge')) {
      if (ownerOf(state, 'fridge')) { task.progress -= 1; continue; }
      task.targetId = 'fridge';
      task.stage = 'walking';
      task.progress = 0;
      setOut(state, character, task.targetId);
      continue;
    }
    character.task = null;
    events.push({ type: 'TASK_COMPLETED', characterId: character.id, operationId: task.operationId });
    if (task.operationId === TAKE_ID && task.portions) {
      const queued = character.queued;
      const result = assignTask(state, character, CHOP_ID);
      if (queued) character.queued = queued;
      if (typeof result !== 'string') events.push(...result);
    } else if (task.portions) {
      const one = workOf(task.operationId, state.items);
      events.push(finishPrep(state, character, { ...task, boosted: Math.round(task.boosted * one / work) }, one));
    } else if (task.dishId && task.operationId !== TAKE_ID) events.push(finishStep(state, character, task, work));
    if (task.operationId === 'board') writeBoard(state);
    if (task.operationId === WASH_ID) events.push(...washOn(state, character, task));
    if (task.operationId === STACK_ID) { stackWare(state); unloadDishwasher(state); }
    if (task.operationId === 'clear') {
      pickUpFromTable(state, character, task.targetId);
      events.push(...carryOn(state, character));
    }
    if (task.guestId) events.push(...warnGuest(state, task.guestId));
  }
  return events;
}
