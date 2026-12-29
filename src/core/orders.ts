// Orders and what a hero does on arriving somewhere (TR §3.3 «T13 orders»). Food is not tied to an
// order, so whatever a guest leaves behind serves the next order of that dish.
import { kettleAvailable } from './kettle.ts';
import { keepUsual, observe, recordOrder, recordDelivery } from './book.ts';
import { AUTO_STOP_LIST, stopListOf } from './board.ts';
import { guestTypes } from '../content/guests.ts';
import { isOut } from './breakdowns.ts';
import { isAwaiting, orderWalk, ownerOf, zoneOf, type WalkRejection } from './movement.ts';
import { findOperation } from '../content/operations.ts';
import { PREP_TIP } from '../content/items.ts';
import { FUTURE_TIP, REGULAR_PLACE, TRADITION_TIP } from '../content/skills.ts';
import { gainXp, PAID_XP, servedXp, type GrowthEvent } from './growth.ts';
import { post } from './ledger.ts';
import { allDishes, findDish, masteryOf, type Dish, type Step } from '../content/dishes.ts';
import type { CallWords } from '../content/cues.ts';
import { STOVE_SLOTS, type StoveSlot } from '../content/layout.ts';
import { isTable } from './room.ts';
import { firstGuest } from '../content/story.ts';
import { findWorker, WAITER_TIP_MINOR } from '../content/staff.ts';
import { assistantWaits, cookDishes, cookWaits, waiterWaits } from './staff.ts';
import { callOffVisit, canWarn, fullPatience, greet, leave, type Guest, type GuestEvent } from './guests.ts';
import { burnerOf, heatOf, stoveRejection, useStove, type HeatEvent, type HeatRejection } from './heat.ts';
import { ASSEMBLE_ID, CHOP_ID, TAKE_ID, assembleRejection, chooseDish, holdFor, isPlated, nextStep, pickupStops, qualityOf, takePortion, takePrep, wareSpare, type StartRejection, type PrepRejection, noWare, type NoWare } from './recipes.ts';
import { handsHoldWare, putOnRack, sinkHeld, sinkJob, takesFromRack, wareOf, type WareEvent } from './wares.ts';
import { arriveAtRack, type TaskEvent } from './tasks.ts';
import { breakLeftTicks, isSpent } from './shift.ts';
import { unitsOf, type Units } from './substitutes.ts';
import type { IngredientId } from '../content/ingredients.ts';
import { heroRoles, PASS_ENTRY_ID, RACK_ENTRY_ID } from '../content/heroes.ts';
import { isInstalled, PASS_PLACES, worksAt, type CharacterState, type Food, type GameState, type HeroId, type WorkerState } from './state.ts';

export const PASS_ID = PASS_ENTRY_ID;
export const RACK_ID = RACK_ENTRY_ID;
export const DESK_ID = 'cash-desk';
export const ENTRANCE_ID = 'entrance';
/** The shelf, where one load that is not plated waits (Playtest2 §3 rule 6). */
export const ASIDE_ID = 'shelf';

export interface Order { id: string; guestId: string; dishId: string; priceMinor: number; tipMinor?: number }

export type AsideRejection = 'nothing-to-set-aside' | 'aside-taken' | 'hands-full' | NoWare;

export type UseRejection = StartRejection | HeatRejection | AsideRejection | 'other-hero' | 'broken' | 'pass-full' | 'not-plated' | 'target-reserved';

export type OrderEvent =
  | { type: 'DISH_UNAVAILABLE'; guestId: string; dishId: string }
  /** Mira knew the regular's usual and it was to be had, or it was not and `offeredId` was taken instead. */
  | { type: 'USUAL_OFFERED'; guestId: string; dishId: string }
  | { type: 'USUAL_MISSING'; guestId: string; dishId: string; offeredId: string }
  /** `characterId` is null for an order the electronic queue took. */
  | { type: 'ORDER_TAKEN'; orderId: string; guestId: string; characterId: HeroId | null }
  | { type: 'FOOD_SERVED'; orderId: string; guestId: string; characterId: HeroId; dishId: string; quality: number; byStaff?: true; warned?: true }
  /** `characterId` is null for a guest who paid at the deadline of closing, without the desk. */
  | { type: 'ORDER_PAID'; orderId: string; guestId: string; characterId: HeroId | null; priceMinor: number; tipMinor?: number }
  | { type: 'FOOD_PASSED' | 'FOOD_PICKED' | 'FOOD_SET_ASIDE' | 'FOOD_TAKEN_BACK'; characterId: HeroId; dishId: string }
  | { type: 'FOOD_DISCARDED'; characterId: HeroId; dishId: string; costMinor: number }
  /** At the desk before the payer is. */
  | { type: 'PAYMENT_AWAITED'; characterId: HeroId }
  | { type: 'ACTION_SKIPPED'; characterId: HeroId; targetId: string; reason: 'nothing-to-serve' | 'wrong-dish' | 'needs-heat' | NoWare | UseRejection | PrepRejection | WalkRejection };

const isStove = (targetId: string): targetId is StoveSlot => (STOVE_SLOTS as readonly string[]).includes(targetId);

/** A walk to one of these is the tap on it: something is done when the hero arrives. */
export function isUsedOnArrival(targetId: string): boolean {
  return isTable(targetId) || isStove(targetId) || targetId === ASIDE_ID || targetId === PASS_ID || targetId === RACK_ID || targetId === DESK_ID || targetId === ENTRANCE_ID;
}

const waitsForFood = (state: GameState, order: Order) => state.guests.some(g => g.id === order.guestId && g.phase === 'waiting-food');

/** Where the food that will serve an order is now. */
type Cover = 'prepared' | 'cooking' | 'ready' | 'pass';
type Covered = { at: Cover; next: string; swapped?: IngredientId[];
  /** The food itself, when it has left the containers. */
  of?: Food;
  /** Where it is: on the pass, in a pan, with a hero or a worker, or in the containers. */
  by?: string };

/** What is said of a dish that has no clean ware, on a ticket and to a tap. */
export const NO_WARE_WORDS = { 'no-cup': 'Немає чистих чашок', 'no-plate': 'Немає чистих тарілок' } as const satisfies Record<NoWare, CallWords>;

/** Where an order goes next, by that step of its recipe. */
const startAt: Record<Step, string> = { take: 'Взяти продукти', chop: 'Нарізати на дошці', mix: 'Перемішати на стільниці', assemble: 'Зібрати на стільниці', heat: 'Поставити на плиту', plate: 'Викласти на стільниці' };
const laterWords = (dishId: string, step: Step) => findDish(dishId)!.words?.[step]?.[1] ?? startAt[step];

