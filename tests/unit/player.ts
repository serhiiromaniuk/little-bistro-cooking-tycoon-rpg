// One person at the screen, for every headless player (Playtest2 §3): sees the next useful move, taps
// it after a human delay, gives one order at a time and has one hero in front. What came of it is
// measured by the meter, in the ticks of the core.
import { hintOf } from '../../src/core/story';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { dayReport, todayRecord, type LossReason } from '../../src/core/day';
import { fullPatience, mealTicks } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import type { GameState, HeroId } from '../../src/core/state';
import type { LessonId } from '../../src/content/story';
import { HANDLESS_WORK } from '../../src/core/tasks';
import { waresWhole } from '../../src/core/wares';

export interface Habits {
  /** Ticks from seeing a move to tapping it, and so the least time between two orders. */
  reaction: number;
  /** Strokes the work of the hero in front; otherwise all work goes on alone. */
  byHand: boolean;
}
/** The pace that the paybacks and ratios of long games were tuned at. */
export const QUICK: Habits = { reaction: 5, byHand: false };
export const ALONE: Habits = { reaction: 20, byHand: false };
export const BY_HAND: Habits = { reaction: 20, byHand: true };
/** A good stroke every half second keeps the boost of any job going. */
const STROKE_TICKS = 5;
const MINUTE = 600;
/** Nobody stands with food or ware in their hands for longer: by then no hint and no worker will ever move it. */
const STUCK_TICKS = MINUTE;

/** The lessons of each hero's own work. A full pass is anybody's. */
const work: Readonly<Record<HeroId, readonly LessonId[]>> = {
  'hero-1': ['take', 'plate', 'pass', 'load', 'tea', 'products', 'assemble', 'chop', 'rack', 'wash'],
  'hero-2': ['serve', 'return', 'pay', 'order', 'clear'],
};

/**
 * The next move the hints know of, whatever is learned; what a worker on the shift does is left to
 * them. After an order to one hero (`last`) the other's turn comes first, except for a pan that is
 * ready: by urgency alone a full hall would keep Lev standing with food in his hands.
 */
export function nextMove(state: GameState, last?: HeroId): Command | null {
  // Both busy: there is nobody to order about, and the hints need not be asked.
  if (state.phase !== 'morning' && state.characters.every(hero => hero.task || hero.walk?.targetId)) return null;
  const helped = (['clear', 'wash'] as const).filter(id => state.staff.some(worker => worker.works && worker.jobs.includes(id))
    // Ware already in Lev's hands is his to bring to the sink.
    && !(id === 'wash' && state.characters[0]!.load));
  // Forget the lessons in a read-only view, so the story stays as the game left it.
  const hintWithout = (...learned: LessonId[]) => hintOf({ ...state, story: { ...state.story, learned: [...helped, ...learned], hints: true } });
  let hint = hintWithout();
  if (last && hint?.characterId === last && hint.lessonId !== 'take') {
    const other = hintWithout(...work[last]);
    if (other?.characterId && other.characterId !== last) hint = other;
  }
  if (!hint) return null;
  const { lessonId, characterId, targetId, operationId } = hint;
  if (lessonId === 'open') return { type: 'OPEN_BISTRO' };
  if (lessonId === 'discard' && !targetId) return { type: 'DISCARD_FOOD', characterId: characterId! };
  if (!characterId || !targetId) return null;
  // A hint only names moves the core takes.
  return operationId ? { type: 'ASSIGN_TASK', characterId, targetId, operationId } : { type: 'WALK', characterId, targetId };
}

/** `act` is called once a tick, before the step. The player remembers only what they are about to tap. */
export function createPlayer({ reaction, byHand }: Habits) {
  let pending = '', since = 0;
  let last: HeroId | undefined;
  return {
    /** The hero the last order went to. */
    last: () => last,
    act(state: GameState, wanted: Command | null, send: (command: Command) => void) {
      const key = wanted ? JSON.stringify(wanted) : '';
      if (key !== pending) { pending = key; since = state.tick; }
      if (wanted && state.tick - since >= reaction) {
        // The room obeys the hero in front, so an order to the other one takes their portrait first.
        if ('characterId' in wanted && wanted.characterId !== state.activeCharacterId) send({ type: 'SELECT_CHARACTER', characterId: wanted.characterId! });
        send(wanted);
        if ('characterId' in wanted) last = wanted.characterId as HeroId;
        pending = '';
      } else if (byHand && state.tick % STROKE_TICKS === 0) {
        // Lev's work first: the kitchen is what the guests wait for.
        const hero = state.characters.find(({ task }) => task?.stage === 'working' && !HANDLESS_WORK.includes(task.operationId));
        if (hero) send(hero.id === state.activeCharacterId ? { type: 'GESTURE_PROGRESS', characterId: hero.id } : { type: 'SELECT_CHARACTER', characterId: hero.id });
      }
    },
  };
}

