import { allDishes } from '../content/dishes.ts';
import { hasBoard, stopListOf } from './board.ts';
import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import type { WareKind } from '../content/dishes.ts';
import { putOnRack } from './wares.ts';
import { type Cell } from '../content/layout.ts';
import { cancelWalk, freeRackForGuest, HATCH_CELL, makeWay, routeRound, spotOf, standingCells, standingPeople, TICKS_PER_CELL } from './movement.ts';
import { cellKey } from './paths.ts';
import { roomOf } from './room.ts';
import { closedTables, openProjects } from './works.ts';
import { findProject } from '../content/projects.ts';
import { findWorker } from '../content/staff.ts';
import { demandOffsets, gatedAttraction, ratingFactor } from './demand.ts';
import { criticVisit, PRAISE_GOURMET_PERCENT, praiseHolds } from './critic.ts';
import { dayStream, districtOf, DISTRICT_FROM_DAY } from './district.ts';
import { drawArrivals, forecastFor, type Forecast } from './forecast.ts';
import { serviceTicks } from './shift.ts';
import { reviewOf } from './reviews.ts';
import { loyaltyAfter, nextVisitDay, observe } from './book.ts';
import type { GrowthEvent } from './growth.ts';
import { REGULAR_PLACE } from '../content/skills.ts';
import { firstGuest } from '../content/story.ts';
import { drawInt } from './rng.ts';
import type { GameState } from './state.ts';

export interface Arrival { id: string; tick: number; type: GuestTypeId; budgetMinor: number; returnsDishes: boolean; patience: number }
export interface Guest extends Arrival {
  substituted: boolean;
  /** Whether the daughter has said hello to this guest. */
  greeted: boolean;
  /** Whether this visit's one warning of a delay (D04) has been given. */
  warned: boolean;
  phase: 'queue' | 'to-table' | 'ordering' | 'waiting-food' | 'eating' | 'to-desk' | 'paying' | 'leaving';
  /** Tick of ordering, starting to eat or reaching the desk, according to phase; 0 otherwise. */
  sinceTick: number;
  /** Quality of the dish served to this guest, for reputation (T18); null until then. */
  quality: number | null;
  /** The ware this guest is eating from or taking to the rack; null otherwise. */
  ware: WareKind | null;
  tableId: string | null;
  cell: Cell;
  path: Cell[];
  stepTicks: number;
}
export type LeaveReason = 'full' | 'queue' | 'service' | 'food' | 'refused' | 'paid' | 'stockout' | 'priced-out' | 'informed' | 'closed';
export type GuestEvent =
  | { type: 'ORDER_DROPPED'; orderId: string; guestId: string }
  | { type: 'GUEST_ARRIVED'; guestId: string }
  | { type: 'GUEST_SEATED'; guestId: string; tableId: string }
  | { type: 'GUEST_GREETED'; guestId: string }
  | { type: 'GUEST_WARNED'; guestId: string }
  | { type: 'GUEST_LEFT'; guestId: string; reason: LeaveReason };

/** A meal runs at 10 ticks per second. Patience uses two units per tick at the table. */
export function mealTicks(type: GuestTypeId): number {
  return guestTypes.find(item => item.id === type)!.eatingSeconds * 10;
}

/** Guests of the first days wait longer, while the player learns the kitchen (GDD §15, TUNE). */
const LEARNING_PATIENCE: Readonly<Record<number, number>> = { 1: 1.5, 2: 1.25, 3: 1.1 };

/** The full patience of a visit, in ticks. */
export function fullPatience(type: GuestTypeId, day: number): number {
  return Math.round(guestTypes.find(item => item.id === type)!.patienceSeconds * 20 * (LEARNING_PATIENCE[day] ?? 1));
}

const ARRIVALS_STREAM = 0x4272c0de;
const REGULAR_STREAM = 0x3a9d51e7;
type DemandState = Pick<GameState, 'reputation' | 'menu' | 'built' | 'works' | 'seed' | 'day' | 'regular' | 'criticPraiseDay' | 'skills'>
  & { staff: readonly Pick<GameState['staff'][number], 'id' | 'works'>[] };

const roomsAttraction = (state: Pick<DemandState, 'built' | 'works' | 'seed' | 'day'>) =>
  openProjects(state).reduce((all, id) => all * findProject(id)!.demandPercent / 100, 1);
/** What open projects and the workers on the shift draw on top, arrivals and tomorrow's forecast alike; the rating gates it. */
const attractionOf = (state: DemandState) => state.staff.reduce((all, { id, works }) => works ? all * (findWorker(id)!.demandPercent ?? 100) / 100 : all,
  roomsAttraction(state));