/** What a ticket says of food that is in a cook's charge, or, in his hands, why he waits with it. */
const cooks = (state: GameState, held = false) => {
  const { name } = findWorker(state.staff.find(({ id }) => findWorker(id)!.jobs.includes('cook'))!.id)!;
  const waits = held && cookWaits(state);
  return waits ? `${name} ${waits.words}` : `Готує ${name}`;
};

/**
 * The orders still waited for, in priority order, each with the food that stands for it, if any,
 * and the dishes of the food left over. Food is matched greedily, the furthest along first. Burnt
 * food is none. A portion in the containers counts as food until taken from the shelf.
 */
function coverage(state: GameState): { covers: Map<Order, Covered | null>; spare: string[] } {
  const pans = STOVE_SLOTS.flatMap(slot => {
    const pan = state.stations[slot];
    if (!pan) return [];
    const stage = heatOf(pan, state.tick, state.skills, burnerOf(state, slot)).stage;
    return stage === 'burnt' ? [] : [{ of: pan.food, by: 'pan', dishId: pan.food.dishId, swapped: pan.food.swapped, at: stage === 'heating' ? 'cooking' as const : 'ready' as const, next: pan.food.byStaff ? cooks(state) : stage === 'heating' ? 'Зачекати біля плити' : 'Зняти з плити' }];
  });
  const holders = [...state.characters, ...state.staff].flatMap(({ id, carrying }) => carrying ? [{ by: id as string, food: carrying }] : []);
  // On the shelf, its order still counts as being made. Off the stove already, it is further along.
  const offStove = state.aside !== null && state.aside.doneness !== null;
  const shelved = state.aside ? [{ of: state.aside, by: 'aside', dishId: state.aside.dishId, swapped: state.aside.swapped, at: offStove ? 'ready' as const : 'cooking' as const, next: 'Забрати з полиці' }] : [];
  const food: ({ dishId: string } & Covered)[] = [
    ...state.pass.map(food => ({ of: food, by: 'pass', dishId: food.dishId, swapped: food.swapped, at: 'pass' as const, next: 'Подати гостю' })),
    // Plated, or off the stove. A cook brings his own to the pass.
    ...holders.flatMap(({ by, food }) => isPlated(food) ? [{ of: food, by, dishId: food.dishId, swapped: food.swapped, at: 'ready' as const, next: state.staff.some(({ carrying, id }) => carrying === food && findWorker(id)?.jobs.includes('cook')) ? cooks(state, true) : 'Подати гостю' }]
      : food.doneness !== null ? [{ of: food, by, dishId: food.dishId, swapped: food.swapped, at: 'ready' as const, next: food.byStaff ? cooks(state, true) : laterWords(food.dishId, 'plate') }] : []),
    ...(offStove ? shelved : []),
    ...pans,
    // Begun and still to be heated or finished cold, or being begun now.
    ...holders.flatMap(({ by, food }) => isPlated(food) || food.doneness !== null ? []
      : [{ of: food, by, dishId: food.dishId, swapped: food.swapped, at: 'cooking' as const, next: food.byStaff ? cooks(state, true) : laterWords(food.dishId, nextStep(food)!) }]),
    ...(offStove ? [] : shelved),
    ...state.preps.flatMap(({ dishId, costsMinor, swapped }) => costsMinor.map((_, i) => ({ by: 'prep', dishId, swapped: swapped?.[i], at: 'prepared' as const, next: 'Забрати порцію з полиці' }))),
  ];
  // A prep tray stands for all its portions, in hands or on the shelf.
  const trays = [...holders.map(holder => ({ ...holder, next: startAt.chop })), ...(state.aside ? [{ by: 'aside', food: state.aside, next: 'Забрати з полиці' }] : [])];
  for (const { by, food: tray, next } of trays) {
    for (const swapped of tray.prep?.swapped.slice(1) ?? []) food.push({ of: tray, by, dishId: tray.dishId, swapped, at: 'cooking', next });
  }
  const covers = new Map(state.orders.filter(order => waitsForFood(state, order)).map(order => {
    const found = food.findIndex(({ dishId }) => dishId === order.dishId);
    return [order, found < 0 ? null : food.splice(found, 1)[0]!];
  }));
  return { covers, spare: food.map(({ dishId }) => dishId) };
}

const uncovered = (covers: Map<Order, Covered | null>) => [...covers].flatMap(([order, cover]) => cover ? [] : [order]);

/** The orders, in priority order, for which no food exists yet. */
export function uncoveredOrders(state: GameState): Order[] {
  return uncovered(coverage(state).covers);
}

/** Choose the order before checking availability. A blocked first ticket stops the whole tap. */
export function pickupFor(state: GameState, hero: CharacterState, targetId: string) {
  if (hero.carrying || hero.load) return 'hands-full' as const;
  const order = uncoveredOrders(state).find(({ dishId }) => (dishId === 'tea') === (targetId === 'tea-corner'));
  if (!order) return 'nothing-to-cook' as const;
  if (order.dishId === 'tea' && !kettleAvailable(state)) return 'kettle-busy' as const;
  if (isSpent(state)) return 'spent' as const;
  if (!wareSpare(state, order.dishId)) return noWare(order.dishId);
  const recipe = takePortion(state, unitsOf(state.batches), order.dishId);
  if (!recipe) return 'no-stock' as const;
  return { order, recipe, stops: pickupStops(order.dishId, recipe.ingredients) };
}

/** The orders, in priority order, that a station can begin work for: with no food, or with a prepared portion. */
export function openOrders(state: GameState): { orderId: string; dishId: string; prepared: boolean; waitedTicks: number }[] {
  return [...coverage(state).covers].flatMap(([{ id, dishId, guestId }, cover]) => !cover || cover.at === 'prepared'
    ? [{ orderId: id, dishId, prepared: cover !== null, waitedTicks: state.tick - state.guests.find(g => g.id === guestId)!.sinceTick }] : []);
}

/** The number on the ticket of an order still waited for, or null. */
function numberOf(state: GameState, orderId: string | undefined): number | null {
  const index = state.orders.filter(order => waitsForFood(state, order)).findIndex(({ id }) => id === orderId);
  return index < 0 ? null : index + 1;
}

/** The ticket that this food, or what this holder is making, stands for. */
export const ticketFor = (state: GameState, of: Food): number | null =>
  numberOf(state, [...coverage(state).covers].find(([, cover]) => cover?.of === of)?.[0].id);