/** What is left in the house that no evening may keep: people, food, and jobs or loads nobody will finish. */
export function stranded(state: GameState): string[] {
  const people = [...state.characters, ...state.staff];
  return [
    ...state.guests.map(({ id, phase }) => `guest ${id} ${phase}`),
    ...state.orders.map(({ id }) => `order ${id}`),
    ...state.pass.map(({ dishId }) => `${dishId} on the pass`),
    ...(state.aside ? [`${state.aside.dishId} on the shelf`] : []),
    ...Object.entries(state.stations).flatMap(([slot, pan]) => pan ? [`${pan.food.dishId} on ${slot}`] : []),
    ...people.flatMap(({ id, carrying, load, task, walk }) => [
      ...(carrying ? [`${id} holds ${carrying.dishId}`] : []), ...(load ? [`${id} holds ware`] : []),
      ...(task ? [`${id} is at ${task.operationId}`] : []), ...(walk ? [`${id} is on the way`] : []),
    ]),
    ...state.characters.flatMap(({ id, queued, stops }) => queued || stops?.length ? [`${id} has a job lined up`] : []),
  ];
}

interface Visit { type: GameState['guests'][number]['type']; arrived: number; seated?: number; ordered?: number; served?: number; paid?: number; patienceUsed?: number }

const at = (values: readonly number[], share: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) * share)]! : 0;
};
const seconds = (ticks: number) => +(ticks / 10).toFixed(1);

/** Counts orders, waits and losses of one or many days, from the commands and the events alone. */
export function createMeter() {
  const all: Visit[] = [];
  /** By guest, only of the day being played: the next game has the same ids. */
  const visits = new Map<string, Visit>();
  const lost: Partial<Record<LossReason, number>> = {};
  /** When each order was given, on a clock that runs on from day to day and from game to game. */
  const orderTicks: number[] = [];
  let clock = 0;
  /** Per person, since when they stand with something in their hands, and the longest that lasted. */
  const heldSince = new Map<string, number>();
  let selections = 0, strokes = 0, playedTicks = 0, longestHeld = { ticks: 0, who: '', what: '', day: 0, tick: 0 };
  return {
    command(state: GameState, { type }: Command) {
      if (state.phase === 'evening' || state.phase === 'night') return;
      if (type === 'SELECT_CHARACTER') selections += 1;
      else if (type === 'GESTURE_PROGRESS') strokes += 1;
      else orderTicks.push(clock);
    },
    /** What a command or a step brought. Call right after it. */
    events(state: GameState, events: readonly (DomainEvent | StepEvent)[]) {
      for (const event of events) {
        if (event.type === 'GUEST_ARRIVED') {
          const guest = state.guests.find(({ id }) => id === event.guestId);
          // Whoever is refused at the door is never inside.
          if (!guest) continue;
          const visit: Visit = { type: guest.type, arrived: state.tick };
          visits.set(event.guestId, visit);
          all.push(visit);
        } else if (event.type === 'GUEST_SEATED') visits.get(event.guestId)!.seated = state.tick;
        else if (event.type === 'ORDER_TAKEN') visits.get(event.orderId)!.ordered = state.tick;
        else if (event.type === 'FOOD_SERVED') {
          const visit = visits.get(event.orderId)!, guest = state.guests.find(({ id }) => id === event.orderId);
          visit.served = state.tick;
          // Gone already when the last call came on the same tick.
          if (guest) visit.patienceUsed = Math.max(0, 1 - guest.patience / fullPatience(guest.type, state.day));
        } else if (event.type === 'ORDER_PAID') visits.get(event.orderId)!.paid = state.tick;
        else if (event.type === 'GUEST_LEFT' && event.reason !== 'paid') lost[event.reason] = (lost[event.reason] ?? 0) + 1;
      }
    },
    /** Once a tick, after the step. */
    tick(state: GameState) {
      clock += 1;
      if (state.phase !== 'service' && state.phase !== 'closing') return;
      playedTicks += 1;
      for (const { id, carrying, load, task, walk } of [...state.characters, ...state.staff]) {
        if ((!carrying && !load) || task || walk) { heldSince.delete(id); continue; }
        if (!heldSince.has(id)) heldSince.set(id, state.tick);
        const ticks = state.tick - heldSince.get(id)!;
        if (ticks > longestHeld.ticks) longestHeld = { ticks, who: id, what: carrying?.dishId ?? 'ware', day: state.day, tick: state.tick };
      }
    },
    /** Who stood with a load for too long, or null. */
    stuck: () => longestHeld.ticks > STUCK_TICKS ? `${longestHeld.who} stood with ${longestHeld.what} for ${longestHeld.ticks} ticks until tick ${longestHeld.tick}` : null,
    result() {
      const wait = (from: (visit: Visit) => number | undefined, to: (visit: Visit) => number | undefined) => all.flatMap(visit => {
        const start = from(visit), end = to(visit);
        return start === undefined || end === undefined ? [] : [Math.max(0, end - start)];
      });
      const door = wait(v => v.arrived, v => v.seated), order = wait(v => v.seated, v => v.ordered), food = wait(v => v.ordered, v => v.served);
      const pay = wait(v => v.served === undefined ? undefined : v.served + mealTicks(v.type), v => v.paid);
      let busiest = 0;
      for (let first = 0, last = 0; last < orderTicks.length; last++) {
        while (orderTicks[last]! - orderTicks[first]! >= MINUTE) first += 1;
        busiest = Math.max(busiest, last - first + 1);
      }
      const minutes = playedTicks / MINUTE;
      return {
        lost, orders: orderTicks.length, longestHeld,
        /** Orders to the heroes, with the busiest minute; portraits and strokes a minute beside them. */
        perMinute: +(orderTicks.length / minutes).toFixed(1), busiest,
        portraits: +(selections / minutes).toFixed(1), strokes: +(strokes / minutes).toFixed(1),
        /** Seconds, the median and the slowest tenth. */
        door: [seconds(at(door, 0.5)), seconds(at(door, 0.9))], order: [seconds(at(order, 0.5)), seconds(at(order, 0.9))],
        food: [seconds(at(food, 0.5)), seconds(at(food, 0.9))], pay: [seconds(at(pay, 0.5)), seconds(at(pay, 0.9))],
        /** Percent of the patience the slowest tenth had used up when the dish came. */
        patience: Math.round(100 * at(all.flatMap(({ patienceUsed }) => patienceUsed ?? []), 0.9)),
      };
    },
  };
}