/**
 * How many times more the rating draws now than it did at `before`, both in hundredths, so 1 is no change.
 * The rooms open today count, as far as each rating lets them; news and staff are left out.
 */
export function ratingFlowRatio(state: Pick<DemandState, 'reputation' | 'built' | 'works' | 'seed' | 'day'>, before: number): number {
  const rooms = roomsAttraction(state);
  const pull = (reputation: number) => ratingFactor(reputation / 100) * gatedAttraction(reputation / 100, rooms);
  return pull(state.reputation) / pull(before);
}

/** The regular's visit on `state.day`, with the tick from opening, or null on the days without one. */
export function regularVisit(state: Pick<GameState, 'seed' | 'day' | 'regular'>, duration: number) {
  if (nextVisitDay(state.regular, state.day) !== state.day) return null;
  const { budgetMin, budgetMax, returnChance } = guestTypes.find(type => type.id === 'regular')!;
  // A stream of its own, so the other guests are drawn as they would be without it.
  const stream = dayStream(state.seed, state.day, REGULAR_STREAM);
  return { tick: 1 + drawInt(stream, Math.floor(duration * 2 / 3)), budgetMinor: budgetMin + drawInt(stream, budgetMax - budgetMin + 1),
    returnsDishes: drawInt(stream, 100) < returnChance };
}

/** Two familiar faces visit daily while the bistro is a place for regulars. */
export function familiarVisits(state: Pick<GameState, 'skills' | 'seed' | 'day'>, duration: number) {
  if (!state.skills.includes('J05') || state.day < DISTRICT_FROM_DAY) return [];
  return (['oksana', 'taras'] as const).map((type, index) => {
    const guest = guestTypes.find(guest => guest.id === type)!;
    const stream = dayStream(state.seed, state.day, REGULAR_STREAM + index + 1);
    return { type, tick: 1 + drawInt(stream, Math.floor(duration * 2 / 3)), budgetMinor: guest.budgetMin + drawInt(stream, guest.budgetMax - guest.budgetMin + 1), returnsDishes: drawInt(stream, 100) < guest.returnChance };
  });
}

/** The guests expected on `state.day`, without the regular and the critic. The day is planned from it, and D08 shows it the night before. */
export const dayForecast = (state: DemandState, duration: number): Forecast =>
  forecastFor(state.reputation / 100, state.menu.length, duration, districtOf(state.seed, state.day),
    state.day >= DISTRICT_FROM_DAY ? 'lateWeight' : 'weight', praiseHolds(state.criticPraiseDay, state.day) ? PRAISE_GOURMET_PERCENT : 0, state.skills.includes('J05') ? REGULAR_PLACE.demandScale : 1, attractionOf(state));

function districtArrivals(state: DemandState, duration: number) {
  return drawArrivals(dayForecast(state, duration), dayStream(state.seed, state.day, ARRIVALS_STREAM).rngState);
}

/** Expected arrival times for the given day and shift length. */
export function demandPlan(state: DemandState, duration: number): number[] {
  if (state.day < DISTRICT_FROM_DAY) {
    const offsets = demandOffsets(state.reputation / 100, state.menu.length, duration, attractionOf(state));
    if (state.day === 1 || duration < 4800) return offsets;
    // Ease the lunch rush towards even spacing, more on the learning days. Leave time
    // for the last guests to sit down before closing, even after the random spread.
    const eased = state.day in LEARNING_PATIENCE ? 0.75 : 0.5;
    return offsets.map((offset, i) => {
      const even = (i + 0.5) * duration / offsets.length;
      return Math.max(1, Math.round(offset + (even - offset) * eased) - 500);
    });
  }
  const offsets = districtArrivals(state, duration).map(arrival => arrival.tick);
  const visits = [regularVisit(state, duration), criticVisit(state.seed, state.day, duration), ...familiarVisits(state, duration)];
  return [...offsets, ...visits.flatMap(visit => visit ? [visit.tick] : [])].sort((a, b) => a - b);
}