/** What Lev would do at a place. */
export interface KitchenMove {
  /** `start` begins a dish, `put` takes what he holds further, `take` lifts the pan's, `work` is what he is at. */
  kind: 'start' | 'put' | 'take' | 'work';
  /** Null for the dirty ware he carries. */
  dishId: string | null;
  /** The ticket it stands for; null for food nobody waits for. */
  number: number | null;
}

/**
 * What a tap on this station would have Lev do, judged by the rules the tap and his arrival are
 * judged by; null where he would be refused. A preview only: he decides again when he gets there.
 */
export function kitchenMove(state: GameState, stationId: string): KitchenMove | null {
  const hero = state.characters.find(({ id }) => id === 'hero-1')!;
  if ((state.phase !== 'service' && state.phase !== 'closing') || breakLeftTicks(state) > 0 || !isInstalled(state, stationId)) return null;
  const { task } = hero;
  const source = findOperation(TAKE_ID)!.stationIds.includes(stationId);
  if (task?.operationId === TAKE_ID && hero.carrying) {
    if (!source || (stationId === 'tea-corner') !== (task.targetId === 'tea-corner')) return null;
    return { kind: 'work', dishId: hero.carrying.dishId, number: ticketFor(state, hero.carrying) };
  }
  const atTask = task?.targetId === stationId;
  if (atTask && task.portions && !hero.carrying) return { kind: 'start', dishId: task.dishId!, number: null };
  // A tap on the station he works at changes nothing.
  if (atTask && task.stage === 'working') {
    if (!task.dishId) return null;
    return { kind: 'work', dishId: task.dishId, number: ticketFor(state, hero.carrying!) };
  }
  // As on arrival, with the task he has now gone.
  const free: CharacterState = { ...hero, task: null };
  const judged: GameState = { ...state, characters: state.characters.map(other => other === hero ? free : other) };
  const { carrying } = free;
  const put = (): KitchenMove => ({ kind: 'put', dishId: carrying!.dishId, number: ticketFor(judged, carrying!) });
  const start = (found: { dishId: string; orderId: string } | undefined): KitchenMove | null =>
    found ? { kind: 'start', dishId: found.dishId, number: numberOf(judged, found.orderId) } : null;
  if (source) {
    const pickup = pickupFor(judged, free, stationId);
    if (typeof pickup === 'string') return null;
    const owner = ownerOf(judged, pickup.stops[0]!);
    if (owner && owner.id !== hero.id) return null;
    return start({ dishId: pickup.order.dishId, orderId: pickup.order.id });
  }
  if (isStove(stationId)) {
    // The tap itself is judged with his task still there.
    if (useRejection(state, hero, stationId) || useRejection(judged, free, stationId)) return null;
    const pan = judged.stations[stationId];
    if (!pan) return put();
    if (heatOf(pan, state.tick, state.skills, burnerOf(state, stationId)).stage === 'burnt') return null;
    // Raw food in his hands changes places with the dish that comes off.
    return carrying ? put() : { kind: 'take', dishId: pan.food.dishId, number: ticketFor(judged, pan.food) };
  }
  const owner = ownerOf(judged, stationId);
  if (owner && owner.id !== hero.id) return null;
  if (stationId === PASS_ID) return carrying && !useRejection(judged, free, stationId) ? put() : null;
  // Dirty ware goes to the sink, or back on the rack once a tap there would take no more.
  if (stationId === 'sink' || stationId === RACK_ID) {
    const goes = !!free.load && (stationId === 'sink' ? !isSpent(judged) : !takesFromRack(judged, free));
    return goes ? { kind: 'put', dishId: null, number: null } : null;
  }
  if (stationId === ASIDE_ID) {
    if (shelfRejection(judged, free)) return null;
    if (carrying) return put();
    return judged.aside ? { kind: 'take', dishId: judged.aside.dishId, number: ticketFor(judged, judged.aside) }
      : start(openOrders(judged).find(o => o.prepared));
  }
  if (findOperation(CHOP_ID)!.stationIds.includes(stationId)) {
    if (carrying && nextStep(carrying) === CHOP_ID) return put();
    return null;
  }
  if (findOperation(ASSEMBLE_ID)!.stationIds.includes(stationId)) {
    if (assembleRejection(judged, free)) return null;
    return put();
  }
  return null;
}

/** A step in words, or the reason it cannot be done (Playtest2 §3 rule 3). */
interface Call { words: string; blocked?: true }
const say = (words: CallWords): Call => ({ words });
const no = (words: CallWords): Call => ({ words, blocked: true });

const stepCalls: Record<Step, CallWords> = { take: 'Візьми продукти', chop: 'Наріж на дошці', mix: 'Перемішай на стільниці', assemble: 'Збери на стільниці', heat: 'Постав на плиту', plate: 'Виклади на стільниці' };
const takeCall = (dishId: string): CallWords => `Візьми ${findDish(dishId)!.take}`;

/** Where the dish or the dirty ware in Lev's hands goes next. Call only with full hands. */
function loadCall(state: GameState, lev: CharacterState): Call {
  const goes = (...stationIds: string[]) => stationIds.some(id => kitchenMove(state, id));
  if (breakLeftTicks(state)) return no('У Лева перерва');
  const food = lev.carrying;
  if (!food) return goes('sink') ? say('Віднеси посуд до мийки') : goes(RACK_ID) ? say('Віднеси посуд на стійку') : no('Мийка зайнята');
  if (lev.task?.operationId === TAKE_ID) return say(takeCall(food.dishId));
  if (isPlated(food)) return goes(PASS_ID) ? say('Постав на видачу') : no('Видача заповнена');
  const step = nextStep(food)!;
  if (step === 'heat') {
    if (goes(...STOVE_SLOTS)) return say(stepCalls.heat);
    return no(STOVE_SLOTS.every(slot => !isInstalled(state, slot) || (isOut(state, slot) && !state.stations[slot])) ? 'Плита зламана' : 'Плита зайнята');
  }
  if (step === 'chop') return goes('cutting-board') ? say(stepCalls.chop) : no('Дошка зайнята');
  // A dish's own words are sentences of `CALL_CUES` too (session.test).
  if (goes('counter')) return say(findDish(food.dishId)!.words?.[step]?.[0] as CallWords | undefined ?? stepCalls[step]);
  return no(step === 'plate' && !state.wares[wareOf(food.dishId)].clean ? NO_WARE_WORDS[noWare(food.dishId)] : 'Стільниця зайнята');
}

