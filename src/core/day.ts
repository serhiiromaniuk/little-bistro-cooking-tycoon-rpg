// The end of a day and the start of the next one (TR §3.3 «T16 day»): closing, the deadline, the
// evening that closes the books, the night, and what is kept of a finished day.
import { day1Gift, gainXp, PROFIT_XP, type Growth, type GrowthEvent } from './growth.ts';
import { leave, ratingFlowRatio, type GuestEvent, type LeaveReason } from './guests.ts';
import { keepHeat, type HeatEvent } from './heat.ts';
import { CASH_FLOOR_MINOR, closeBooks, daySums, LOAN_MINOR, post, salesToCover, type BooksEvent, type DaySums } from './ledger.ts';
import { addSupplies, coveredPortions, EMERGENCY_DISHES, holdsSupplies, preparedPortions, receiveDeliveries, removeExpired, stockOn } from './stock.ts';
import { SUBSTITUTES_SKILL } from './substitutes.ts';
import { collectPayment, type OrderEvent } from './orders.ts';
import { criticColumn, dayScores, reputationAfter, reviewGroups, START_REPUTATION, type CriticColumn, type ReviewGroup } from './reviews.ts';
import { heroStartCells, type GameState } from './state.ts';
import { endWalks } from './movement.ts';
import { allDishes, dishes, findDish, masteryOf } from '../content/dishes.ts';
import { trimOrders } from './book.ts';
import { findWorker, type WorkerJob } from '../content/staff.ts';
import { countWorkDay, openRooms } from './works.ts';
import type { StaffEvent } from './staff.ts';
import type { LabEvent } from './lab.ts';
import { closeRecipeNight } from './newRecipes.ts';

export const CLOSING_TICKS = 600;
export const HISTORY_DAYS = 30;
/** A night with fewer portions than this in stock, and little money, is short (GDD §7, TUNE). */
export const NEEDED_PORTIONS = 6;
/** Open days that must finish after the last payment before the next loan. */
export const LOAN_COOLDOWN_DAYS = 7;

export type LossReason = Exclude<LeaveReason, 'paid'>;

/** What the events of the day say. */
export interface Tally {
  arrived: number;
  paid: number;
  /** Tips already included in the day's revenue. */
  tipsMinor: number;
  /** Guests lost, by reason. A reason nobody left for is absent. */
  lost: Partial<Record<LossReason, number>>;
  /** Dishes served, by dish ID. */
  served: Record<string, number>;
  /** Those of them a hired cook made, which add nothing to mastery. */
  servedByStaff: Record<string, number>;
  /** Times a guest chose a dish there was no food for, by dish ID. */
  missing: Record<string, number>;
  /** What was written off, in kopiykas, by why. A cause that lost nothing is absent. */
  wasted: Partial<Record<WasteCause, number>>;
  /** The work of hired staff: tables cleared, and plates and cups washed. */
  helped: Partial<Record<WorkerJob, number>>;
}

export const wasteCauses = ['burnt', 'thrown', 'unsold', 'expired', 'trial'] as const;
export type WasteCause = typeof wasteCauses[number];

/** What is kept of a day: its sums and tally, not the ledger entries. */
export interface DayRecord extends DaySums {
  day: number;
  /** Cash at the start of the day and when it ended. */
  openingMinor: number;
  closingMinor: number;
  tally: Tally;
  /** The rating after the day, in hundredths, and the number of reviews behind the change. */
  reputation: number;
  reviewCount: number;
}

export interface DayReport extends DayRecord {
  /** Revenue less COGS, waste, upkeep, repair and wages. Purchases and equipment are reported apart. */
  resultMinor: number;
  averageCheckMinor: number;
}

/** The report of the day being played, with what moved the rating. */
export interface EveningReport extends DayReport {
  /** The rating the day began with, in hundredths. */
  reputationBefore: number;
  /** What the day's change of rating does to the flow with today's plans; 1 is none (`ratingFlowRatio`). */
  flowRatio: number;
  groups: ReviewGroup[];
  /** Whether the day was closed early, which is a review of its own beside the groups. */
  closedEarly: boolean;
  /** The critic's column, on a day they judged. */
  critic: CriticColumn | null;
  /** Where each hero stands, with the XP gained today. */
  growth: Growth;
  /** Money moved on the night before this day; a night comes after its day's report. */
  lastNight: Pick<DaySums, 'purchasesMinor' | 'equipmentMinor' | 'resaleMinor' | 'loanMinor'>;
  /** What is still owed on the loan. */
  debtMinor: number;
  /** Who was on the shift today, and whether the till was short of their wage. */
  shifts: { workerId: string; short: boolean }[];
  /** The dishes that reached a new stage of mastery today, with that stage. */
  mastered: { dishId: string; stage: string; bonus: number }[];
}

