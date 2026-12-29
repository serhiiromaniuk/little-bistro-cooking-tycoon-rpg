// Plain JSON data only (TR §3.1): no class instances, functions, timers or wall-clock values.
import { startBistro, type Bistro } from './decor.ts';
import { startBook, startRegular, type Book, type Regular } from './book.ts';
import type { IngredientId } from '../content/ingredients.ts';
import { startingBatches, type Batch, type Delivery, type Prep } from './stock.ts';
import type { Order } from './orders.ts';
import type { DevShift, ShiftHours } from './shift.ts';
import type { WorkerJob, WorkerOperation } from '../content/staff.ts';
import type { Ledger, Loan } from './ledger.ts';
import { emptyTally, type DayRecord, type Tally } from './day.ts';
import type { Arrival, Guest } from './guests.ts';
import { START_REPUTATION, type Review } from './reviews.ts';
import { startGrowth, type Growth } from './growth.ts';
import { startStory, type Story } from './story.ts';
import type { NewRecipes } from './newRecipes.ts';
import { allDishes, dishes, type WareKind } from '../content/dishes.ts';
import { heroRoles, isShared } from '../content/heroes.ts';
import { inArea, startLayout, STOVE_SLOTS, type Cell, type StoveSlot, type ZoneId } from '../content/layout.ts';
import { findEntry, roomOf, wholeRoom } from './room.ts';
import type { Works } from './works.ts';

export type Phase = 'morning' | 'service' | 'closing' | 'evening' | 'night';

export type HeroId = 'hero-1' | 'hero-2';

/** What the player chose to look at. Camera coordinates are never stored. */
export type View = 'focus' | 'overview';

export interface Walk {
  /** Layout entry this hero reserves; null once cancelled, or while stepping aside for somebody. */
  targetId: string | null;
  /**
   * Cells still to reach, in order. The first is next to the hero's cell. The last is where they will
   * stand, and is theirs from the moment they set out. Empty only for somebody who stands and waits:
   * for a cell, with `since`, or at the till for a payer.
   */
  path: Cell[];
  /** Ticks already spent on the step to the first of them. */
  stepTicks: number;
  /** On the way to the shelf, Lev's pan to take once his load is there (rule 6); any other order replaces the walk. */
  back?: StoveSlot;
  /** On the way to the bin beside the shelf: Lev's load is thrown away when he gets there (rule 7). */
  bin?: true;
  /** Tick since which they wait for a free cell at the target; the path then only leads to where they wait. */
  since?: number;
}


export type TaskStage = 'walking' | 'working';
export type TaskMode = 'manual' | 'passive';

export interface TaskState {
  /** Operation in the content; it names the station this hero holds. */
  operationId: string;
  /** Layout entry this hero holds for it; one operation can have several stations. */
  targetId: string;
  stage: TaskStage;
  /** Manual only while this hero works in front of the player. */
  mode: TaskMode;
  /** Work units done. A finished task is removed, so this stays below the operation's work. */
  progress: number;
  /** Ticks left of the last good stroke. */
  boostTicks: number;
  /** How much of the progress was done under a boost. */
  boosted: number;
  /** The dish being assembled or plated; null for work that makes no food. */
  dishId: string | null;
  /** The guest being warned, or whose order Lev is walking to collect before first touch. */
  guestId?: string;
  /** How many portions of the dish are cut ahead, with or without an order; only a prep has it. */
  portions?: number;
}

/** The hall work lined up behind the current task (D11). It reserves nothing until it starts. */
export interface QueuedTask {
  operationId: string;
  targetId: string;
}

export interface CharacterState {
  id: HeroId;
  /** The last cell reached. */
  cell: Cell;
  walk: Walk | null;
  task: TaskState | null;
  /** Only with a task, and absent when nothing is lined up. */
  queued?: QueuedTask;
  /** The one food in this hero's hands (TR §3.3 «T13 orders»). */
  carrying: Food | null;
  /** Up to `HANDS_LOAD` dirty pieces in their hands, never together with food; absent when there are none. */
  load?: WareKind[];
  /** Mira's dirty tables still to clear on this round, in the order tapped; only beside a `clear` task (TR §3.3 «T55 ware»). */
  stops?: string[];
}