/** The step of the food that stands for an order. Null while it is in the staff's charge. */
function coverCall(state: GameState, { dishId }: Order, cover: Covered): (Call & { lev: boolean }) | null {
  const lev = state.characters.find(({ id }) => id === 'hero-1')!;
  const full = lev.carrying !== null || !!lev.load;
  const own = (call: Call) => ({ ...call, lev: true });
  if (cover.at === 'pass' || cover.by === 'hero-2') return { ...say('Подай гостю'), lev: false };
  if (cover.of?.byStaff || findWorker(cover.by!)) return null;
  if (cover.by === lev.id) return own(loadCall(state, lev));
  if (cover.by === 'pan') {
    if (cover.at === 'cooking') return own(say('Зачекай біля плити'));
    const slot = STOVE_SLOTS.find(slot => state.stations[slot]?.food === cover.of)!;
    return own(kitchenMove(state, slot) ? say('Зніми з плити') : no(breakLeftTicks(state) ? 'У Лева перерва' : 'Руки зайняті'));
  }
  if (breakLeftTicks(state)) return own(no('У Лева перерва'));
  if (full) return own(no('Руки зайняті'));
  if (cover.by === 'aside') return own(say('Забери з полиці'));
  // A portion in the containers is taken at the shelf, which gives back its load first.
  if (state.aside) return own(no('Полиця зайнята'));
  return own(wareSpare(state, dishId) ? say('Візьми порцію з полиці') : no(NO_WARE_WORDS[noWare(dishId)]));
}

/** What Lev is doing to a dish at the board or the counter, as a verb. */
export function cookVerb(state: GameState): string {
  const { task, carrying } = state.characters.find(({ id }) => id === 'hero-1')!;
  if (task?.operationId === TAKE_ID) return 'бере';
  if (task?.operationId === CHOP_ID) return 'нарізає';
  if (task?.operationId === 'mix') return 'перемішує';
  const step = carrying && nextStep(carrying);
  return step === 'plate' ? (findDish(carrying!.dishId)!.words?.plate ? 'наливає' : 'викладає') : 'збирає';
}

/** Who has an order in hand, in words; undefined when nobody, or when the next step already says. */
function whoIsOn(state: GameState, cover: Covered | null, number: number, move: KitchenMove | null): string | undefined {
  const lev = state.characters.find(({ id }) => id === 'hero-1')!;
  if (move?.number === number) return lev.walk ? (move.kind === 'put' || lev.carrying ? 'Лев несе' : 'Лев іде') : `Лев ${cookVerb(state)}`;
  const by = cover?.by;
  if (!by || by === 'prep') return undefined;
  if (by === 'pass') return 'На видачі';
  if (by === 'pan') return 'На плиті';
  if (by === 'aside') return 'Відкладено';
  const hero = state.characters.find(({ id }) => id === by);
  if (hero) {
    if (hero.walk?.targetId) return `${heroRoles[hero.id].name} несе`;
    return hero.task?.stage === 'working' && hero.task.dishId ? `Лев ${cookVerb(state)}` : `У ${heroRoles[hero.id].genitive}`;
  }
  const worker = findWorker(by)!;
  return worker.jobs.includes('cook') ? undefined : `${worker.name} несе`;
}

/**
 * The orders `taker` can still bring a dish to, in priority order. A plated dish in another hall hand
 * stands for one of them, the table they walk to if it fits, unless they are taking it back to the pass.
 */
export function dueOrders(state: GameState, taker: CharacterState | WorkerState): { dishId: string; tableId: string }[] {
  const due = state.orders.flatMap(({ dishId, guestId }) => {
    const guest = state.guests.find(g => g.id === guestId && g.phase === 'waiting-food');
    return guest ? [{ dishId, tableId: guest.tableId! }] : [];
  });
  for (const other of [...state.characters, ...state.staff]) {
    const { carrying, walk } = other;
    if (other === taker || zoneOf(other) !== 'dining' || !carrying || !isPlated(carrying) || walk?.targetId === PASS_ID) continue;
    const there = due.findIndex(o => o.dishId === carrying.dishId && o.tableId === walk?.targetId);
    const claim = there < 0 ? due.findIndex(o => o.dishId === carrying.dishId) : there;
    if (claim >= 0) due.splice(claim, 1);
  }
  return due;
}

const mira = (state: GameState) => state.characters.find(({ id }) => id === 'hero-2')!;

/** The place on the pass Mira takes from: the oldest food nobody else is bringing, else the oldest somebody waits for, else the oldest. */
function nextOnPass(state: GameState): number {
  const due = dueOrders(state, mira(state));
  const open = state.pass.findIndex(food => due.some(o => o.dishId === food.dishId));
  return open >= 0 ? open : Math.max(0, state.pass.findIndex(food => tablesFor(state, food.dishId).length > 0));
}

/** The tables whose guests wait for this dish. */
export function tablesFor(state: GameState, dishId: string): string[] {
  return state.guests.flatMap(guest => guest.phase === 'waiting-food' && state.orders.some(order => order.guestId === guest.id && order.dishId === dishId)
    ? [guest.tableId!] : []).sort();
}

/** What Mira would take next from the pass, and the tables it suits; null while it is empty. */
export function passPreview(state: GameState): { place: number; dishId: string; tableIds: string[] } | null {
  if (!state.pass.length) return null;
  const place = nextOnPass(state), { dishId } = state.pass[place]!;
  const open = dueOrders(state, mira(state)).flatMap(o => o.dishId === dishId ? [o.tableId] : []).sort();
  return { place, dishId, tableIds: open.length ? open : tablesFor(state, dishId) };
}

/**
 * The stock spoken for by orders with no food yet, as the units
 * each would take, and what that leaves (TR §3.3 «T14 stock», «Shared ingredients», «T29
 * substitutes»). Never stored.
 */
function reserve(state: GameState): { reserved: IngredientId[]; free: Units } {
  const free = unitsOf(state.batches);
  const reserved = uncovered(coverage(state).covers).flatMap(({ dishId }) => holdFor(state, free, dishId));
  return { reserved, free };
}

export const reservedIngredients = (state: GameState): IngredientId[] => reserve(state).reserved;
export const freeUnits = (state: GameState): Units => reserve(state).free;

/** Whether one more order of this dish could be served: from spare food, or from unreserved stock. */
export function canOrder(state: GameState, { id }: Dish): boolean {
  return coverage(state).spare.includes(id) || takePortion(state, freeUnits(state), id) !== null;
}

export type TicketState = 'waiting' | Cover | 'eating' | 'paying';