export type DayEvent = { type: 'CLOSING_STARTED' | 'EVENING_STARTED' | 'NIGHT_STARTED' | 'DAY_STARTED' };

/** Where a change of phase reports what it did. */
type Sink<E> = { push(...events: E[]): unknown };

export function emptyTally(): Tally {
  return { arrived: 0, paid: 0, tipsMinor: 0, lost: {}, served: {}, servedByStaff: {}, missing: {}, wasted: {}, helped: {} };
}

export function countEvents(tally: Tally, events: readonly { type: string }[]): void {
  const waste = (cause: WasteCause, minor: number) => { if (minor) tally.wasted[cause] = (tally.wasted[cause] ?? 0) + minor; };
  for (const event of events as readonly (GuestEvent | OrderEvent | HeatEvent | BooksEvent | StaffEvent | LabEvent)[]) {
    if (event.type === 'GUEST_ARRIVED') tally.arrived += 1;
    else if (event.type === 'ORDER_PAID') {
      tally.paid += 1;
      tally.tipsMinor += event.tipMinor ?? 0;
    }
    else if (event.type === 'FOOD_SERVED') {
      tally.served[event.dishId] = (tally.served[event.dishId] ?? 0) + 1;
      if (event.byStaff) tally.servedByStaff[event.dishId] = (tally.servedByStaff[event.dishId] ?? 0) + 1;
    }
    else if (event.type === 'GUEST_LEFT' && event.reason !== 'paid') tally.lost[event.reason] = (tally.lost[event.reason] ?? 0) + 1;
    else if (event.type === 'DISH_UNAVAILABLE') tally.missing[event.dishId] = (tally.missing[event.dishId] ?? 0) + 1;
    else if (event.type === 'DISH_DISCARDED') waste('burnt', event.costMinor);
    else if (event.type === 'FOOD_DISCARDED') waste('thrown', event.costMinor);
    else if (event.type === 'BOOKS_CLOSED') waste('unsold', event.wasteMinor);
    else if (event.type === 'LAB_TRIED') waste('trial', event.costMinor);
    else if (event.type === 'WORKER_DONE') tally.helped[event.operationId] = (tally.helped[event.operationId] ?? 0) + event.count;
  }
}

/** The day being played, as it would be kept if it ended now. */
export function todayRecord(state: GameState): DayRecord {
  return { day: state.day, openingMinor: state.ledger.openingMinor, closingMinor: state.cashMinor, ...daySums(state.ledger), tally: structuredClone(state.tally),
    reputation: state.reputation, reviewCount: dayScores(state.reviews, state.earlyCloseTicks !== null).length };
}

/** Revenue less COGS, waste, upkeep, repair and wages. */
const resultOf = ({ revenueMinor, cogsMinor, wasteMinor, upkeepMinor, repairMinor, wagesMinor }: DaySums) => revenueMinor - cogsMinor - wasteMinor - upkeepMinor - repairMinor - wagesMinor;

export function dayReport(record: DayRecord): DayReport {
  const { revenueMinor, tally } = record;
  return { ...record, resultMinor: resultOf(record),
    averageCheckMinor: tally.paid ? Math.round(revenueMinor / tally.paid) : 0 };
}

export function eveningReport(state: GameState): EveningReport {
  const before = state.history.at(-1);
  const { purchasesMinor = 0, equipmentMinor = 0, resaleMinor = 0, loanMinor = 0 } = before ?? {};
  const reputationBefore = before?.reputation ?? START_REPUTATION;
  return { ...dayReport(todayRecord(state)), reputationBefore, flowRatio: ratingFlowRatio(state, reputationBefore), groups: reviewGroups(state.reviews), closedEarly: state.earlyCloseTicks !== null, critic: criticColumn(state.reviews),
    growth: structuredClone(state.growth), lastNight: { purchasesMinor, equipmentMinor, resaleMinor, loanMinor }, debtMinor: state.loan?.owedMinor ?? 0,
    shifts: state.ledger.entries.filter(({ kind }) => kind === 'wages').map(({ entityId, amountMinor }) => ({ workerId: entityId, short: amountMinor < findWorker(entityId)!.wageMinor })),
    mastered: movedUp(state) };
}