/** What a hired worker is doing: always passive, and nothing by hand (TR §3.3 «T23 helper»). */
export interface WorkerTask {
  operationId: WorkerOperation;
  /** The station he holds. */
  targetId: string;
  stage: TaskStage;
  /** Work units done. A finished task is removed. */
  progress: number;
  /** The dish a worker is on the way to collect, until first touch. */
  dishId?: string;
}

export interface WorkerState {
  /** Worker in the content. */
  id: string;
  /** Whether he is on the next shift, and so is paid for it. */
  works: boolean;
  xp: number;
  level: number;
  jobs: WorkerJob[];
  cell: Cell;
  /** On the way to his task, or stepping aside without one. */
  walk: Walk | null;
  task: WorkerTask | null;
  /** The food in a cook's hands (TR §3.3 «T26 staff»). */
  carrying: Food | null;
  /** The dirty pieces in the helper's hands, like a hero's; absent when there are none (TR §3.3 «T55 ware»). */
  load?: WareKind[];
}

/** A dish somewhere along its recipe. It belongs to no order (TR §3.3 «T14 recipes»). */
export interface Food {
  /** Dish in the content. */
  dishId: string;
  /** Steps of the recipe already done. */
  stepsDone: number;
  /** Work units of finished hand steps, and how many were boosted. */
  boosted: number;
  worked: number;
  /** As it was when taken off the stove; null before that. */
  doneness: number | null;
  /** Tick at which the last step finished; null until then. */
  platedTick: number | null;
  /** What its ingredients cost when they left the stock. */
  costMinor: number;
  /** The ingredients a substitute stood in for (F06); each costs quality. Absent when none did. */
  swapped?: IngredientId[];
  /** Made by a hired cook, so it adds nothing to Lev's mastery. Absent on a hero's. */
  byStaff?: true;
  /** This portion came out of the containers, even if its original guest left. */
  fromPrep?: true;
  /** Paid portions on one tray, until cut into the containers. */
  prep?: import('./recipes.ts').CutPortions;
}

/** What is cooking. Its stage is derived from ticks and never stored. */
export interface Pan {
  food: Food;
  /** Tick at which it went on. */
  startTick: number;
}

export interface Stations {
  stove: Pan | null;
  /** Always null without the second burner. */
  stove2: Pan | null;
}

/** The clean stacks, and the dirty pieces at the sink. `wareCount` in wares.ts names every other place. */
export type Wares = Record<WareKind, { clean: number; dirty: number }>;