/** What the player is shown of one order. `tableId` is null once the guest has left the table. */
export interface Ticket { id: string; guestType: Guest['type']; dishId: string; priceMinor: number; tableId: string | null; state: TicketState; next: string; warning?: Warning;
  /** What the first ticket says in place of `next`: `words` without the table, and whether it is Lev's to do. */
  call?: { line: string; words: string; lev: boolean };
  number: number | null; patience: number | null;
  /** Who has it in hand. */
  who?: string;
  /** What a substitute stands in for, or would, in the dish for this order. */
  swapped?: IngredientId[] }
/** The D04 warning of a guest still waiting: to be given, on its way, or spent. */
export type Warning = 'offer' | 'going' | 'done';

function warningOf(state: GameState, guest: Guest): Warning | undefined {
  if (guest.phase !== 'waiting-food') return undefined;
  if (guest.warned) return 'done';
  if (!state.skills.includes('D04') || !canWarn(guest)) return undefined;
  return state.characters.some(({ task }) => task?.operationId === 'warn' && task.guestId === guest.id) ? 'going' : 'offer';
}

/**
 * What Lev is asked to do now: with full hands, where the load goes, else the step of the first
 * ticket. Null when that ticket asks nothing of him.
 */
export function levCall(state: GameState): string | null {
  if ((state.phase !== 'service' && state.phase !== 'closing') || breakLeftTicks(state) > 0) return null;
  const lev = state.characters.find(({ id }) => id === 'hero-1')!;
  if (lev.carrying || lev.load) return loadCall(state, lev).words;
  const waits = washWaits(state, lev);
  if (waits) return waits;
  const [first] = orderTickets(state);
  return first?.call?.lev ? first.call.words : null;
}

/** Why the washing lined up for Lev has not begun, or null. Counter and board work waits only with food in hand. */
function washWaits(state: GameState, lev: CharacterState): string | null {
  if (lev.task || lev.queued?.operationId !== 'wash') return null;
  const job = sinkJob(state, lev);
  if (isSpent(state) && job !== 'stack') return 'Лев відпрацював своє';
  return ownerOf(state, job === 'stack' ? 'drainer' : 'sink') ? 'Мийка зайнята' : null;
}

/** What Mira's portrait says of a payer she waits for, or of dirty ware left in her hands, or null. */
export function miraCall(state: GameState): string | null {
  if (state.phase !== 'service' && state.phase !== 'closing') return null;
  const mira = state.characters.find(({ id }) => id === 'hero-2')!;
  const call: CallWords | null = mira.walk && isAwaiting(mira.walk) ? 'Чекає на гостя'
    : mira.load && !mira.task && !mira.walk?.targetId ? 'Віднеси посуд на стійку' : null;
  return call;
}

/** One ticket per order, in priority order. Its state is derived and never stored. */
export function orderTickets(state: GameState): Ticket[] {
  const { covers } = coverage(state);
  // Paid trays have already left stock. Quote the remaining orders in priority order.
  const free = unitsOf(state.batches);
  let number = 0;
  const lev = state.characters.find(({ id }) => id === 'hero-1')!;
  const at = lev.walk?.targetId ?? (lev.task?.stage === 'working' ? lev.task.targetId : null);
  const move = at ? kitchenMove(state, at) : null;
  const sorted = [...state.orders.filter(order => waitsForFood(state, order)), ...state.orders.filter(order => !waitsForFood(state, order))];
  return sorted.map(order => {
    const guest = state.guests.find(g => g.id === order.guestId)!;
    const ticketState: TicketState = guest.phase === 'waiting-food' ? covers.get(order)?.at ?? 'waiting'
      : guest.phase === 'eating' ? 'eating' : 'paying';
    let next: string;
    const place = guest.phase === 'waiting-food' ? ++number : null;
    let call: (Call & { lev: boolean }) | null = null;
    // Food already served says nothing more about what went into it.
    let swapped = covers.get(order)?.swapped;
    if (ticketState === 'waiting') {
      const recipe = takePortion(state, free, order.dishId);
      if (!recipe) next = 'Немає продуктів';
      else if (order.dishId === 'tea' && !kettleAvailable(state)) next = 'Чайник зайнятий';
      else if (!wareSpare(state, order.dishId)) next = NO_WARE_WORDS[noWare(order.dishId)];
      else {
        swapped = recipe.swaps.map(swap => swap.ingredient);
        const cook = state.staff.find(({ id, works }) => works && findWorker(id)!.jobs.includes('cook'));
        next = !isSpent(state) ? order.dishId === 'tea' ? 'Взяти чайник' : startAt.take
          : cook && cookDishes(state, cook.id).includes(order.dishId) ? `Візьме ${findWorker(cook.id)!.name}` : 'Лев відпрацював своє';
        if (place === 1 && !isSpent(state)) call = { lev: true, ...breakLeftTicks(state) ? no('У Лева перерва') : lev.carrying || lev.load ? no('Руки зайняті') : say(takeCall(order.dishId)) };
      }
      // Why it cannot be begun is his to read too.
      if (place === 1) call ??= { lev: true, ...no(next as CallWords) };
    } else if (ticketState === 'eating') next = 'Гість їсть';
    else if (ticketState === 'paying') next = 'Прийняти оплату';
    else {
      next = ticketState === 'prepared' && state.aside ? 'Полиця зайнята' : covers.get(order)!.next;
      if (place === 1) call = coverCall(state, order, covers.get(order)!);
    }
    const warning = warningOf(state, guest);
    const line = call && (call.blocked ? call.words : `${call.words} · стіл ${guest.tableId!.split('-')[1]}`);
    const who = place === null ? undefined : whoIsOn(state, covers.get(order) ?? null, place, move);
    return { id: order.id, guestType: guest.type, dishId: order.dishId, priceMinor: order.priceMinor, tableId: guest.tableId, state: ticketState, next, ...(call && { call: { line: line!, words: call.words, lev: call.lev } }), ...(who && { who }), number: place, patience: guest.phase === 'waiting-food' ? Math.min(100, Math.max(0, Math.round(100 * guest.patience / fullPatience(guest.type, state.day)))) : null, ...(warning && { warning }), ...(swapped?.length && { swapped }) };
  });
}

/**
 * The line that stays up while a hired hand stands with food: only the first ticket says why, and there
 * may be none. The cook's board and counter are free again in seconds, so there the first ticket is enough.
 */
export function waitingLine(state: GameState): string | null {
  const cook = cookWaits(state);
  const first = cook && (cook.for === 'board' || cook.for === 'counter') ? orderTickets(state)[0] : undefined;
  const onTicket = !!cook && (first?.call?.words ?? first?.next) === `${cook.name} ${cook.words}`;
  const waits = (onTicket ? null : cook) ?? waiterWaits(state) ?? assistantWaits(state);
  return waits ? `${waits.name} ${waits.words}` : null;
}