/** A dish moved up if the servings before today's were at a lower stage. */
function movedUp({ mastery, tally }: Pick<GameState, 'mastery' | 'tally'>): EveningReport['mastered'] {
  return allDishes.flatMap(({ id }) => {
    const now = masteryOf(mastery[id]);
    return now.bonus > masteryOf((mastery[id] ?? 0) - (tally.served[id] ?? 0) + (tally.servedByStaff[id] ?? 0)).bonus ? [{ dishId: id, stage: now.name, bonus: now.bonus }] : [];
  });
}

/** The first seven shifts added up, on the evening of Day 7. */
export interface WeekReport extends DaySums {
  openingMinor: number;
  closingMinor: number;
  resultMinor: number;
  tally: Tally;
  /** The rating the week began with and ends with, in hundredths. */
  reputationBefore: number;
  reputation: number;
}

export const WEEK_DAYS = 7;

export function weekReport(state: GameState): WeekReport | null {
  if (state.day !== WEEK_DAYS || state.phase !== 'evening') return null;
  const records = [...state.history, todayRecord(state)];
  return { ...addUp(records), openingMinor: records[0]!.openingMinor, closingMinor: state.cashMinor,
    reputationBefore: START_REPUTATION, reputation: state.reputation };
}

/** Finished days added up: their sums, the result of those and their tallies. */
export function addUp(records: readonly DayRecord[]): DaySums & { resultMinor: number; tally: Tally } {
  const sum = (key: keyof DaySums) => records.reduce((total, record) => total + record[key], 0);
  const sums: DaySums = { revenueMinor: sum('revenueMinor'), cogsMinor: sum('cogsMinor'), wasteMinor: sum('wasteMinor'), upkeepMinor: sum('upkeepMinor'), repairMinor: sum('repairMinor'), wagesMinor: sum('wagesMinor'),
    purchasesMinor: sum('purchasesMinor'), equipmentMinor: sum('equipmentMinor'), resaleMinor: sum('resaleMinor'), loanMinor: sum('loanMinor'), repaymentMinor: sum('repaymentMinor') };
  const tally = emptyTally();
  const add = <K extends string>(into: Partial<Record<K, number>>, from: Partial<Record<K, number>>) => {
    for (const [key, count] of Object.entries(from) as [K, number][]) into[key] = (into[key] ?? 0) + count;
  };
  for (const record of records) {
    tally.arrived += record.tally.arrived;
    tally.paid += record.tally.paid;
    tally.tipsMinor += record.tally.tipsMinor;
    add(tally.lost, record.tally.lost);
    add(tally.served, record.tally.served);
    add(tally.servedByStaff, record.tally.servedByStaff);
    add(tally.missing, record.tally.missing);
    add(tally.wasted, record.tally.wasted);
    add(tally.helped, record.tally.helped);
  }
  return { ...sums, resultMinor: resultOf(sums), tally };
}

/** What D06 shows at night: the money paid out today and what it takes to earn the equipment back. */
export interface SpendingReport {
  purchasesMinor: number;
  equipmentMinor: number;
  upkeepMinor: number;
  repairMinor: number;
  wagesMinor: number;
  totalMinor: number;
  paid: number;
  salesToCover: number | null;
}

/** Waste and COGS are food already paid for, so they are not spending. */
export function spendingReport(state: GameState): SpendingReport {
  const sums = daySums(state.ledger), { purchasesMinor, equipmentMinor, upkeepMinor, repairMinor, wagesMinor } = sums, { paid } = state.tally;
  return { purchasesMinor, equipmentMinor, upkeepMinor, repairMinor, wagesMinor, totalMinor: purchasesMinor + equipmentMinor + upkeepMinor + repairMinor + wagesMinor, paid, salesToCover: salesToCover(sums, paid) };
}

/**
 * How many portions of the current menu the stock and the containers hold for tomorrow, counted up
 * to the six a night needs. It is asked at night, so what is on its last day is not counted, and what
 * arrives in the morning is.
 */