export function planDay(state: GameState): void {
  const districtDraw = state.day >= DISTRICT_FROM_DAY ? districtArrivals(state, serviceTicks(state)) : null;
  const offsets = districtDraw?.map(arrival => arrival.tick) ?? (state.day === 1 ? [20, 700, 1400, 2000, 2700, 3400, 4100, 4800] : demandPlan(state, serviceTicks(state)));
  let previous = 0;
  state.arrivals = offsets.map((offset, i) => {
    const tick = districtDraw ? state.phaseStartTick + offset : Math.max(previous + 1, state.phaseStartTick + offset + (state.day === 1 && i === 0 ? 0 : drawInt(state, 200)));
    previous = tick;
    const type = districtDraw ? guestTypes.find(type => type.id === districtDraw[i]!.type)! : drawType(state);
    const budgetMinor = type.budgetMin + drawInt(state, type.budgetMax - type.budgetMin + 1);
    const returnsDishes = drawInt(state, 100) < type.returnChance;
    const arrival: Arrival = { id: `g${state.day}-${i + 1}`, tick, type: type.id, budgetMinor, returnsDishes, patience: fullPatience(type.id, state.day) };
    return arrival.id === firstGuest.id ? scripted(arrival) : arrival;
  });
  addVisitor(state, 'regular', regularVisit(state, serviceTicks(state)));
  for (const visit of familiarVisits(state, serviceTicks(state))) addVisitor(state, visit.type, visit);
  addVisitor(state, 'critic', criticVisit(state.seed, state.day, serviceTicks(state)));
  // A developer's day plans nobody at or after closing. Cut last, so the draws above stay the same.
  if (state.devShift) state.arrivals = state.arrivals.filter(({ tick }) => tick < state.phaseStartTick + serviceTicks(state));
}

/** The regular and the critic are each one guest more, on a tick nobody else has. */
function addVisitor(state: GameState, type: 'regular' | 'critic' | 'oksana' | 'taras', visit: ReturnType<typeof regularVisit>): void {
  if (!visit) return;
  let tick = state.phaseStartTick + visit.tick;
  while (state.arrivals.some(arrival => arrival.tick === tick)) tick++;
  state.arrivals.push({ ...visit, id: `g${state.day}-${state.arrivals.length + 1}`, tick, type, patience: fullPatience(type, state.day) });
  state.arrivals.sort((a, b) => a.tick - b.tick);
}

/** One draw by the shares of the day (GDD §6). */
function drawType(state: GameState) {
  let roll = drawInt(state, 100);
  return guestTypes.find(type => (roll -= state.day === 1 ? type.openingWeight : type.weight) < 0)!;
}

/** The first guest of a game is drawn like any other, so the rest of the day does not change, and then recast. */
function scripted(arrival: Arrival): Arrival {
  const { budgetMin } = guestTypes.find(({ id }) => id === firstGuest.type)!;
  return { ...arrival, type: firstGuest.type, budgetMinor: Math.max(budgetMin, arrival.budgetMinor), returnsDishes: true,
    patience: fullPatience(firstGuest.type, 1) };
}

export { HATCH_CELL } from './movement.ts';

/** Round whoever stands on the way, heroes and staff before guests, and past the rack with a dish to return. Both ends are included. */
export function guestWay(state: GameState, guest: Guest, from: Cell, to: Cell, standing = standingCells(state)): Cell[] {
  const people = standingPeople(state);
  const leg = (start: Cell, end: Cell) => routeRound(state, start, end, 'dining', standing, people)!;
  return guest.phase === 'to-desk' && guest.ware ? [...leg(from, HATCH_CELL), ...leg(HATCH_CELL, to).slice(1)] : leg(from, to);
}
/** The end of the route is the guest's from now on. A begun step is finished first, so a guest never jumps. */
function route(state: GameState, guest: Guest, destination: Cell): void {
  const begun = guest.stepTicks > 0;
  const found = guestWay(state, guest, begun ? guest.path[0]! : guest.cell, destination);
  guest.path = begun ? found : found.slice(1);
}
/** The first free place at the desk, or none while those who finished eating earlier need them all. */
function deskPlace(state: GameState, guest: Guest): Cell | undefined {
  const { desk, deskNext } = roomOf(state).layout.guestCells;
  // Only payers ever have a place there.
  const payers = state.guests.filter(({ phase }) => phase === 'to-desk' || phase === 'paying');
  if (payers.length > deskNext.length) return undefined;
  const taken = payers.map(payer => cellKey(spotOf(payer)));
  const places = [desk, ...deskNext];
  // Do not let a new arrival cut ahead of someone still moving up.
  if (places.some((cell, i) => !taken.includes(cellKey(cell)) && places.slice(i + 1).some(later => taken.includes(cellKey(later))))) return undefined;
  const free = places.filter(cell => !taken.includes(cellKey(cell)));
  const doneAt = ({ sinceTick, type }: Guest) => sinceTick + mealTicks(type);
  const ahead = state.guests.filter(other => other.phase === 'eating' && doneAt(other) < doneAt(guest)).length;
  return free.length > ahead ? free[0] : undefined;
}
function walk(guest: Guest): boolean {
  if (guest.path.length && ++guest.stepTicks === TICKS_PER_CELL) {
    guest.cell = guest.path.shift()!;
    guest.stepTicks = 0;
  }
  return guest.path.length === 0;
}
/** Why somebody at the door goes away again, apart from a full line. */
function refusalOf(state: GameState, { budgetMinor }: Arrival): LeaveReason | null {
  // «Повна посадка» is read at the door, so whoever goes away has nothing to judge.
  if (state.seatingStopped) return 'informed';
  if (!hasBoard(state)) return null;
  const affordable = allDishes.filter(dish => state.menu.includes(dish.id) && state.prices[dish.id]! <= budgetMinor);
  if (affordable.some(dish => !stopListOf(state).includes(dish.id))) return null;
  return affordable.length ? 'informed' : 'priced-out';
}