/** Why a hero can do nothing at the target now, or null. Besides another hero's work, only a stove, broken or busy, the shelf, the pass and the rack refuse. */
export function useRejection(state: GameState, hero: CharacterState, targetId: string): UseRejection | null {
  if (!worksAt(hero.id, targetId)) return 'other-hero';
  // Nothing to say about what is not in the room: the walk there is refused as unknown.
  if (!isInstalled(state, targetId)) return null;
  // A cook's stove is his, whether he is on the way to it or watching his pan.
  if (isStove(targetId) && isOut(state, targetId) && !state.stations[targetId]) return 'broken';
  if (isStove(targetId)) return state.staff.some(({ walk, task }) => walk?.targetId === targetId || task?.targetId === targetId) ? 'target-reserved' : stoveRejection(state, hero, targetId);
  if (targetId === ASIDE_ID) return shelfRejection(state, hero);
  if ((targetId === 'cutting-board' || targetId === 'counter') && !hero.carrying && !hero.load) return ownerOf(state, targetId) ? 'target-reserved' : 'take-first';
  if (targetId === RACK_ID && takesFromRack(state, hero)) return hero.carrying ? 'hands-full' : isSpent(state) ? 'spent' : null;
  // With empty hands a tap on the rack is for washing, which has to wait for the sink. A load can still go back.
  if (targetId === RACK_ID && heroRoles[hero.id].zone === 'kitchen' && !hero.load && state.rack.plate + state.rack.cup && sinkHeld(state, hero)) return 'target-reserved';
  if (targetId === PASS_ID && hero.load) return 'hands-full';
  // Mira's jobs wait until the ware is on the rack. Arriving at a table of her round is not a job.
  if (handsHoldWare(hero) && targetId !== RACK_ID && hero.task?.targetId !== targetId) return 'hands-full';
  if (targetId !== PASS_ID || !hero.carrying) return null;
  if (!isPlated(hero.carrying)) return 'not-plated';
  return state.pass.length >= PASS_PLACES ? 'pass-full' : null;
}

/** What a hero does on arriving at a target, judged at this tick. */
export function useTarget(state: GameState, hero: CharacterState, targetId: string): (OrderEvent | HeatEvent | GuestEvent | GrowthEvent | WareEvent | TaskEvent)[] {
  // Work of the other hero is refused also where arriving does nothing.
  if (!isInstalled(state, targetId) || (!isUsedOnArrival(targetId) && worksAt(hero.id, targetId))) return [];
  const reason = useRejection(state, hero, targetId);
  if (reason) return [{ type: 'ACTION_SKIPPED', characterId: hero.id, targetId, reason }];
  if (isStove(targetId)) return useStove(state, hero, targetId);
  if (targetId === ASIDE_ID) return useShelf(state, hero);
  if (targetId === PASS_ID) return usePass(state, hero);
  if (targetId === RACK_ID) return arriveAtRack(state, hero);
  if (targetId === DESK_ID) return useDesk(state, hero);
  if (targetId === ENTRANCE_ID) return greetQueue(state);
  return useTable(state, hero, targetId);
}

/** The daughter at the door says hello to everyone who is queueing. */
function greetQueue(state: GameState): GuestEvent[] {
  return state.guests.filter(guest => guest.phase === 'queue').flatMap(guest => greet(guest, state));
}

/** The choice of a seated guest, by the hero at the table or by the electronic queue (null). */
function takeOrder(state: GameState, guest: Guest, characterId: HeroId | null): (OrderEvent | GuestEvent | GrowthEvent)[] {
  const events: (OrderEvent | GuestEvent)[] = [];
  // The scripted first guest draws like anyone, from a menu of one.
  const stopped = stopListOf(state);
  // Only Mira remembers the regular; a waiter or the queue takes an ordinary order.
  const usual = guest.type === 'regular' && characterId ? findDish(state.regular.favorite ?? '') : undefined;
  const choose = (canMake: (dish: Dish) => boolean) => guest.type === 'critic' ? bestKnownDish(state, guest, canMake) : chooseDish(state, guest, canMake);
  let dish = usual ? offerUsual(state, guest, usual)
    : choose(found => !stopped.includes(found.id) && (guest.id !== firstGuest.id || found.id === firstGuest.dishId));
  if (!usual && dish && !canOrder(state, dish)) {
    events.push({ type: 'DISH_UNAVAILABLE', guestId: guest.id, dishId: dish.id });
    if (!guest.substituted) guest.patience = Math.max(0, guest.patience - Math.round(fullPatience(guest.type, state.day) * 0.25));
    guest.substituted = true;
    dish = choose(found => !stopped.includes(found.id) && canOrder(state, found));
  }
  if (!dish) {
    const affordable = allDishes.some(d => state.menu.includes(d.id) && state.prices[d.id]! <= guest.budgetMinor);
    leave(state, guest, affordable ? (state.items.includes(AUTO_STOP_LIST) ? 'informed' : 'stockout') : 'priced-out', events);
    return events;
  }
  const order: Order = { id: guest.id, guestId: guest.id, dishId: dish.id, priceMinor: state.prices[dish.id]! };
  state.orders.push(order);
  recordOrder(state, guest, order);
  guest.phase = 'waiting-food';
  guest.sinceTick = state.tick;
  const likes = guestTypes.find(type => type.id === guest.type)!.likes;
  const recognised: OrderEvent[] = !usual ? [] : dish.id === usual.id ? [{ type: 'USUAL_OFFERED', guestId: guest.id, dishId: usual.id }]
    : [{ type: 'USUAL_MISSING', guestId: guest.id, dishId: usual.id, offeredId: dish.id }];
  return [...events, ...likes.flatMap(tag => dish.tags.includes(tag) ? observe(state, `${guest.type}:${tag}`) : []), { type: 'ORDER_TAKEN', orderId: order.id, guestId: guest.id, characterId }, ...recognised];
}

/** The critic asks for what is cooked here best: the most served by Lev's own hands, then the dearest. */
function bestKnownDish(state: GameState, guest: Guest, canMake: (dish: Dish) => boolean): Dish | undefined {
  return allDishes.filter(dish => state.menu.includes(dish.id) && state.prices[dish.id]! <= guest.budgetMinor && canMake(dish))
    .sort((a, b) => (state.mastery[b.id] ?? 0) - (state.mastery[a.id] ?? 0) || b.priceMinor - a.priceMinor)[0];
}