export function menuPortions({ batches, deliveries, preps, menu, day, skills }: Pick<GameState, 'batches' | 'deliveries' | 'preps' | 'menu' | 'day' | 'skills'>): number {
  const prepared = preparedPortions(preps.filter(prep => prep.lastDay > day && menu.includes(prep.dishId)));
  return Math.min(NEEDED_PORTIONS, prepared + coveredPortions(stockOn({ batches, deliveries }, day + 1), menu.map(id => findDish(id)!.ingredients), NEEDED_PORTIONS, skills.includes(SUBSTITUTES_SKILL)));
}

/** Too little money and too little food to go on (GDD §7). */
export function runningShort(state: Pick<GameState, 'cashMinor' | 'batches' | 'deliveries' | 'preps' | 'menu' | 'day' | 'skills'>): boolean {
  return state.cashMinor < CASH_FLOOR_MINOR && menuPortions(state) < NEEDED_PORTIONS;
}

/** One loan at a time, and a rest after it is paid off. */
export function canBorrow({ loan, day }: Pick<GameState, 'loan' | 'day'>): boolean {
  return !loan || (loan.repaidDay !== null && day - loan.repaidDay >= LOAN_COOLDOWN_DAYS);
}

/** Looked at afresh every time, so a purchase or a menu change can bring the offer or take it away. */
export function loanOffered(state: GameState): boolean {
  return state.phase === 'night' && canBorrow(state) && runningShort(state);
}

export type LoanRejection = 'wrong-phase' | 'loan-unavailable';
export interface LoanEvent { type: 'LOAN_TAKEN'; amountMinor: number }

export function takeLoan(state: GameState): LoanEvent[] | LoanRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!loanOffered(state) || !post(state, 'loan', LOAN_MINOR, `loan-${state.day}`)) return 'loan-unavailable';
  state.loan = { borrowedDay: state.day, owedMinor: LOAN_MINOR, repaidDay: null };
  return [{ type: 'LOAN_TAKEN', amountMinor: LOAN_MINOR }];
}

/** The emergency menu is for a night that is short when no loan can be had (GDD §7). */
export function suppliesOffered(state: GameState): boolean {
  return state.phase === 'night' && !canBorrow(state) && !holdsSupplies(state.batches) && runningShort(state);
}

export type SuppliesRejection = 'wrong-phase' | 'supplies-unavailable';
export interface SuppliesEvent { type: 'SUPPLIES_TAKEN' }

/** The free supplies come with tea and toast on the menu. */
export function takeSupplies(state: GameState): SuppliesEvent[] | SuppliesRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  if (!suppliesOffered(state)) return 'supplies-unavailable';
  addSupplies(state.batches, state.day);
  state.menu.push(...EMERGENCY_DISHES.filter(id => !state.menu.includes(id)));
  return [{ type: 'SUPPLIES_TAKEN' }];
}

/** Nobody new comes in, and whoever has not ordered yet goes home. */
export function beginClosing(state: GameState, events: Sink<DayEvent | GuestEvent>): void {
  if (state.phase !== 'service') return;
  state.phase = 'closing';
  state.phaseStartTick = state.tick;
  state.arrivals = [];
  state.seatingStopped = false;
  events.push({ type: 'CLOSING_STARTED' });
  for (const guest of state.guests) {
    if (guest.phase === 'queue' || guest.phase === 'to-table' || guest.phase === 'ordering') leave(state, guest, 'closed', events);
  }
}

export type ShiftRejection = 'wrong-phase' | 'skill-locked';
export interface ShiftEvent { type: 'SEATING_SET'; stopped: boolean }

/** D05 is a choice made while guests can still come in. */
const shiftRejection = ({ phase, skills }: GameState): ShiftRejection | null =>
  phase !== 'service' ? 'wrong-phase' : skills.includes('D05') ? null : 'skill-locked';

/** «Повна посадка», on and off: who comes while it hangs goes away with no review. */
export function setSeating(state: GameState, stopped: boolean): ShiftEvent[] | ShiftRejection {
  const refused = shiftRejection(state);
  if (refused) return refused;
  if (state.seatingStopped === stopped) return [];
  state.seatingStopped = stopped;
  return [{ type: 'SEATING_SET', stopped }];
}

/** «Зачинити раніше»: closing begins at once, and the evening judges it (`dayScores`). */
export function closeEarly(state: GameState, events: Sink<DayEvent | GuestEvent>): ShiftRejection | null {
  const refused = shiftRejection(state);
  if (refused) return refused;
  state.earlyCloseTicks = state.tick - state.phaseStartTick;
  beginClosing(state, events);
  return null;
}