/**
 * The line fills strictly in order: everyone ahead stands on their place, and the way to this one, up the
 * aisle and over the places still empty, is clear.
 */
function canEnter(state: GameState, place: number): boolean {
  if (state.guests.some(({ phase, path }) => phase === 'queue' && path.length)) return false;
  const { door, queue, aisle } = roomOf(state).layout.guestCells;
  return makeWay(state, door, queue[place]!, [...aisle, ...queue.slice(place)]);
}

export function leave(state: GameState, guest: Guest, reason: LeaveReason, events: { push(event: GuestEvent): unknown }): void {
  const order = state.orders.find(order => order.guestId === guest.id);
  callOffVisit(state, guest.id);
  const review = reviewOf(guest, reason, state.day, state.items, order);
  if (review) state.reviews.push(review);
  if (review && guest.type === 'regular') state.regular.loyalty = loyaltyAfter(state.regular.loyalty, review.score);
  guest.phase = 'leaving';
  guest.tableId = null;
  guest.sinceTick = 0;
  const door = roomOf(state).layout.guestCells.door;
  if (reason === 'paid' && cellKey(guest.cell) === cellKey(roomOf(state).layout.guestCells.desk)) {
    const exit = { x: 9, y: 5 };
    guest.path = [...guestWay(state, guest, guest.cell, exit).slice(1), ...guestWay(state, guest, exit, door).slice(1)];
    guest.stepTicks = 0;
  } else route(state, guest, door);
  events.push({ type: 'GUEST_LEFT', guestId: guest.id, reason });
}

/** Once per guest (TR §3.3 «T18 reputation»). */
export function greet(guest: Guest, state?: GameState): GuestEvent[] {
  if (guest.greeted) return [];
  guest.greeted = true;
  if (state?.skills.includes('D03')) guest.patience += Math.round(fullPatience(guest.type, state.day) * 0.1);
  return [{ type: 'GUEST_GREETED', guestId: guest.id }];
}

/** The most patience one visit can be raised to, as a share of the full one (TR §3.3 «D04»). */
export const PATIENCE_CAP = 1.6;

/** A guest is warned once, and only while the food is still to come. */
export const canWarn = (guest: Guest) => guest.phase === 'waiting-food' && !guest.warned;

export function warnGuest(state: GameState, guestId: string): GuestEvent[] {
  const guest = state.guests.find(g => g.id === guestId);
  if (!guest || !canWarn(guest)) return [];
  const full = fullPatience(guest.type, state.day);
  guest.warned = true;
  guest.patience = Math.min(Math.round(full * PATIENCE_CAP), guest.patience + Math.round(full * 0.2));
  return [{ type: 'GUEST_WARNED', guestId }];
}

/** Cancel a warning or an untouched pickup for a guest who has been served or is leaving. */
export function callOffVisit(state: GameState, guestId: string): void {
  for (const hero of state.characters) {
    if (hero.task?.guestId !== guestId) continue;
    if (hero.task.stage === 'walking') cancelWalk(state, hero);
    hero.task = null;
  }
}