/**
 * The usual if it is on the menu, within budget and to be had. Otherwise Mira offers something like
 * it, else anything there is, and the review counts it as a substitute.
 */
function offerUsual(state: GameState, guest: Guest, usual: Dish): Dish | undefined {
  const stopped = stopListOf(state);
  const toBeHad = (dish: Dish) => !stopped.includes(dish.id) && canOrder(state, dish);
  if (state.menu.includes(usual.id) && state.prices[usual.id]! <= guest.budgetMinor && toBeHad(usual)) return usual;
  guest.substituted = true;
  return chooseDish(state, guest, dish => toBeHad(dish) && dish.tags.some(tag => usual.tags.includes(tag))) ?? chooseDish(state, guest, toBeHad);
}

/** Take a seated guest's order without greeting. Recheck the table on arrival: another
 * actor may already have taken the order, or the guest may have left. */
export function takeOrderAtTable(state: GameState, tableId: string): (OrderEvent | GuestEvent | GrowthEvent)[] {
  const guest = state.guests.find(g => g.tableId === tableId && g.phase === 'ordering');
  return guest ? takeOrder(state, guest, null) : [];
}

/** With the electronic queue a guest orders on sitting down, without a greeting (TR §3.3 «D11»). The regular waits for Mira. */
export function takeSeatedOrders(state: GameState): (OrderEvent | GuestEvent | GrowthEvent)[] {
  if (!state.items.includes('e-queue')) return [];
  return state.guests.filter(guest => guest.phase === 'ordering' && guest.tableId !== null && guest.type !== 'regular')
    .flatMap(guest => takeOrderAtTable(state, guest.tableId!));
}

function useTable(state: GameState, hero: CharacterState, targetId: string): (OrderEvent | GuestEvent | GrowthEvent)[] {
  // Arriving to clear or to warn is not a tap on the table.
  if (hero.task?.targetId === targetId) return [];
  const guest = state.guests.find(g => g.tableId === targetId);
  const characterId = hero.id;
  // Also greeted when it turns out that there is nothing for them.
  if (guest?.phase === 'ordering') return [...greet(guest, state), ...takeOrder(state, guest, characterId)];
  const skipped = (reason: 'nothing-to-serve' | 'wrong-dish' | 'not-plated'): OrderEvent[] => [{ type: 'ACTION_SKIPPED', characterId, targetId, reason }];
  if (guest?.phase !== 'waiting-food' || !hero.carrying) return skipped('nothing-to-serve');
  const order = state.orders.find(o => o.guestId === guest.id)!;
  if (order.dishId !== hero.carrying.dishId) return skipped('wrong-dish');
  if (!isPlated(hero.carrying)) return skipped('not-plated');
  return serveAtTable(state, hero, targetId);
}

/** Deliver only if the guest still wants this food; a worker may arrive after Mira. */
export function serveAtTable(state: GameState, actor: CharacterState | WorkerState, targetId: string): (OrderEvent | GrowthEvent)[] {
  const guest = state.guests.find(g => g.tableId === targetId && g.phase === 'waiting-food');
  const order = guest && state.orders.find(o => o.guestId === guest.id && o.dishId === actor.carrying?.dishId);
  if (!guest || !order || !actor.carrying || !isPlated(actor.carrying)) return [];
  const characterId = 'id' in actor && (actor.id === 'hero-1' || actor.id === 'hero-2') ? actor.id : 'hero-2';
  if (actor.carrying.costMinor && !post(state, 'cogs', actor.carrying.costMinor, order.id)) return [];
  // The bonus is what Lev knew before this serving. A cook's food has none and teaches Lev nothing.
  const byStaff = !!actor.carrying.byStaff;
  const servings = state.mastery[order.dishId] ?? 0;
  const quality = qualityOf(actor.carrying, state.tick, byStaff ? 0 : masteryOf(servings).bonus + (state.skills.includes('J03') ? 8 : 0));
  if (!byStaff) state.mastery[order.dishId] = servings + 1;
  guest.quality = quality;
  guest.ware = wareOf(order.dishId);
  if (actor.carrying.fromPrep && state.tick - guest.sinceTick <= PREP_TIP.ticks) order.tipMinor = PREP_TIP.minor;
  // Only one joint choice is ever held.
  if (state.skills.includes('J03') && !byStaff && quality >= TRADITION_TIP.quality) order.tipMinor = (order.tipMinor ?? 0) + TRADITION_TIP.minor;
  if (state.skills.includes('J04') && state.tick - guest.sinceTick <= FUTURE_TIP.ticks) order.tipMinor = (order.tipMinor ?? 0) + FUTURE_TIP.minor;
  if (state.skills.includes('J05') && REGULAR_PLACE.guests.includes(guest.type)) order.tipMinor = (order.tipMinor ?? 0) + REGULAR_PLACE.tipMinor;
  if (actor.id === 'waiter-1') order.tipMinor = (order.tipMinor ?? 0) + WAITER_TIP_MINOR;
  actor.carrying = null;
  if (state.skills.includes('D01')) state.book.visits[guest.type] = (state.book.visits[guest.type] ?? 0) + 1;
  recordDelivery(state, order);
  if (guest.type === 'regular') keepUsual(state, order.dishId);
  guest.phase = 'eating';
  guest.sinceTick = state.tick;
  callOffVisit(state, guest.id);
  // Lev earns it, though the daughter carried the dish; half of it as the mentor of a hired cook.
  return [{ type: 'FOOD_SERVED', orderId: order.id, guestId: guest.id, characterId, dishId: order.dishId, quality, ...(byStaff && { byStaff }), ...(guest.warned && { warned: true }) },
    ...gainXp(state, 'hero-1', byStaff ? Math.floor(servedXp(quality) / 2) : servedXp(quality)),
    ...(guest.warned ? gainXp(state, 'hero-2', 5) : [])];
}

/** Puts down what the hero holds. The hall side also takes: the oldest food somebody waits for, else the oldest. */
function usePass(state: GameState, hero: CharacterState): OrderEvent[] {
  const characterId = hero.id;
  if (hero.carrying) {
    const { dishId } = hero.carrying;
    state.pass.push(hero.carrying);
    hero.carrying = null;
    return [{ type: 'FOOD_PASSED', characterId, dishId }];
  }
  if (!state.pass.length || heroRoles[characterId].zone !== 'dining') return [];
  const [food] = state.pass.splice(nextOnPass(state), 1);
  hero.carrying = food!;
  return [{ type: 'FOOD_PICKED', characterId, dishId: food!.dishId }];
}