/**
 * The deadline of closing: a guest still waiting for food goes without it, and one who has been
 * served pays where they are. The house is empty afterwards.
 */
export function lastCall(state: GameState, events: Sink<GuestEvent | OrderEvent | GrowthEvent>): void {
  for (const guest of state.guests) {
    const order = state.orders.find(o => o.guestId === guest.id);
    if (!order) {
      if (guest.phase !== 'leaving') leave(state, guest, 'closed', events);
    } else if (guest.phase === 'waiting-food') {
      state.orders = state.orders.filter(o => o !== order);
      events.push({ type: 'ORDER_DROPPED', orderId: order.id, guestId: guest.id });
      leave(state, guest, 'closed', events);
    } else {
      if (guest.phase === 'eating' && guest.tableId && guest.ware) {
        state.tableWares[guest.tableId] = guest.ware;
        guest.ware = null;
      }
      events.push(...collectPayment(state, guest, order, null));
    }
  }
  state.guests = [];
}

/** Once, on the way into the evening: work stops, the books are closed, the rating moves and a profit is rewarded. */
export function beginEvening(state: GameState, events: Sink<DayEvent | BooksEvent | GrowthEvent>): void {
  if (state.phase !== 'closing') return;
  // Nobody stops halfway, where somebody else may stand.
  endWalks(state);
  for (const hero of state.characters) {
    hero.task = null;
    delete hero.queued;
    delete hero.stops;
  }
  for (const worker of state.staff) worker.task = null;
  events.push(...closeBooks(state));
  // After the upkeep, so that new rooms cost nothing on the day they are finished.
  countWorkDay(state);
  if (resultOf(daySums(state.ledger)) > 0) for (const { id } of state.characters) events.push(...gainXp(state, id, PROFIT_XP));
  events.push(...day1Gift(state));
  state.reputation = reputationAfter(state.reputation, dayScores(state.reviews, state.earlyCloseTicks !== null));
  if (criticColumn(state.reviews)?.praised) state.criticPraiseDay = state.day;
  state.phase = 'evening';
  state.phaseStartTick = state.tick;
  events.push({ type: 'EVENING_STARTED' });
}

export function goToNight(state: GameState, events: Sink<GrowthEvent>): boolean {
  if (state.phase !== 'evening') return false;
  state.phase = 'night';
  state.phaseStartTick = state.tick;
  // The transition itself is the once-only marker. Existing saves already past an unlock
  // never receive it retroactively, and replaying the command cannot award it twice.
  for (const dish of dishes) {
    if (dish.fromDay > 1 && dish.fromDay === state.day + 1) events.push(...gainXp(state, 'hero-1', 25));
  }
  return true;
}

/** The finished day joins the history and the next morning begins, in one change. */
export function startNextDay(state: GameState, devShift: GameState['devShift'] = null): boolean {
  if (state.phase !== 'night') return false;
  closeRecipeNight(state);
  const resumeHeat = keepHeat(state);
  state.history = [...state.history, todayRecord(state)].slice(-HISTORY_DAYS);
  state.day += 1;
  state.devShift = devShift;
  openRooms(state);
  trimOrders(state.book, state.day);
  state.ledger = { openingMinor: state.cashMinor, entries: [] };
  state.tally = emptyTally();
  state.stopList = [];
  state.reviews = [];
  state.earlyCloseTicks = null;
  state.breakTick = null;
  state.repairTick = null;
  state.patchTicks = [];
  for (const hero of Object.values(state.growth)) hero.today = 0;
  state.batches = state.batches.filter(batch => batch.count > 0);
  // What arrives this morning is in the stock before the dates are looked at.
  receiveDeliveries(state);
  const expiredMinor = removeExpired(state);
  if (expiredMinor) state.tally.wasted.expired = expiredMinor;
  for (const hero of state.characters) {
    hero.cell = { ...heroStartCells[hero.id] };
    hero.walk = null;
    hero.task = null;
    delete hero.queued;
  }
  // His walk and task ended with the evening, and the books took the food in his hands.
  for (const worker of state.staff) worker.cell = { ...findWorker(worker.id)!.startCell };
  state.phase = 'morning';
  state.phaseStartTick = state.tick;
  resumeHeat();
  return true;
}