/** Plays the day the state stands in the morning of, to its evening, and checks that its books add up. */
export function playDay(state: GameState, habits: Habits, meter = createMeter()) {
  const pause = createPauseController();
  const player = createPlayer(habits);
  const worth = () => state.batches.reduce((sum, { count, unitCostMinor }) => sum + count * unitCostMinor, 0)
    + state.preps.reduce((sum, { costsMinor }) => sum + costsMinor.reduce((all, cost) => all + cost, 0), 0);
  const before = { cashMinor: state.cashMinor, foodMinor: worth() };
  const check = (ok: boolean, what: string) => { if (!ok) throw Error(`${what}: day ${state.day}, tick ${state.tick}, ${state.phase}`); };
  const send = (command: Command) => {
    meter.command(state, command);
    const outcome = dispatch(state, pause, command);
    check(outcome.accepted, `${command.type} rejected (${outcome.accepted ? '' : outcome.reason})`);
    meter.events(state, outcome.events);
    check(waresWhole(state), 'A piece of ware is lost or doubled');
  };
  for (let ticks = 0; state.phase !== 'evening'; ticks++) {
    check(ticks < 30_000, 'The day does not end');
    player.act(state, nextMove(state, player.last()), send);
    const events: StepEvent[] = [];
    step(state, pause, events);
    meter.events(state, events);
    meter.tick(state);
    check(waresWhole(state), 'A piece of ware is lost or doubled');
  }
  check(!stranded(state).length, `Left behind: ${stranded(state).join(', ')}`);
  check(!meter.stuck(), `${meter.stuck()}`);
  const report = dayReport(todayRecord(state));
  check(state.cashMinor - before.cashMinor === report.revenueMinor - report.upkeepMinor - report.wagesMinor, 'The till does not add up');
  check(before.foodMinor - worth() === report.cogsMinor + report.wasteMinor, 'The food used does not add up');
  return { state, meter, report };
}