/** One sale at the desk or at last call. The menu price stays fixed for the review and guest book. */
export function collectPayment(state: GameState, guest: Guest, order: Order, characterId: HeroId | null): (OrderEvent | GuestEvent | GrowthEvent)[] {
  const { id, guestId, priceMinor, tipMinor } = order;
  if (!post(state, 'sale', priceMinor + (tipMinor ?? 0), id)) return [];
  // At last call the guest may still have the dish.
  if (guest.ware) {
    putOnRack(state, guest.ware);
    guest.ware = null;
  }
  const events: (OrderEvent | GuestEvent | GrowthEvent)[] = [
    { type: 'ORDER_PAID', orderId: id, guestId, characterId, priceMinor, ...(tipMinor && { tipMinor }) },
  ];
  leave(state, guest, 'paid', events);
  state.orders = state.orders.filter(o => o !== order);
  events.push(...gainXp(state, 'hero-2', PAID_XP));
  return events;
}

/** Who has waited at the desk longest. */
const nextPayer = (state: GameState) => state.guests.reduce<Guest | undefined>((first, g) =>
  g.phase === 'paying' && (!first || g.sinceTick < first.sinceTick) ? g : first, undefined);
/** Whether somebody is still on the way to the desk with money. */
const payerComing = (state: GameState) => state.guests.some(({ phase }) => phase === 'to-desk');

/** Takes the money of the guest who has waited longest, or waits there for one who is still walking over. */
function useDesk(state: GameState, hero: CharacterState): (OrderEvent | GuestEvent | GrowthEvent)[] {
  const guest = nextPayer(state);
  if (!guest) {
    if (!payerComing(state)) return [];
    hero.walk = { targetId: DESK_ID, path: [], stepTicks: 0 };
    return [{ type: 'PAYMENT_AWAITED', characterId: hero.id }];
  }
  const order = state.orders.find(o => o.guestId === guest.id)!;
  return collectPayment(state, guest, order, hero.id);
}

/** Whoever waits at the desk takes the money as the guest gets there, or leaves off when nobody is coming. */
export function serveDesk(state: GameState): (OrderEvent | GuestEvent | GrowthEvent)[] {
  const hero = state.characters.find(({ walk }) => walk?.targetId === DESK_ID && isAwaiting(walk));
  if (!hero || (!nextPayer(state) && payerComing(state))) return [];
  hero.walk = null;
  return useDesk(state, hero);
}

/** The load is binned: one write-off, and a plated dish leaves its dirty ware in the hands. */
export function discardFood(state: GameState, hero: CharacterState): OrderEvent[] | 'empty-hands' {
  const food = hero.carrying;
  if (!food) return 'empty-hands';
  const { dishId, costMinor } = food;
  if (costMinor) post(state, 'waste', costMinor, dishId);
  if (isPlated(food)) (hero.load ??= []).push(wareOf(dishId));
  hero.carrying = null;
  return [{ type: 'FOOD_DISCARDED', characterId: hero.id, dishId, costMinor }];
}

/**
 * Why the shelf does nothing for Lev's hands, or null. It takes one load that is not plated and gives
 * it back only into empty hands, never beside dirty ware.
 */
export function shelfRejection(state: GameState, hero: CharacterState): AsideRejection | null {
  if (hero.carrying) return isPlated(hero.carrying) ? 'nothing-to-set-aside' : state.aside ? 'aside-taken' : null;
  if (hero.load) return state.aside ? 'hands-full' : 'nothing-to-set-aside';
  if (!state.aside) {
    const order = openOrders(state).find(o => o.prepared);
    if (order && !wareSpare(state, order.dishId)) return noWare(order.dishId);
  }
  return null;
}

/** What Lev does at the shelf: leaves his load there, or takes what waits there. Call only when `shelfRejection` is null. */
function useShelf(state: GameState, hero: CharacterState): OrderEvent[] {
  if (!hero.carrying && !state.aside) {
    const order = openOrders(state).find(o => o.prepared);
    if (!order) return [];
    hero.carrying = takePrep(state, order.dishId);
    return [{ type: 'FOOD_TAKEN_BACK', characterId: hero.id, dishId: order.dishId }];
  }
  const food = hero.carrying ?? state.aside;
  if (!food) return [];
  const put = food === hero.carrying;
  state.aside = put ? food : null;
  hero.carrying = put ? null : food;
  return [{ type: put ? 'FOOD_SET_ASIDE' : 'FOOD_TAKEN_BACK', characterId: hero.id, dishId: food.dishId }];
}

/** Whether «Відкласти й зняти» is open: only his full hands keep Lev from the pan, and the shelf is free. */
export const offersShelf = (state: GameState, hero: CharacterState, slot: StoveSlot): boolean =>
  hero.carrying !== null && !shelfRejection(state, hero) && useRejection(state, hero, slot) === 'hands-full';

/**
 * At the shelf on the way of «Відкласти й зняти»: Lev leaves his load and sets off back to the pan,
 * which is judged again when he gets there. A load thrown away on the way leaves only the walk back.
 */
export function shelveAndReturn(state: GameState, hero: CharacterState, back: StoveSlot): ReturnType<typeof useTarget> {
  const skipped = (targetId: string, reason: UseRejection | WalkRejection): OrderEvent => ({ type: 'ACTION_SKIPPED', characterId: hero.id, targetId, reason });
  const refused = hero.carrying && shelfRejection(state, hero);
  if (refused) return [skipped(ASIDE_ID, refused)];
  const events = hero.carrying ? useShelf(state, hero) : [];
  const ordered = orderWalk(state, hero, back);
  return typeof ordered === 'string' ? [...events, skipped(back, ordered)] : events;
}

export function refuseOrder(state: GameState, orderId: string): GuestEvent[] | 'unknown-order' {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return 'unknown-order';
  const guest = state.guests.find(g => g.id === order.guestId && g.phase === 'waiting-food');
  if (!guest) return 'unknown-order';
  state.orders = state.orders.filter(o => o !== order);
  const events: GuestEvent[] = [{ type: 'ORDER_DROPPED', orderId: order.id, guestId: guest.id }];
  leave(state, guest, 'refused', events);
  return events;
}

/** Move an existing order to the front without disturbing the others. */
export function prioritizeOrder(state: GameState, orderId: string): boolean | 'unknown-order' {
  const index = state.orders.findIndex(order => order.id === orderId);
  if (index < 0) return 'unknown-order';
  if (index === 0) return false;
  state.orders.unshift(state.orders.splice(index, 1)[0]!);
  return true;
}