export function advanceGuests(state: GameState): (GuestEvent | GrowthEvent)[] {
  const events: (GuestEvent | GrowthEvent)[] = [];
  const { door, queue, seats } = roomOf(state).layout.guestCells;
  const closed = closedTables(state);
  // Guests come in one by one. Whoever cannot yet, and everyone due after them, waits outside in `arrivals`.
  while (state.arrivals.length && state.arrivals[0]!.tick <= state.tick) {
    const arrival = state.arrivals[0]!;
    const queued = state.guests.filter(g => g.phase === 'queue').length;
    const refusal = refusalOf(state, arrival) ?? (queued >= queue.length ? 'full' : null);
    if (!refusal && !canEnter(state, queued)) break;
    state.arrivals.shift();
    events.push({ type: 'GUEST_ARRIVED', guestId: arrival.id });
    // Whether or not there is room, this was the visit.
    if (arrival.type === 'regular') state.regular.lastDay = state.day;
    if (refusal) {
      events.push({ type: 'GUEST_LEFT', guestId: arrival.id, reason: refusal });
      continue;
    }
    const guest: Guest = { ...arrival, substituted: false, greeted: false, warned: false, phase: 'queue', sinceTick: 0, quality: null, ware: null, tableId: null, cell: { ...door }, path: [], stepTicks: 0 };
    route(state, guest, queue[queued]!);
    state.guests.push(guest);
  }
  // Move the line forward only after the preceding reservation is free.
  const places = [roomOf(state).layout.guestCells.desk, ...roomOf(state).layout.guestCells.deskNext];
  for (let i = 1; i < places.length; i++) {
    const payer = state.guests.find(g => g.phase === 'to-desk' && !g.path.length && cellKey(g.cell) === cellKey(places[i]!));
    if (payer && !state.guests.some(g => (g.phase === 'to-desk' || g.phase === 'paying') && cellKey(spotOf(g)) === cellKey(places[i - 1]!))) route(state, payer, places[i - 1]!);
  }
  for (const guest of state.guests) {
    if (guest.phase === 'leaving') { walk(guest); continue; }
    if (guest.phase === 'queue') {
      guest.patience = Math.max(0, guest.patience - 1);
      if (!guest.patience) { leave(state, guest, 'queue', events); continue; }
      // The line closes up behind whoever sat down or gave up.
      const spot = queue[state.guests.filter(g => g.phase === 'queue').indexOf(guest)]!;
      const heading = guest.path.at(-1) ?? guest.cell;
      if (heading.x !== spot.x || heading.y !== spot.y) route(state, guest, spot);
      walk(guest);
      const tableId = Object.keys(seats).sort().find(id => !closed.includes(id) && !state.tableWares[id] && !state.guests.some(g => g.tableId === id));
      if (tableId && state.guests.find(g => g.phase === 'queue') === guest) {
        guest.tableId = tableId;
        guest.phase = 'to-table';
        route(state, guest, seats[tableId]!);
      }
    } else if (guest.phase === 'to-table') {
      if (walk(guest)) {
        guest.phase = 'ordering';
        if (state.items.includes('comfy-chairs')) guest.patience += Math.round(fullPatience(guest.type, state.day) * 0.15);
        events.push({ type: 'GUEST_SEATED', guestId: guest.id, tableId: guest.tableId! });
      }
    } else if (guest.phase === 'eating') {
      // Eating costs no patience, and frees the table only when it is over.
      if (state.tick - guest.sinceTick < mealTicks(guest.type)) continue;
      // With nowhere to stand and pay, they stay on their chair.
      const place = deskPlace(state, guest);
      if (!place || (guest.ware && guest.returnsDishes && !freeRackForGuest(state, guest))) continue;
      if (guest.ware && !guest.returnsDishes) {
        events.push(...observe(state, `${guest.type}:leaves`));
        state.tableWares[guest.tableId!] = guest.ware;
        guest.ware = null;
      }
      guest.phase = 'to-desk';
      guest.sinceTick = 0;
      guest.tableId = null;
      route(state, guest, place);
    } else if (guest.phase === 'to-desk') {
      const arrived = walk(guest);
      if (guest.ware && guest.cell.x === HATCH_CELL.x && guest.cell.y === HATCH_CELL.y) {
        events.push(...observe(state, `${guest.type}:returns`));
        putOnRack(state, guest.ware);
        guest.ware = null;
      }
      if (arrived && cellKey(guest.cell) === cellKey(places[0]!)) {
        guest.phase = 'paying';
        guest.sinceTick = state.tick;
      } else if (arrived) guest.patience = Math.max(0, guest.patience - 2);
    } else if (guest.phase === 'paying') {
      // A guest who has eaten never leaves unpaid.
      guest.patience = Math.max(0, guest.patience - 2);
    } else {
      guest.patience = Math.max(0, guest.patience - 2);
      if (!guest.patience) {
        const order = state.orders.find(o => o.guestId === guest.id);
        if (order) { state.orders = state.orders.filter(o => o !== order); events.push({ type: 'ORDER_DROPPED', orderId: order.id, guestId: guest.id }); }
        leave(state, guest, guest.phase === 'waiting-food' ? 'food' : 'service', events);
      }
    }
  }
  state.guests = state.guests.filter(g => g.phase !== 'leaving' || g.path.length > 0);
  return events;
}