export interface GameState {
  /** Seed the run started from. */
  seed: number;
  /** Current unsigned 32-bit PRNG state, persisted with the game. */
  rngState: number;
  /** Logical ticks of active time since the run started. */
  tick: number;
  day: number;
  phase: Phase;
  phaseStartTick: number;
  activeCharacterId: HeroId;
  view: View;
  characters: CharacterState[];
  /** Who is hired. */
  staff: WorkerState[];
  /** What a cook has been taught beyond what he knew, and the dish he is learning now. */
  training: { taught: string[]; learning: string | null };
  assistantPrep: { dishId: string; count: number } | null;
  /** J02: the dish the cook and the waiter take first; null when none is chosen. */
  familyDish: string | null;
  stations: Stations;
  wares: Wares;
  /** The dirty pieces on the rack between the kitchen and the hall. It has a slot for each, so it is never full. */
  rack: Record<WareKind, number>;
  /** Washed pieces on the drainer, which cannot be used until they are stacked. */
  drainer: Record<WareKind, number>;
  /** Wares in the dishwasher and ticks remaining (zero when clean); null when empty. */
  dishwasher: { plate: number; cup: number; remaining: number } | null;
  fitted: import('./modifications.ts').Fitted;
  batches: Batch[];
  /** Orders paid for that arrive after the next morning, the oldest first. */
  deliveries: Delivery[];
  /** What the containers hold, the oldest first. */
  preps: Prep[];
  /** Whether anything bought was ever written off, which opens F07 for good. */
  wroteOff: boolean;
  /** The building project that is bought and not open yet (T27). */
  works: Works | null;
  /** The projects whose rooms are open, which `roomOf` adds to the layout. */
  built: string[];
  /** The dirty dish left on each table, or null for a clean table. */
  tableWares: Record<string, WareKind | null>;
  arrivals: Arrival[];
  /** «Повна посадка» (D05): new guests are turned away. Only in service. */
  seatingStopped: boolean;
  /** Ticks of service played when today was closed early (D05); null when it was not. */
  earlyCloseTicks: number | null;
  /** The length of the days after the first, as chosen at night (T26). */
  shiftHours: ShiftHours;
  /** The developer's length of today, set when the day begins; null in a normal day. */
  devShift: DevShift | null;
  /** Tick at which Lev began today's break (F11); null when he has had none. */
  breakTick: number | null;
  /** Tick at which today's breakdown was repaired (T36); null while it has not been. */
  repairTick: number | null;
  /** Starts of today’s paid two-hour patches. */
  patchTicks: number[];
  /** Shifts in which he had a break, which F12 waits for. */
  breaks: number;
  guests: Guest[];
  orders: Order[];
  /** Food on the pass, oldest first. */
  pass: Food[];
  /** The one load that is not plated on the shelf (Playtest2 §3 rule 6). */
  aside: Food | null;
  /** Running cash, reconciled against the current day ledger. */
  cashMinor: number;
  /** Whether the till ever held the price of the cheapest building project; it stays true. */
  reachedBuildMoney: boolean;
  ledger: Ledger;
  /** The night loan, paid off or not; null before the first one. */
  loan: Loan | null;
  /** What happened today, for the report. */
  tally: Tally;
  /** Finished days, oldest first; the last 30. */
  history: DayRecord[];
  items: string[];
  /** The name and colours the player gave the place. */
  bistro: Bistro;
  /** Equipment ever sold back, so that what it taught is not rewarded again. */
  soldItems: string[];
  menu: string[];
  prices: Record<string, number>;
  stopList: string[];
  /** Hundredths of the GDD §7 rating, 0..10000. It moves once, on entering the evening. */
  reputation: number;
  /** Today's reviews, in the order the guests left. */
  reviews: Review[];
  /** Level, XP and SP of each hero. */
  growth: Growth;
  /** Which lessons are learned, and whether hints are shown. */
  story: Story;
  /** Which new recipes were announced, seen and accepted. */
  newRecipes: NewRecipes;
  skills: string[];
  lab: import('./lab.ts').LabState;
  book: Book;
  regular: Regular;
  /** The last day the critic's column praised the house; null before the first. */
  criticPraiseDay: number | null;
  /** Servings of each dish so far; a dish never served is absent (TR §3.3 «T25 mastery»). */
  mastery: Record<string, number>;
}

/** The dishes Lev cooks from the first day, which need no announcing. */
const startRecipes = () => dishes.filter(dish => dish.fromDay === 1 && !dish.book).map(dish => dish.id);

export const PASS_PLACES = 3;
/** How many of each ware the restaurant owns, wherever they are. */
export const WARE_SUPPLY: Readonly<Record<WareKind, number>> = { plate: 6, cup: 2 };
/** How many pieces two hands carry at once. */
export const HANDS_LOAD = 3;
export const START_CASH_MINOR = 90_000;

export const heroStartCells: Readonly<Record<HeroId, Readonly<Cell>>> = {
  'hero-1': { x: 2, y: 3 },
  // Between the tables, where Mira covers no place setting.
  'hero-2': { x: 7, y: 4 },
};

export function createGameState(seed: number, devShift: DevShift | null = null): GameState {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('Seed must be an unsigned 32-bit integer');
  }
  return {
    seed,
    rngState: seed,
    tick: 0,
    day: 1,
    phase: 'morning',
    phaseStartTick: 0,
    activeCharacterId: 'hero-1',
    view: 'focus',
    characters: (['hero-1', 'hero-2'] as const).map((id) => ({ id, cell: { ...heroStartCells[id] }, walk: null, task: null, carrying: null })),
    staff: [],
    training: { taught: [], learning: null },
    assistantPrep: null,
    familyDish: null,
    stations: { stove: null, stove2: null },
    batches: startingBatches(),
    deliveries: [],
    preps: [],
    wroteOff: false,
    dishwasher: null,
    fitted: {},
    works: null,
    built: [],
    wares: { plate: { clean: WARE_SUPPLY.plate, dirty: 0 }, cup: { clean: WARE_SUPPLY.cup, dirty: 0 } },
    rack: { plate: 0, cup: 0 },
    drainer: { plate: 0, cup: 0 },
    tableWares: Object.fromEntries(Object.keys(startLayout.guestCells.seats).map((tableId) => [tableId, null])),
    arrivals: [],
    seatingStopped: false,
    earlyCloseTicks: null,
    shiftHours: 6,
    devShift,
    breakTick: null,
    repairTick: null,
    patchTicks: [],
    breaks: 0,
    guests: [],
    orders: [],
    pass: [],
    aside: null,
    cashMinor: START_CASH_MINOR,
    reachedBuildMoney: false,
    ledger: { openingMinor: START_CASH_MINOR, entries: [] },
    loan: null,
    tally: emptyTally(),
    history: [],
    items: [],
    bistro: startBistro(),
    soldItems: [],
    menu: startRecipes(),
    prices: Object.fromEntries(allDishes.map(dish => [dish.id, dish.priceMinor])),
    stopList: [],
    reputation: START_REPUTATION,
    reviews: [],
    growth: startGrowth(),
    story: startStory(),
    newRecipes: { announced: startRecipes(), seen: startRecipes(), accepted: [], unbought: false },
    skills: [],
    lab: { sequence: 0, latest: null, book: [] },
    book: startBook(),
    regular: startRegular(),
    criticPraiseDay: null,
    mastery: {},
  };
}

const within = (cell: Cell, zone: ZoneId) => inArea(wholeRoom, zone, cell);

export const inZone = (zone: ZoneId, cell: Cell) => within(cell, zone);

export function inHomeZone(heroId: HeroId, cell: Cell): boolean {
  return within(cell, heroRoles[heroId].zone);
}

/** Whether this layout entry is in the room: some are only there once their equipment is bought. */
export function isInstalled(state: Pick<GameState, 'items' | 'built'>, targetId: string): boolean {
  const entry = roomOf(state).layout.entries.find(({ id }) => id === targetId);
  return !!entry && (!entry.item || state.items.includes(entry.item));
}

/** The stoves in the room. */
export function stoveSlots(items: readonly string[]): StoveSlot[] {
  // The burners are in the start room; no project adds one.
  return STOVE_SLOTS.filter(slot => isInstalled({ items: [...items], built: [] }, slot));
}

/** Whether work at this layout entry is this hero's (TR §3.3 «T19 roles»). An unknown target is nobody's to refuse. */
export function worksAt(heroId: HeroId, targetId: string): boolean {
  const entry = findEntry(targetId);
  return !entry || isShared(targetId) || entry.zone === heroRoles[heroId].zone;
}

/** Where a hero last arrived, not where it is heading. */
export function heroZone({ cell }: CharacterState): ZoneId {
  return within(cell, 'kitchen') ? 'kitchen' : 'dining';
}

/** The zone a focused view frames: the active hero's. */
export function focusedZone(state: GameState): ZoneId {
  return heroZone(state.characters.find(({ id }) => id === state.activeCharacterId)!);
}
