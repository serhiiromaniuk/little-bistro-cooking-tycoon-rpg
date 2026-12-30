import { findEntry, roomOf } from '../core/room';
import { AUTO_STOP_LIST, hasBoard, stopListOf } from '../core/board';
import { clockMinutes } from '../core/clock';
import { weatherOf } from '../core/district';
import { eveningReport, loanOffered, menuPortions, spendingReport, suppliesOffered, weekReport } from '../core/day';
import { keptDays } from '../core/history';
import { daySums } from '../core/ledger';
import { agree, dishPhrase, findDish } from '../content/dishes';
import { findOperation, operations } from '../content/operations';
import { findWorker } from '../content/staff';
import { assistantWaits, cookWaits, waiterWaits } from '../core/staff';
import { heroRoles, isShared } from '../content/heroes';
import { isTimedPhase, ticksToActiveMs, ticksToGameMinutes, TICKS_PER_GAME_MINUTE, type StepEvent } from '../core/clock';
import { fullPatience, mealTicks, type LeaveReason } from '../core/guests';
import { starsText } from '../content/reviews';
import { burnerOf, heatingLeftTicks, stoveSign, type StoveSign } from '../core/heat';
import { stationChange, workTicks } from '../core/modifications';
import type { ModStation } from '../content/modifications';
import { BREAK_ID, breakLeftTicks, budgetLeftTicks, cookLimitTicks, isSpent, serviceTicks, type DevShift } from '../core/shift';
import { swipePx } from '../content/skills';
import { cookVerb, kitchenMove, levCall, miraCall, NO_WARE_WORDS, offersShelf, openOrders, orderTickets, passPreview, tablesFor, ticketFor, waitingLine, ASIDE_ID, PASS_ID, RACK_ID, type KitchenMove } from '../core/orders';
import { findExplanation } from '../content/story';
import { IDLE_CUES, WALK_CUES } from '../content/cues';
import { adviceOf, comicOf, explanationOf, hintOf, sceneOf, wareHint, type NightTab } from '../core/story';
import { findStrip, type Strip } from '../content/comics';
import { temporaryFixOf } from '../core/modifications';
import { activeBreakdown, patchActive, isOut, isSlow, keptLoad, SLOW_PERCENT, stationOf } from '../core/breakdowns';
import type { SceneId } from '../content/story';
import { isAwaiting, spotOf, TICKS_PER_CELL } from '../core/movement';
import { cellKey } from '../core/paths';
import type { SupplierId } from '../content/suppliers';
import { CONTAINERS_ID, MAX_LINE_COUNT, PREP_PLACES, type BasketLine } from '../core/stock';
import { nextStep, prepDishes, prepQuote, prepRoom, CHOP_ID, TAKE_ID } from '../core/recipes';
import { dishOf, familyBookText } from '../core/lab';
import { followUps, WARN_ID, workOf } from '../core/tasks';
import { recipeNeeds } from '../core/newRecipes';
import { ingredients, type IngredientId } from '../content/ingredients';
import { dispatch, type Command, type CommandResult, type DomainEvent } from '../core/commands';
import { placeRows, type Tap } from './places';
import { addPauseReason, clearPauseReason, createPauseController, isPaused, resume, type PauseReason } from '../core/pause';
import { dirtyWareCount, takesFromRack } from '../core/wares';
import { kettlesAtHome } from '../core/kettle';
import { createGameState, focusedZone, worksAt } from '../core/state';
import { createFrameDriver } from '../platform/driver';
import { createSnapshot } from '../platform/snapshot';
import type { SaveWriter } from '../platform/writer';
import type { GameState, HeroId, QueuedTask } from '../core/state';
import { STOVE_SLOTS, type Cell, type StoveSlot } from '../content/layout';
import { closedTables } from '../core/works';
import { createCheckpoints } from './checkpoints';
import { createArrivals } from './arrivals';
import { createCues } from './cues';
import { shownWares } from './shownWares';
import { guestNotices } from '../ui/notices';
import type { BistroData, NightData } from '../ui/NightScreen';

export type LifecycleReason = 'hidden' | 'blur' | 'portrait' | 'display-change';

/** The board offers prep when Lev has empty hands and no order needs collecting. */
const BOARD_ID = 'cutting-board';
/** How long a greeted guest is seen smiling. */
export const SMILE_TICKS = 20;
/** How long the notice about the other hero's work offers the switch. */
export const SWITCH_PROMPT_TICKS = 80;
/** How long a scene of the story stays on the screen of a running day. */
export const SCENE_TICKS = 120;
/** How long at least it is said why a guest went: a way out of the line is over in a moment. */
export const DEPARTURE_TICKS = 30;

/** Why a guest went without paying, in the few words a sign has room for. */
const lossSigns: Record<Exclude<LeaveReason, 'paid'>, string> = {
  full: 'Черга повна', queue: 'Довга черга', service: 'Ніхто не підійшов', food: 'Страва запізнилась', refused: 'Відмова',
  stockout: 'Немає продуктів', 'priced-out': 'Задорого', informed: 'Прочитано дошку', closed: 'Зачинено',
};
/** A sign of a guest going: stars of a paid visit, or the reason of a lost one. */
export interface DepartureSign { paid: boolean; text: string }
/** Who is going over their own head, and at the entrance those with no figure to hang it on. */
export interface Departures { over: (DepartureSign & { guestId: string })[]; door: (DepartureSign & { count: number })[] }

/** A pan on a stove, as the player is shown it. */
export interface Stove { slot: StoveSlot; stage: StoveSign; dishId: string }

export interface Queue { queued: QueuedTask | null; options: QueuedTask[] }
/** The board's chooser while it is open (TR §3.3 «T25 prep»): what is picked and what it takes. */
export interface PrepOffer {
  dishes: string[];
  dishId: string;
  portions: number;
  /** Free places in the containers; null without them, when it is one portion into his hands. */
  freePlaces: number | null;
  /** Whether one portion more can be cut. */
  more: boolean;
  /** What the ingredients cost; null when the stock lacks them. */
  costMinor: number | null;
  /** Seconds of cutting left alone, and with good strokes. */
  seconds: number;
  handSeconds: number;
  lastDay: number | null;
  /** By portion, what a substitute would stand in for (F06). */
  swapped: IngredientId[][];
  /** Why it cannot be cut now, or null. */
  refusal: string | null;
}
/** What D05 offers while guests can still come in, and whom each choice touches now. */
export interface ShiftOffer {
  /** Whether «Повна посадка» hangs on the door. */
  stopped: boolean;
  /** Guests who have not ordered and would go home. */
  leaving: number;
  /** Accepted orders still to be served. */
  orders: number;
}
/** Lev's budget on his portrait and his break (F11); null while neither has anything to say. */
export interface CookState {
  /** Game minutes of work left to him; null when the day cannot use them up. */
  left: number | null;
  /** Game minutes of the break still to go, 0 when he is at work. */
  resting: number;
  /** Whether today's break is still to be had. */
  offer: boolean;
  /** At something, so he cannot sit down yet. */
  busy: boolean;
}
/** Today's breakdown while it can be repaired. */
export interface RepairOffer { headline: string; stillWorks: string; kept?: string; costMinor: number; affordable: boolean; patch?: { costMinor: number; affordable: boolean; left: number } }
export interface Kitchen {
  tickets: ReturnType<typeof orderTickets>;
  /** The dish in each hero's hands, hero 1 first. */
  hands: (string | null)[];
  /** Whether each hero carries dirty ware, including while walking or working. */
  wareHands?: boolean[];
  /** The trip from stock must finish, and a trip to the bin is already underway. */
  noDiscard?: HeroId[];
  /** The dishes on the pass, oldest first. */
  pass: string[];
  /** What Lev is doing to which dish, or where he takes it; null when that needs no words. */
  step: string | null;
  /** How Lev's portrait says it, where `callCue` of `step` would not do (content/cues.ts). */
  stepCue?: string;
  /** What Mira has to do with dirty ware left in her hands. */
  miraStep: string | null;
  /** The pan «Відкласти й зняти» is offered for, after a tap on it with full hands. */
  shelve: StoveSlot | null;
  /** The hero whose portrait the hint asks for first. */
  called?: HeroId | null;
  /** Whether the news is only routine while a move hint is due, so the hint takes its line. */
  newsYields?: boolean;
}
/** What the room shows of the order of work. Nothing here is saved, and hints do not hide it. */
export interface RoomMarks {
  /** What Lev would do at each kitchen station. */
  stations: (KitchenMove & { stationId: string })[];
  /** The pans that are on, with the seconds until each is ready. */
  pans: { slot: StoveSlot; dishId: string; stepsDone: number; number: number | null; seconds: number; tick: number }[];
  /** What Mira would take next from the pass; null while her hands are full. */
  pass: ReturnType<typeof passPreview>;
  /** The tables that suit the dish in Mira's hands. */
  served: { dishId: string; tableIds: string[] } | null;
  /** The load on the shelf, with its ticket. */
  aside: { dishId: string; stepsDone: number; number: number | null } | null;
}

/** The stations of the kitchen that show what Lev would do there. */
const PREVIEWED = ['fridge', 'tea-corner', 'cutting-board', 'counter', ASIDE_ID, ...STOVE_SLOTS];
/** Places nothing is done at yet: a walk there only says what they are for. */
const IDLE_WALKS = [BOARD_ID, 'dry-shelf', 'fridge', 'drainer', 'tea-corner', 'rack'];

/** Ticks between two who set out down the lane: more than a body's length of the way. */
const LANE_GAP = 5;

export function createSession(onMinute: (minutes: number) => void, options: { state?: GameState; seed?: number; devShift?: DevShift | null; writer?: SaveWriter; restored?: boolean } = {}) {
  // The developer's option shapes a new game and every next morning; a loaded day keeps its own.
  const devShift = options.devShift ?? null;
  const state = options.state ? structuredClone(options.state) : createGameState(options.seed ?? 0, devShift);
  const checkpoints = options.writer && createCheckpoints(state, options.writer, () => saveFailed());
  let left = false;
  let leaving: Promise<void> | undefined;
  const pause = createPauseController();
  let viewingBistro = false;
  let viewInterrupted = false;
  // A loaded game waits for the player (TR §4.2). Nothing changed, so this writes no checkpoint.
  if (options.restored) addPauseReason(pause, 'restored');
  // Money is shown only once it is committed (TR §4.2), so this can lag behind the state.
  const moneyOf = ({ cashMinor, ledger, loan, reachedBuildMoney, tally }: GameState) =>
    ({ cashMinor, ledger: structuredClone(ledger), loan: structuredClone(loan), reachedBuildMoney, paid: tally.paid });
  let savedMoney = moneyOf(state);
  let payment: { amount: number; until: number } | null = null;
  let committedState = structuredClone(state);
  let phasePending = false;
  let nightPending = false;
  let clearBasketOnCommit = false;
  /** An accepted recipe fills the basket, but only once its menu is saved. */
  let fillOnCommit = false;
  let basket: BasketLine[] = [];
  const addToBasket = (id: IngredientId, delta: number) => {
    const count = Math.max(0, Math.min(MAX_LINE_COUNT, (basket.find(line => line.ingredientId === id)?.count ?? 0) + delta));
    basket = [...basket.filter(line => line.ingredientId !== id), ...(count ? [{ ingredientId: id, count }] : [])];
  };
  const fillBasket = () => {
    for (const { ingredientId, count } of recipeNeeds(state, basket)) addToBasket(ingredientId, count);
  };
  // The basket is lost with the page, but what was accepted tonight is saved.
  if (state.phase === 'night' && state.newRecipes.unbought) fillBasket();
  /** Whom the basket is ordered from. */
  let supplierId: SupplierId = 'market';
  let priorPhase = state.phase;
  const cues = createCues(state);
  const arrivals = createArrivals(state);
  const driver = createFrameDriver(state, pause, () => isTimedPhase(state.phase) && !phasePending, (events) => {
    checkpoints?.tick();
    cues.note(events);
    arrivals.note();
    const phaseChanged = state.phase !== priorPhase;
    priorPhase = state.phase;
    if (phaseChanged) commitPhase();
    else if (events.some((event) => event.type === 'TASK_ASSIGNED' || event.type === 'TASK_MODE_CHANGED' || event.type === 'TASK_COMPLETED' || event.type === 'WORKER_DONE' || event.type === 'DISHWASHER_STARTED' || savesNow(event))) checkpoints?.save();
    const observation = dishEvents(events);
    if (!phaseChanged) {
      playScene();
      commitMoney(events, observation);
    }
    const stages = stoveStages();
    const cooking = STOVE_SLOTS.flatMap((slot, i) => stages[i] === previousStages[i] || state.stations[slot]?.food.byStaff ? []
      : stages[i] === 'soon' ? [soonText(stoveDish(slot)!)]
      : stages[i] === 'ready' ? [`${readyText(stoveDish(slot)!)} до зняття`] : []);
    if (cooking.length) setMessage(cooking.join(' · '), true);
    const spent = isSpent(state);
    if (spent && !wasSpent) setMessage('Лев відпрацював своє: доготує тільки почате');
    wasSpent = spent;
    const patched = patchActive(state);
    const back = activeBreakdown(state);
    // A new day forgets the patches, so only one that wore off today is told.
    if (wasPatched && !patched && state.patchTicks.length && back) setMessage(`Тимчасовий ремонт більше не тримає: ${back.fault.headline.toLowerCase()}`);
    wasPatched = patched;
    previousStages = stages;
    if (message && state.tick >= messageUntil) message = null;
    if (rejection && state.tick >= rejectionUntil) rejection = null;
    if (foreignHero && (phaseChanged || state.tick >= foreignUntil)) setPrompt(null);
  });
  let minute = ticksToGameMinutes(state.tick);
  const listeners = new Set<() => void>();
  const cameraListeners = new Set<() => void>();
  let announced = isPaused(pause);
  let announcedFailure = false;
  // Whose work the last tap asked the other hero to do; an offer to switch, never saved.
  let foreignHero: HeroId | null = null;
  let foreignUntil = 0;
  // The ready pan Lev's full hands were tapped to, which «Відкласти й зняти» is offered for; never saved.
  let shelving: { slot: StoveSlot; until: number } | null = null;
  let rejection: string | null = null;
  let rejectionUntil = 0;
  let message: string | null = null;
  let messageUntil = 0;
  /** Whether the news only confirms what the room already shows, so a due hint may take its line. */
  let messageRoutine = false;
  /** The scene on screen. The state keeps that it was seen; only its time on screen lives here. */
  let played: { id: SceneId; screen: 'evening' | 'night' | null; until: number } | null = null;
  const screenOf = ({ phase }: GameState) => phase === 'evening' || phase === 'night' ? phase : null;
  /**
   * Puts up the scene whose moment has come. It counts as seen at once, so call this before the
   * commit of what brought it: the same write keeps both.
   */
  const playScene = () => {
    // One talk at a time: the next one waits until this one has gone.
    if (played && played.screen === screenOf(state) && (played.screen || state.tick < played.until)) return;
    const id = sceneOf(state);
    if (!id) return;
    dispatch(state, pause, { type: 'SEE_SCENE', sceneId: id });
    played = { id, screen: screenOf(state), until: state.tick + SCENE_TICKS };
  };
  let comic: Strip['id'] | null = null;
  let replay = false;
  let storyInterrupted = false;
  const playComic = () => {
    if (comic) return;
    const id = comicOf(state);
    if (!id) return;
    comic = id;
    storyInterrupted = isPaused(pause);
    addPauseReason(pause, 'story');
    driver.reset();
  };
  playComic();
  if (!options.state) checkpoints?.save();
  // At the start there is no commit: the next checkpoint writes it, and every way out makes one.
  playScene();
  const stoveStage = (slot: StoveSlot = 'stove') => {
    const pan = state.stations[slot];
    return pan ? stoveSign(pan, state.tick, state.skills, burnerOf(state, slot)) : null;
  };
  const stoveStages = () => STOVE_SLOTS.map(slot => stoveStage(slot));
  let previousStages = stoveStages();
  const stoveDish = (slot: StoveSlot = 'stove') => state.stations[slot]?.food.dishId ?? null;
  /** The pans that are on and that Lev has to see to, as one string that changes with them. */
  const stoveSnapshot = () => JSON.stringify(STOVE_SLOTS.flatMap(slot => {
    // A cook watches his own.
    const stage = state.stations[slot]?.food.byStaff ? null : stoveStage(slot);
    return stage ? [{ slot, stage, dishId: stoveDish(slot)! } satisfies Stove] : [];
  }));
  const dishNamed = (dishId: string) => dishOf(state.lab.book, dishId)!;
  const nameOf = (dishId: string) => dishNamed(dishId).name;
  /** The chooser on screen: what is picked in it, never saved. */
  let prep: { dishId: string; portions: number } | null = null;
  /** Prep is Lev's alone. */
  const cook = () => state.characters.find(({ id }) => id === 'hero-1')!;
  const prepSnapshot = () => {
    if (!prep) return 'null';
    const { dishId, portions } = prep;
    const { rejection: refused, costMinor, lastDay, swapped } = prepQuote(state, cook(), dishId, portions);
    const work = workOf(CHOP_ID, state.items, portions);
    const change = (isSlow(state, 'cutting-board') ? SLOW_PERCENT - 100 : 0) + stationChange(state.skills);
    const { passiveRate, boostRate } = findOperation(CHOP_ID)!;
    const seconds = (rate: number, boosted: boolean) => ticksToActiveMs(workTicks(state.fitted, 'cutting-board', work, rate, boosted, change)) / 1000;
    const freePlaces = state.items.includes(CONTAINERS_ID) ? prepRoom(state) : null;
    return JSON.stringify({
      dishes: prepDishes(state), dishId, portions, freePlaces, costMinor, lastDay, swapped,
      more: !prepQuote(state, cook(), dishId, portions + 1).rejection,
      seconds: seconds(passiveRate, false), handSeconds: seconds(boostRate, true),
      // Products an order waits for are not free, though the shelf is not empty.
      refusal: refused && (refused === 'no-stock' ? 'Не вистачає вільних продуктів' : refusals[refused]!),
    } satisfies PrepOffer);
  };
  let announcedPrep = 'null';
  const readyText = (dishId: string) => `${dishPhrase(dishNamed(dishId))} ${agree(dishNamed(dishId), 'готова', 'готовий')}`;
  const soonText = (dishId: string) => `${dishPhrase(dishNamed(dishId))} ось-ось буде ${agree(dishNamed(dishId), 'готова', 'готовий')}`;
  let announcedMessage: string | null = null;
  let announcedRejection: string | null = null;
  let announcedStoves = stoveSnapshot();
  let announcedCash = savedMoney.cashMinor;
  /** The screen that stands in for the room once the day is over. */
  const strategy = () => screenOf(committedState);
  const worldHeld = () => isPaused(pause) || phasePending || !isTimedPhase(state.phase);
  let announcedStrategy = strategy();
  /** A scene of the day runs out with time; one of the evening stays with its screen. */
  const scene = () => played && played.screen === strategy() && (played.screen || state.tick < played.until) ? played.id : null;
  let announcedScene = scene();
  const clock = () => { const visible = phasePending ? committedState : state; return JSON.stringify({ day: visible.day, phase: visible.phase, minute: clockMinutes(visible) }); };
  let announcedClock = clock();
  const clockListeners = new Set<() => void>();
  const publishClock = () => {
    const next = clock();
    if (next !== announcedClock) { announcedClock = next; for (const listener of clockListeners) listener(); }
  };
  const framing = () => state.view === 'overview' ? 'overview' as const : focusedZone(state);
  let announcedFraming = framing();
  const guestNoticeSnapshot = () => JSON.stringify(guestNotices(state.guests.map(g => ({ id: g.id, phase: g.phase, patience: g.patience / fullPatience(g.type, state.day) })), framing()));
  let announcedGuestNotices = guestNoticeSnapshot();
  /** A dish as the object of a sentence, starting in lower case. */
  const thing = (dishId: string) => {
    const phrase = dishPhrase(dishNamed(dishId), true);
    return phrase.charAt(0).toLowerCase() + phrase.slice(1);
  };
  /** What Lev is doing, in full, and as his portrait says it where that differs from `callCue`. */
  const levStep = (): { words: string; cue?: string } | null => {
    const { walk, task, carrying, load } = cook();
    const target = walk?.targetId;
    const on = (words: string, cue: string) => ({ words, cue });
    // Fetched by the same word as the ticket asks for it.
    if (task?.operationId === TAKE_ID) {
      if (walk && carrying) return on(`несе ${thing(task.dishId!)}`, WALK_CUES.food);
      const words = `${walk ? 'іде по' : 'бере'} ${dishNamed(task.dishId!).take}`;
      return on(words, words);
    }
    if (target) {
      if (target === PASS_ID && carrying) return on(`несе ${thing(carrying.dishId)} на видачу`, WALK_CUES.pass);
      if (target === 'sink') return load ? on('несе посуд до мийки', WALK_CUES.sink) : on('іде мити посуд', WALK_CUES.wash);
      if (target === 'drainer' && task?.operationId === 'stack') return on('іде складати посуд', WALK_CUES.stack);
      if (target === RACK_ID) return takesFromRack(state, cook()) ? on('іде по брудний посуд', WALK_CUES.dirty) : load ? on('несе посуд до стійки', WALK_CUES.rack) : null;
      if (walk.bin && carrying) return on(`несе ${thing(carrying.dishId)} у смітник`, WALK_CUES.bin);
      const move = kitchenMove(state, target);
      if (!move) return null;
      if (target === ASIDE_ID) return move.kind === 'put' ? on(`несе ${thing(move.dishId!)} на полицю`, WALK_CUES.putAside) : on(`іде забрати ${thing(move.dishId!)}`, WALK_CUES.takeAside);
      const stove = (STOVE_SLOTS as readonly string[]).includes(target), board = target === BOARD_ID;
      if (move.kind === 'put') return on(`несе ${thing(move.dishId!)} ${stove ? 'до плити' : board ? 'до дошки' : 'до стільниці'}`, stove ? WALK_CUES.stove : board ? WALK_CUES.board : WALK_CUES.counter);
      return on(`іде знімати ${thing(move.dishId!)}`, WALK_CUES.offStove);
    }
    if (task?.stage !== 'working') {
      const call = levCall(state);
      return call ? { words: call } : load ? on('тримає брудний посуд', IDLE_CUES.ware) : null;
    }
    if (task.operationId === 'wash') return { words: 'миє посуд' };
    if (task.operationId === 'stack') return { words: 'складає посуд' };
    return task.dishId ? on(`${cookVerb(state)} ${thing(task.dishId)}`, cookVerb(state)) : null;
  };
  const marksNow = (): RoomMarks => {
    const mira = state.characters.find(({ id }) => id === 'hero-2')!;
    return {
      stations: PREVIEWED.flatMap(stationId => {
        const move = kitchenMove(state, stationId);
        return move ? [{ stationId, ...move }] : [];
      }),
      pans: STOVE_SLOTS.flatMap(slot => {
        const pan = state.stations[slot];
        return pan ? [{ slot, dishId: pan.food.dishId, stepsDone: pan.food.stepsDone, tick: state.tick, number: ticketFor(state, pan.food), seconds: Math.ceil(ticksToActiveMs(heatingLeftTicks(pan, state.tick, burnerOf(state, slot))) / 1000) }] : [];
      }),
      pass: mira.carrying ? null : passPreview(state),
      served: mira.carrying ? { dishId: mira.carrying.dishId, tableIds: tablesFor(state, mira.carrying.dishId) } : null,
      aside: state.aside && { dishId: state.aside.dishId, stepsDone: state.aside.stepsDone, number: ticketFor(state, state.aside) },
    };
  };
  /** Where the hint points: at the model, or first at the portrait of the hero it asks for. */
  const pointing = (): { hero: HeroId | null; station: string | null } => {
    const move = hintOf(state);
    // «Викинути» stands under no station; a wanted cup or plate is Lev's to fetch.
    const station = move?.characterId && !move.targetId ? null : move?.targetId ?? wareHint(state);
    const hero = move?.characterId ?? (station && !move?.targetId ? 'hero-1' : null);
    return hero && hero !== state.activeCharacterId ? { hero, station: null } : { hero: null, station };
  };
  /** Worked out once for all the frames between two changes. */
  let marks: RoomMarks | null = null;
  /** The tickets, what each hero holds and the food on the pass, as one string that changes with them. */
  const kitchenSnapshot = () => JSON.stringify({
    called: pointing().hero,
    // Why a hired hand waits is routine as well: it stands for as long as they do.
    newsYields: (message === null || messageRoutine) && !!hintOf(state),
    tickets: orderTickets(state),
    hands: state.characters.map(({ carrying }) => carrying?.dishId ?? null),
    wareHands: state.characters.map(({ load }) => !!load?.length),
    noDiscard: state.characters.filter(({ task, walk }) => task?.operationId === TAKE_ID || walk?.bin).map(({ id }) => id),
    pass: state.pass.map(({ dishId }) => dishId),
    ...((lev) => ({ step: lev?.words ?? null, ...(lev?.cue && { stepCue: lev.cue }) }))(levStep()),
    miraStep: miraCall(state),
    shelve: shelving && state.tick < shelving.until && isTimedPhase(state.phase) && !breakLeftTicks(state) && offersShelf(state, cook(), shelving.slot) ? shelving.slot : null,
  } satisfies Kitchen);
  let announcedKitchen = kitchenSnapshot();
  const shiftSnapshot = () => JSON.stringify(state.phase === 'service' && state.skills.includes('D05') ? {
    stopped: state.seatingStopped,
    leaving: state.guests.filter(({ phase }) => phase === 'queue' || phase === 'to-table' || phase === 'ordering').length,
    orders: state.guests.filter(({ phase }) => phase === 'waiting-food').length,
  } satisfies ShiftOffer : null);
  let announcedShift = shiftSnapshot();
  const cookSnapshot = () => {
    if (state.phase !== 'service' && state.phase !== 'closing') return 'null';
    const service = state.phase === 'service';
    const resting = Math.ceil(breakLeftTicks(state) / TICKS_PER_GAME_MINUTE);
    const counted = service && (cookLimitTicks(state) < serviceTicks(state) || state.skills.includes(BREAK_ID));
    if (!counted && !resting) return 'null';
    const { task, walk } = cook();
    return JSON.stringify({
      left: counted ? Math.ceil(budgetLeftTicks(state) / TICKS_PER_GAME_MINUTE) : null, resting,
      offer: service && state.skills.includes(BREAK_ID) && state.breakTick === null, busy: !!(task || walk?.targetId),
    } satisfies CookState);
  };
  let announcedCook = cookSnapshot();
  const repairSnapshot = () => {
    const broken = isTimedPhase(state.phase) ? activeBreakdown(state) : null;
    const fix = broken && state.skills.includes('D10') ? temporaryFixOf(broken) : null;
    const left = fix ? Math.max(0, Math.ceil(((state.patchTicks.at(-1) ?? -fix.holdTicks) + fix.holdTicks - state.tick) / TICKS_PER_GAME_MINUTE)) : 0;
    const kept = broken && keptLoad(state);
    return JSON.stringify(broken ? { headline: broken.fault.headline, stillWorks: broken.stillWorks, ...(kept ? { kept } : {}), costMinor: broken.repairMinor, affordable: state.cashMinor >= broken.repairMinor, ...(fix ? { patch: { costMinor: fix.costMinor, affordable: state.phase !== 'morning' && state.cashMinor >= fix.costMinor, left } } : {}) } satisfies RepairOffer : null);
  };
  let announcedRepair = repairSnapshot();
  const staffWaiting = (id: string) => {
    const { jobs } = findWorker(id)!;
    const waits = jobs.includes('cook') ? cookWaits(state) : jobs.includes('deliver') ? waiterWaits(state) : jobs.includes('chop') ? assistantWaits(state) : null;
    return waits ? { waits: waits.words } : {};
  };
  /** The news on screen. While there is none, why a hired hand stands with food, for as long as they do. */
  const shownMessage = (): string | null => message ?? waitingLine(state);
  /** Whether Lev had already run out, so that it is said once. */
  let wasSpent = isSpent(state);
  let wasPatched = patchActive(state);
  /** The hint to show and whether hints are on, as one string that changes with them. */
  const hint = () => JSON.stringify(hintOf(state) ?? (explanationOf(state) ? { lessonId: explanationOf(state), characterId: null, targetId: null, operationId: null } : null));
  const hintsOn = () => state.story.hints;
  let announcedHint = hint();
  let announcedHintsOn = hintsOn();
  // News replaces an old refusal: «ще готується» must not hide that the eggs are ready.
  const setMessage = (text: string, routine = false) => { message = text; messageRoutine = routine; messageUntil = state.tick + 40; rejection = null; };
  const refusals: Record<string, string> = {
    'other-hero': 'Це чужа робота', 'no-board': 'Немає дошки меню',
    'nothing-to-warn': 'Попереджати вже нема кого', 'nothing-to-wash': 'Візьми посуд зі стійки', 'nothing-to-clear': 'Стіл уже чистий', ...NO_WARE_WORDS,
    'kettle-busy': 'Чайник зайнятий', 'no-stock': 'Немає продуктів', 'nothing-to-serve': 'Немає замовлення для подачі', 'wrong-dish': 'Це не та страва', 'nothing-to-cook': 'Немає що готувати',
    'hands-full': 'Руки зайняті', 'pass-full': 'Видача заповнена', 'empty-hands': 'У руках нічого немає',
    'take-first': 'Спершу візьми продукти', 'not-plated': 'Спершу виклади страву на стільниці', 'needs-heat': 'Спершу приготуй на плиті',
    'nothing-to-set-aside': 'Це не відкласти', 'aside-taken': 'Полиця зайнята',
    'spent': 'Лев відпрацював своє', 'on-break': 'У Лева перерва', 'hero-busy': 'Спершу хай дороблять почате',
    'duplicate-task': 'Це вже робиться', 'queue-full': 'Черга справ повна',
    'containers-full': 'Контейнери повні', 'no-containers': 'Немає контейнерів', 'unknown-dish': 'Цієї страви не заготувати', 'bad-count': 'Стільки порцій не нарізати',
  };
  /** Why nothing can be done, or undefined for a reason that has no words of its own. */
  const refusal = (reason: string, targetId?: string): string | undefined =>
    reason === 'not-ready' ? `${nameOf(stoveDish(targetId as StoveSlot)!)} ще готується · ще ${Math.ceil(ticksToActiveMs(heatingLeftTicks(state.stations[targetId as StoveSlot]!, state.tick, burnerOf(state, targetId as StoveSlot))) / 1000)} с${isOut(state, targetId as StoveSlot) || isSlow(state, targetId as StoveSlot) ? ' · через поломку довше' : ''}`
      // What still works is in the repair panel; a tap gets the reason alone.
      : reason === 'broken' ? activeBreakdown(state)!.fault.headline
      : (reason === 'wrong-dish' || reason === 'nothing-to-serve') && unwanted() ? 'Цю страву вже ніхто не чекає' : refusals[reason];
  /** Mira carries a dish whose guest has gone. */
  const unwanted = () => {
    const held = state.characters.find(({ id }) => id === 'hero-2')!.carrying;
    return !!held && !tablesFor(state, held.dishId).length;
  };
  /**
   * What a station is for, said to a tap that finds nothing to do there (Playtest1 (a) 7), or
   * undefined. A walk to one of `IDLE_WALKS` never has anything to do.
   */
  const idleWords = (command: Command, refused: string | null, emptyPass: boolean): string | undefined => {
    if (command.type !== 'WALK' && command.type !== 'ASSIGN_TASK') return undefined;
    const { targetId } = command;
    // The sink with nothing on it says where the washing begins.
    if (refused === 'nothing-to-wash') return refusals[refused];
    const nothing = refused ? refused === 'nothing-to-cook'
      : command.type === 'WALK' && (IDLE_WALKS.includes(targetId!) || emptyPass);
    return nothing && targetId ? findEntry(targetId)?.idle : undefined;
  };
  /** Says who of the staff is at the station a hero was refused, or undefined when it is nobody of theirs. */
  const heldByStaff = (command: Extract<Command, { type: 'WALK' | 'PICKUP' | 'ASSIGN_TASK' | 'QUEUE_TASK' }>): string | undefined => {
    const tapped = command.targetId ?? (command.type === 'ASSIGN_TASK' ? findOperation(command.operationId)?.stationIds[0] : undefined);
    // The rack is refused only for the sink its pieces would go to.
    const targetId = tapped === RACK_ID ? 'sink' : tapped;
    const worker = state.staff.find(({ walk, task }) => walk?.targetId === targetId || task?.targetId === targetId);
    return worker && `Тут уже працює ${findWorker(worker.id)!.name}`;
  };
  /** What a tap says beside moving anybody, judged before and after its command: what an idle place is for, or why not. */
  const wordsOf = (command: Command) => {
    // Judged before the tap: a hero already at the pass takes from it at once.
    const emptyPass = command.type === 'WALK' && command.targetId === PASS_ID && !state.characters.find(({ id }) => id === command.characterId)?.carrying
      && (heroRoles[command.characterId as HeroId]?.zone !== 'dining' || !state.pass.length);
    const emptyShelf = command.type === 'WALK' && command.targetId === ASIDE_ID && !cook().carrying && !state.aside;
    // Somebody with ware to take or to put down has something to do at the rack.
    const mover = command.type === 'WALK' && command.targetId === RACK_ID && state.characters.find(({ id }) => id === command.characterId);
    const usesRack = !!mover && (!!mover.load || takesFromRack(state, mover));
    return (result: CommandResult) => {
      const order = command.type === 'WALK' || command.type === 'PICKUP' || command.type === 'ASSIGN_TASK' || command.type === 'QUEUE_TASK';
      const refused = result.accepted ? null : (result.reason === 'target-reserved' && order ? heldByStaff(command) : undefined)
        ?? refusal(result.reason, command.type === 'WALK' ? command.targetId : undefined)
        ?? ({ 'target-reserved': 'Станція зайнята', 'already-walking': `${heroRoles[(command as { characterId: HeroId }).characterId]?.name} уже в дорозі`, 'unreachable': 'Немає шляху', 'wrong-phase': 'Зараз замовлення недоступні' } as Record<string, string>)[result.reason]
        ?? 'Не вдалося виконати замовлення';
      return { refused, idle: usesRack ? undefined : idleWords(command, result.accepted ? null : result.reason, emptyPass || emptyShelf) };
    };
  };
  /** What a tap on this place sends for the hero in front. */
  const tapOf = (targetId: string): Tap => {
    const characterId = state.activeCharacterId;
    // Offer prep when no order is waiting for pickup.
    const nothingToCut = targetId === BOARD_ID && !cook().carrying
      && state.characters.find(({ id }) => id === characterId)!.task?.targetId !== BOARD_ID;
    if (nothingToCut && !openOrders(state).length && worksAt(characterId, BOARD_ID) && isTimedPhase(state.phase) && !phasePending) {
      const offered = prepDishes(state);
      const first = offered.find(dishId => !prepQuote(state, cook(), dishId, 1).rejection) ?? offered[0];
      if (first) return { type: 'PREP_CHOOSER', dishId: first };
    }
    const operation = (targetId === 'entrance' && (!state.items.includes('chalkboard') || state.items.includes(AUTO_STOP_LIST))) ? undefined : operations.find(({ stationIds }) => stationIds.includes(targetId));
    // A tap on a table clears it only when a dish was left there.
    if (operation?.id === TAKE_ID && (state.phase !== 'morning' || state.orders.length)) return { type: 'PICKUP', characterId, targetId };
    if (operation && operation.id !== TAKE_ID && (operation.id !== 'clear' || state.tableWares[targetId])) return { type: 'ASSIGN_TASK', characterId, operationId: operation.id, targetId };
    return { type: 'WALK', characterId, targetId };
  };
  /** The list «Місця й дії», worked out only while somebody looks at it, once between two changes. */
  const placeListeners = new Set<() => void>();
  let places: string | null = null;
  const placesChanged = () => {
    places = null;
    for (const listener of placeListeners) listener();
  };
  const news: Record<string, string> = {
    BREAK_STARTED: 'Лев п’є чай: плита гріє далі', PATCHED: 'Тимчасово полагоджено', REPAIRED: 'Полагоджено', ORDER_TAKEN: 'Замовлення прийнято', ORDER_DROPPED: 'Замовлення скасовано', FOOD_SERVED: 'Страву подано', CLOSING_STARTED: 'Зачиняємось: доготуйте замовлене', GUEST_WARNED: 'Гостя попереджено про затримку',
  };
  const dishNews: Record<string, (dishId: string) => string> = {
    FOOD_PASSED: (id) => `${nameOf(id)} на видачі`,
    FOOD_PICKED: (id) => `${nameOf(id)} в руках`,
    FOOD_SET_ASIDE: (id) => `${nameOf(id)}: на полиці`,
    FOOD_TAKEN_BACK: (id) => `${nameOf(id)} знову в руках`,
    DISH_LOADED: (id) => `${nameOf(id)} на плиті`,
    DISH_MIXED: (id) => `${nameOf(id)}: перемішано`,
    DISH_CHOPPED: (id) => `${nameOf(id)}: нарізано`,
    DISH_ASSEMBLED: (id) => `${nameOf(id)}: зібрано`,
    DISH_PLATED: (id) => `${nameOf(id)}: викладено`,
  };
  /** What is said of work lost half done, by operation. */
  const dropped: Record<string, string> = {
    chop: 'Нарізання кинуто', assemble: 'Збирання кинуто', mix: 'Перемішування кинуто', wash: 'Миття посуду кинуто', stack: 'Складання посуду кинуто', clear: 'Прибирання столу кинуто', board: 'Запис на дошці кинуто',
  };
  /** The tick each fresh smile ends at. Only for show, never saved. */
  const smiles = new Map<string, number>();
  // Lane journeys are ephemeral: a restored game shows only those still on their way to the door.
  let knownPeople = new Map([...state.guests, ...state.arrivals].map(({ id, type }) => [id, type]));
  const toDoor = new Set(state.guests.filter(({ phase }) => phase === 'leaving').map(({ id }) => id));
  let outgoing: { id: string; type: (typeof state.guests)[number]['type']; start: number }[] = [];
  /** The way round the terrace is half as long again, so it gets the most a guest may spend on the lane (Playtest2 §5). */
  const laneTicks = () => roomOf(state).layout.terrace ? 30 : 25;
  /** Those who leave together set out one behind another, or they would walk as one figure. */
  const goDown = (id: string) => {
    const type = knownPeople.get(id);
    if (type) outgoing.push({ id, type, start: Math.max(state.tick, (outgoing.at(-1)?.start ?? -LANE_GAP) + LANE_GAP) });
  };
  /** The guests who have just gone. Only for show, never saved. */
  let departed: (DepartureSign & { guestId: string; until: number })[] = [];
  const stillShown = ({ guestId, until }: { guestId: string; until: number }) => state.tick < until || state.guests.some(({ id }) => id === guestId);
  /** Called as the guest leaves, while their review and the sign on the door are still as they were. */
  const depart = (guestId: string, reason: LeaveReason) => {
    const paid = reason === 'paid';
    const review = state.reviews.find(item => item.guestId === guestId);
    // Whoever never came in under «Повна посадка» read that and no board.
    const turnedBack = reason === 'informed' && state.seatingStopped && !state.guests.some(({ id }) => id === guestId);
    const text = paid ? `✓ ${review ? starsText(review.score * 100) : 'Оплачено'}` : `✕ ${turnedBack ? 'Повна посадка' : lossSigns[reason]}`;
    departed = [...departed.filter(stillShown), { guestId, paid, text, until: state.tick + DEPARTURE_TICKS }];
  };
  const departures = (): Departures => {
    const here = new Set(state.guests.map(({ id }) => id));
    const result: Departures = { over: [], door: [] };
    for (const { guestId, paid, text } of departed.filter(stillShown)) {
      if (here.has(guestId)) { result.over.push({ guestId, paid, text }); continue; }
      const same = result.door.find(sign => sign.text === text);
      if (same) same.count += 1;
      else result.door.push({ paid, text, count: 1 });
    }
    return result;
  };
  const isStockout = (event: DomainEvent | StepEvent) => event.type === 'GUEST_LEFT' && event.reason === 'stockout';
  /** The levels reached among these events, or an empty string. */
  const levelNews = (events: readonly { type: string }[]) => (events as readonly DomainEvent[])
    .flatMap(event => event.type === 'LEVEL_UP' ? [`${heroRoles[event.characterId].name}: рівень ${event.level} · +1 очко навичок`] : []).join(' · ');
  let knownFacts = new Set(Object.keys(state.book.facts));
  const dishEvents = (events: readonly (DomainEvent | StepEvent)[]) => {
    const missing = events.find(event => event.type === 'DISH_UNAVAILABLE');
    for (const event of events) if (event.type === 'GUEST_LEFT') {
      // Whoever is refused on arrival was never inside: they turn back on the lane at once.
      if (event.reason !== 'paid' && events.some(e => e.type === 'GUEST_ARRIVED' && e.guestId === event.guestId)) goDown(event.guestId);
      else toDoor.add(event.guestId);
    }
    // Everybody else crosses the room first, happy or not, and goes down the lane from the door.
    for (const id of toDoor) if (!state.guests.some(guest => guest.id === id)) {
      goDown(id);
      toDoor.delete(id);
    }
    outgoing = outgoing.filter(person => state.tick - person.start < laneTicks());
    knownPeople = new Map([...state.guests, ...state.arrivals].map(({ id, type }) => [id, type]));
    for (const event of events) {
      if (event.type === 'GUEST_LEFT') depart(event.guestId, event.reason);
      if (event.type === 'ACTION_SKIPPED' || event.type === 'TASK_QUEUE_SKIPPED') setMessage(refusal(event.reason, event.targetId) ?? 'Наступну роботу вже не виконати');
      // Nothing else on screen tells that the tap was heard.
      else if (event.type === 'STOP_ADDED') setMessage(`Потім стіл ${event.targetId.split('-')[1]}`);
      else if (event.type === 'STEP_DROPPED') { if (dropped[event.operationId]) setMessage(`${dropped[event.operationId]}, почни спочатку`); }
      else if (event.type === 'GUEST_GREETED') smiles.set(event.guestId, state.tick + SMILE_TICKS);
      else if (event.type === 'DISH_UNAVAILABLE') setMessage(`${nameOf(event.dishId)} · немає продуктів`);
      else if (event.type === 'GUEST_LEFT' && event.reason === 'informed') setMessage(state.seatingStopped ? 'Гість побачив «Повна посадка» й пішов' : 'Гість прочитав дошку · доступних страв немає');
      else if (event.type === 'GUEST_LEFT' && event.reason === 'priced-out') setMessage('Гостю не вистачило на страву');
      else if (isStockout(event)) setMessage(missing?.type === 'DISH_UNAVAILABLE' ? `${nameOf(missing.dishId)} · немає продуктів, гість пішов` : 'Немає продуктів · гість пішов');
      else if (event.type === 'DISH_PREPPED') setMessage(`${nameOf(event.dishId)} · у контейнерах +${event.portions}`);
      else if (event.type === 'DISH_TAKEN') setMessage(`${readyText(event.dishId)} · ${event.doneness}`, true);
      else if (event.type === 'FOOD_DISCARDED' || event.type === 'DISH_DISCARDED') {
        const object = dishPhrase(dishNamed(event.dishId), true);
        setMessage(`${object} викинуто · −${String(event.costMinor / 100).replace('.', ',')} ₴`);
      }
      // Yesterday's news is not this morning's.
      else if (event.type === 'DAY_STARTED') { message = null; rejection = null; departed = []; }
      else if (event.type === 'WORKER_DONE') { if (event.dishId) setMessage(`${findWorker(event.workerId)!.name}: ${nameOf(event.dishId)} на видачі`); }
      else if (news[event.type]) setMessage(news[event.type]!, event.type !== 'CLOSING_STARTED' && event.type !== 'ORDER_DROPPED');
      else if (dishNews[event.type] && 'dishId' in event) setMessage(dishNews[event.type]!(event.dishId), true);
    }
    // Said after the loop, so that nothing else of the order speaks over it.
    for (const event of events) {
      if (event.type === 'USUAL_OFFERED') setMessage(`Міра впізнала Марка: «як завжди» · ${nameOf(event.dishId)}`);
      else if (event.type === 'USUAL_MISSING') setMessage(`Марко: «як завжди» (${nameOf(event.dishId)}) не вийде · Міра радить: ${nameOf(event.offeredId)}`);
    }
    // An order can teach a fact and earn a level before ORDER_TAKEN arrives.
    const level = levelNews(events);
    if (level) setMessage(level);
    if (Object.keys(state.book.facts).some(id => !knownFacts.has(id))) {
      knownFacts = new Set(Object.keys(state.book.facts));
      const observation = 'Нове спостереження · дивись у книзі гостей';
      setMessage([message, observation].filter(Boolean).join(' · '));
      return observation;
    }
    return '';
  };
  const phaseChanges = new Set(['CLOSING_STARTED', 'EVENING_STARTED', 'NIGHT_STARTED', 'DAY_STARTED']);
  /** Food, order, phase and hint changes are saved at once. Money has its own critical commit. */
  const savesNow = (event: DomainEvent | StepEvent) => phaseChanges.has(event.type) || event.type.startsWith('DISH_') || event.type.startsWith('FOOD_') || event.type.startsWith('WARE_')
    || event.type === 'HINT_SKIPPED' || event.type === 'HINTS_SET' || event.type === 'SEATING_SET' || event.type === 'BREAK_STARTED'
    || event.type === 'REPAIRED' || event.type === 'PATCHED' || event.type === 'ORDER_TAKEN' || event.type === 'ORDER_DROPPED' || event.type === 'ACTION_SKIPPED' || event.type === 'TASK_QUEUE_SKIPPED' || isStockout(event) || (event.type === 'GUEST_LEFT' && (event.reason === 'informed' || event.reason === 'priced-out'));
  const showMoney = (money: ReturnType<typeof moneyOf>, news = '') => {
    // Only a payment brings money in; what was spent needs no message. A level reached by the same
    // payment is said with it, or this message would hide it.
    if (money.cashMinor > savedMoney.cashMinor) {
      payment = { amount: money.cashMinor - savedMoney.cashMinor, until: state.tick + 50 };
      setMessage([`Оплачено · +${payment.amount / 100} ₴`, news].filter(Boolean).join(' · '), !news);
    }
    savedMoney = money;
  };
  const movesMoney = new Set(['ORDER_PAID', 'STOCK_BOUGHT', 'ITEM_BOUGHT', 'ITEM_SOLD', 'LOAN_TAKEN', 'MENU_SET', 'BOOKS_CLOSED', 'REPAIRED', 'PATCHED']);
  /** A change of the till is a critical commit, and is shown once it has succeeded. */
  const commitMoney = (events: readonly (DomainEvent | StepEvent)[], observation: string) => {
    if (!events.some(({ type }) => movesMoney.has(type))) return;
    const money = moneyOf(state);
    const tips = events.reduce((sum, event) => sum + (event.type === 'ORDER_PAID' ? event.tipMinor ?? 0 : 0), 0);
    const news = [tips ? `Чайові ${tips / 100} ₴` : '', levelNews(events), observation].filter(Boolean).join(' · ');
    if (!checkpoints) { showMoney(money, news); return; }
    void checkpoints.commit().then((committed) => {
      if (!committed || left) return;
      showMoney(money, news);
      publish();
    });
  };
  const revealPhase = () => {
    const resetDriver = phasePending || !isTimedPhase(state.phase);
    committedState = structuredClone(state);
    phasePending = false;
    showMoney(moneyOf(state));
    if (resetDriver) driver.reset();
    publish();
    for (const listener of listeners) listener();
  };
  const commitPhase = () => {
    // Yesterday's talk does not go on into the morning.
    if (state.phase === 'morning') played = null;
    if (!isTimedPhase(state.phase)) prep = null;
    playScene();
    playComic();
    if (!checkpoints) { revealPhase(); return; }
    driver.reset();
    phasePending = true;
    for (const listener of listeners) listener();
    void checkpoints.commit().then(ok => { if (ok && !left) revealPhase(); });
  };
  /** What the night's command did is saved, so it may be shown. */
  const revealNight = () => {
    committedState = structuredClone(state);
    if (clearBasketOnCommit) basket = [];
    if (fillOnCommit) fillBasket();
    clearBasketOnCommit = fillOnCommit = false;
    nightPending = false;
    // No guest pays at night, so money from the shop or a loan is shown without a payment message.
    savedMoney = moneyOf(state);
    for (const listener of listeners) listener();
  };
  /** Tells subscribers if anything they show has changed. */
  const publish = () => { if (takeChanges()) for (const listener of listeners) listener(); publishClock(); };
  const status = () => state.characters.map(({ id, walk, task }) => `${id}:${walk && !isAwaiting(walk) ? walk.since === undefined ? 'walking' : 'waiting' : task?.stage === 'working' ? task.operationId : 'idle'}`).join(',');
  let announcedStatus = status();
  /** The share done of the one task worked by hand, or null: the panel is open exactly while it is a number. */
  const manualProgress = () => {
    const task = state.characters.find(({ task }) => task?.mode === 'manual')?.task;
    return task ? task.progress / workOf(task.operationId, state.items, task.portions) : null;
  };
  let announcedManual = manualProgress();
  /** What is worked by hand, as `operation:dish`, the dish empty for work that makes none. */
  const manualWork = () => {
    const hero = state.characters.find(({ task }) => task?.mode === 'manual');
    if (!hero) return null;
    const { task, carrying } = hero;
    return `${task!.operationId}:${task!.dishId ?? ''}${task!.dishId && carrying && nextStep(carrying) === 'plate' ? ':plate' : ''}`;
  };
  let announcedWork = manualWork();
  /** The foot and the stride use the same fraction, including between ticks. */
  const motionOf = (cell: Cell, path: readonly Cell[], stepTicks: number) => {
    const next = path[0];
    if (!next) return { foot: { ...cell }, step: null };
    const distance = (stepTicks + driver.fraction()) / TICKS_PER_CELL;
    const dx = next.x - cell.x, dy = next.y - cell.y;
    return { foot: { x: cell.x + dx * distance, y: cell.y + dy * distance }, step: { dx, dy, distance } };
  };
  /** What is lined up behind the active hero's task, and what could be (D11). */
  const queueSnapshot = () => {
    const hero = state.characters.find(({ id }) => id === state.activeCharacterId)!;
    return JSON.stringify({ queued: hero.queued ?? null, options: followUps(state, hero) } satisfies Queue);
  };
  let announcedQueue = queueSnapshot();
  const dayTally = () => `${Object.values(state.tally.served).reduce((sum, n) => sum + n, 0)},${Object.values(state.tally.lost).reduce((sum, n) => sum + n, 0)}`;
  let announcedDayTally = dayTally();
  /** Who is on the way; whoever waits at the till has arrived. */
  const walking = () => state.characters.filter(({ walk }) => walk && !isAwaiting(walk)).map(({ id }) => id).join(',');
  /** Whether the portraits, the task panel, the message or the stove alert have something new to show. */
  const takeChanges = () => {
    const nextDayTally = dayTally(), nextPrep = prepSnapshot(), nextStatus = status(), nextManual = manualProgress(), nextStoves = stoveSnapshot(), nextWork = manualWork(), nextFraming = framing(), nextGuestNotices = guestNoticeSnapshot(), nextKitchen = kitchenSnapshot(), nextStrategy = strategy(), nextHint = hint(), nextHintsOn = hintsOn(), nextScene = scene(), nextQueue = queueSnapshot(), nextShift = shiftSnapshot(), nextCook = cookSnapshot(), nextRepair = repairSnapshot();
    if (nextDayTally === announcedDayTally && nextRepair === announcedRepair && nextCook === announcedCook && nextShift === announcedShift && nextPrep === announcedPrep && nextQueue === announcedQueue && nextStatus === announcedStatus && nextManual === announcedManual && shownMessage() === announcedMessage && rejection === announcedRejection
      && nextStoves === announcedStoves && nextWork === announcedWork && nextFraming === announcedFraming && savedMoney.cashMinor === announcedCash && nextGuestNotices === announcedGuestNotices && nextKitchen === announcedKitchen && nextStrategy === announcedStrategy && nextHint === announcedHint && nextHintsOn === announcedHintsOn && nextScene === announcedScene) return false;
    announcedDayTally = nextDayTally;
    announcedShift = nextShift;
    announcedCook = nextCook;
    announcedRepair = nextRepair;
    announcedPrep = nextPrep;
    announcedQueue = nextQueue;
    announcedScene = nextScene;
    announcedHint = nextHint;
    announcedHintsOn = nextHintsOn;
    announcedStrategy = nextStrategy;
    announcedKitchen = nextKitchen;
    announcedGuestNotices = nextGuestNotices;
    announcedCash = savedMoney.cashMinor;
    announcedStoves = nextStoves;
    announcedWork = nextWork;
    announcedFraming = nextFraming;
    announcedMessage = shownMessage();
    announcedRejection = rejection;
    announcedStatus = nextStatus;
    announcedManual = nextManual;
    return true;
  };
  const pauseListeners = new Set<(reason: PauseReason) => void>();
  const known = new Set<PauseReason>(pause.reasons);
  /**
   * Tells subscribers once per change of the pause or of a save failure, and pause listeners
   * once per new reason, whether a command, a signal, a write or a long frame gap caused it.
   */
  const announce = () => {
    const added = [...pause.reasons].filter((reason) => !known.has(reason));
    if (viewingBistro && added.some(reason => reason !== 'bistro-view')) viewInterrupted = true;
    known.clear();
    for (const reason of pause.reasons) known.add(reason);
    const failed = pause.reasons.has('storage-error');
    if (isPaused(pause) !== announced || failed !== announcedFailure) {
      announced = isPaused(pause);
      announcedFailure = failed;
      if (isPaused(pause)) foreignHero = null;
      for (const listener of listeners) listener();
    }
    for (const reason of added) {
      if (reason !== 'bistro-view') checkpoints?.pause();
      for (const listener of pauseListeners) listener(reason);
    }
  };
  const setPrompt = (heroId: HeroId | null) => {
    if (heroId) foreignUntil = state.tick + SWITCH_PROMPT_TICKS;
    if (heroId === foreignHero) return;
    foreignHero = heroId;
    for (const listener of listeners) listener();
  };
  // Freezes the game. The checkpoint for this new reason queues the frozen state for the retry.
  const saveFailed = () => {
    if (left) return;
    if (addPauseReason(pause, 'storage-error')) driver.reset();
    announce();
  };
  // Starting in portrait is not an interruption: there is nothing to resume yet (TR §4.1).
  let seenLandscape = false;
  let startingInPortrait = false;
  const send = (command: Command) => {
    if (left || ((phasePending || nightPending) && command.type !== 'PAUSE' && command.type !== 'RESUME')) return;
    marks = null;
    const oldPhase = state.phase;
    const words = wordsOf(command);
    const result = dispatch(state, pause, command);
    if (result.accepted && (command.type === 'SELECT_CHARACTER' || command.type === 'TOGGLE_OVERVIEW')) {
      for (const listener of cameraListeners) listener();
    }
    const order = command.type === 'WALK' || command.type === 'PICKUP' || command.type === 'ASSIGN_TASK' || command.type === 'QUEUE_TASK' || command.type === 'PREP';
    const shelve = command.type === 'SHELVE_AND_TAKE';
    // The other hero's work is named with an offer to switch instead of a plain refusal.
    const foreign = order && !result.accepted && result.reason === 'other-hero';
    if (foreign) setPrompt((Object.keys(heroRoles) as HeroId[]).find(id => id !== command.characterId)!);
    // With only his full hands in the way of a ready pan, the refusal comes with a way out.
    const stove = command.type === 'WALK' && !result.accepted && command.characterId === cook().id ? STOVE_SLOTS.find(slot => slot === command.targetId) : undefined;
    const offered = !!stove && offersShelf(state, cook(), stove);
    if (offered) shelving = { slot: stove, until: state.tick + SWITCH_PROMPT_TICKS };
    if (foreign || offered) rejection = null;
    else if (order || shelve || command.type === 'DISCARD_FOOD' || command.type === 'START_DISHWASHER') rejection = words(result).refused;
    if (rejection && (order || shelve || command.type === 'DISCARD_FOOD' || command.type === 'START_DISHWASHER')) rejectionUntil = state.tick + 40;
    const { idle } = words(result);
    if (idle) setMessage(idle);
    let notify = false;
    if (result.changed) {
      cues.note(result.events, command.type === 'WALK' ? command : undefined);
      arrivals.note();
      if (command.type === 'PAUSE' || command.type === 'RESUME') driver.reset();
      if (result.events.some((event) => event.type === 'CHARACTER_SELECTED' || event.type === 'VIEW_CHANGED' || event.type === 'WALK_ORDERED' || event.type === 'WALK_CANCELLED')) checkpoints?.changed();
      const observation = dishEvents(result.events);
      previousStages = stoveStages();
      if ((command.type === 'HIRE_WORKER' || command.type === 'NAME_VARIANT') && result.accepted) playComic();
      if (state.phase !== oldPhase) { priorPhase = state.phase; commitPhase(); }
      else {
        if (result.events.some(event => savesNow(event) || event.type === 'ORDER_PRIORITIZED')) checkpoints?.save();
        if (command.type === 'BUY_STOCK' || command.type === 'BUY_ITEM' || command.type === 'SELL_ITEM' || command.type === 'TAKE_LOAN' || command.type === 'TAKE_SUPPLIES' || command.type === 'SET_MENU' || command.type === 'SET_PRICE' || command.type === 'ACCEPT_RECIPE' || command.type === 'DECLINE_RECIPE' || command.type === 'ALLOCATE_SKILL' || command.type === 'RESPEC_SKILL' || command.type === 'TRY_VARIANT' || command.type === 'NAME_VARIANT' || command.type === 'SET_FAMILY_DISH'
          || command.type === 'HIRE_WORKER' || command.type === 'DISMISS_WORKER' || command.type === 'SET_SHIFT' || command.type === 'SET_WORKER_JOBS' || command.type === 'SET_SHIFT_HOURS' || command.type === 'TEACH_DISH' || command.type === 'START_PROJECT' || command.type === 'FIT_STATION' || command.type === 'SET_BISTRO_NAME' || command.type === 'PAINT_HALL') {
          nightPending = true;
          clearBasketOnCommit = command.type === 'BUY_STOCK';
          fillOnCommit = command.type === 'ACCEPT_RECIPE';
          if (checkpoints) void checkpoints.commit().then(ok => { if (ok && !left) revealNight(); });
          else revealNight();
          notify = true;
        } else {
          // A hero already at the desk is paid by the tap itself.
          playScene();
          commitMoney(result.events, observation);
        }
      }
      if (result.events.some((event) => event.type === 'TASK_ASSIGNED' || event.type === 'TASK_MODE_CHANGED' || event.type === 'TASK_CANCELLED' || event.type === 'TASK_QUEUED' || event.type === 'TASK_UNQUEUED' || event.type === 'STOP_ADDED' || event.type === 'DISHWASHER_STARTED')) checkpoints?.save();
      if (result.events.some((event) => event.type === 'CHARACTER_SELECTED' || event.type === 'VIEW_CHANGED')) notify = true;
    }
    if (takeChanges()) notify = true;
    if (notify) for (const listener of listeners) listener();
    placesChanged();
    publishClock();
    announce();
  };
  /** Tells subscribers about the chooser, which no tick has to move. */
  const publishPrep = () => { if (takeChanges()) for (const listener of listeners) listener(); };
  const closePrep = () => { prep = null; publishPrep(); };
  /** What the sections of the night, and of the day view, show of a state. */
  const sectionData = (source: GameState) => ({
    bistro: source.bistro, shiftHours: source.shiftHours, devShift: source.phase === 'night' ? devShift : source.devShift, breaks: source.breaks, reputation: source.reputation, built: source.built, works: source.works,
    day: source.day, seed: source.seed, batches: source.batches, deliveries: source.deliveries, supplierId, items: source.items, menu: source.menu, prices: source.prices, skills: source.skills, book: source.book, regular: source.regular, criticPraiseDay: source.criticPraiseDay, dishwasher: source.dishwasher, stations: source.stations, fitted: source.fitted, mastery: source.mastery, preps: source.preps, wroteOff: source.wroteOff,
    dirtyWare: dirtyWareCount(source),
    resaleMinor: daySums(source.ledger).resaleMinor,
    debtMinor: source.loan?.owedMinor ?? 0,
    loanPortions: loanOffered(source) ? menuPortions(source) : null,
    suppliesPortions: suppliesOffered(source) ? menuPortions(source) : null,
    sp: { 'hero-1': source.growth['hero-1'].sp, 'hero-2': source.growth['hero-2'].sp },
    spending: source.skills.includes('D06') ? spendingReport(source) : null,
    growth: source.growth, reachedBuildMoney: source.reachedBuildMoney, opened: source.story.opened, newRecipes: source.newRecipes,
    staff: source.staff.map(({ id, works, xp, level, jobs }) => ({ id, works, xp, level, jobs })), training: source.training, assistantPrep: source.assistantPrep, familyDish: source.familyDish, lab: source.lab, patchTicks: source.patchTicks,
  }) satisfies Omit<NightData, 'basket' | 'pending'>;
  return {
    board: () => ({ owned: hasBoard(state), menu: [...state.menu], prices: { ...state.prices }, stopList: [...stopListOf(state)] }),
    activeHero: () => state.activeCharacterId,
    /** The equipment bought, to draw. */
    equipment: (): readonly string[] => state.items,
    /** The fitting on each station (D09), to draw. */
    fitted: () => state.fitted,
    /** The name and colours of the place, to draw. */
    bistro: (): Readonly<GameState['bistro']> => state.bistro,
    nameBistro: (name: string) => send({ type: 'SET_BISTRO_NAME', name }),
    paintHall: (floor: string, wall: string) => send({ type: 'PAINT_HALL', floor, wall }),
    walking,
    status,
    rejection: () => rejection,
    message: shownMessage,
    stoveStage,
    stoveDish,
    stoveSnapshot,
    manualWork,
    /** The swipe that counts as a stroke of this operation, in CSS px. */
    swipePx: (operationId: string) => swipePx(operationId, state.skills),
    guestNoticeSnapshot,
    kitchenSnapshot,
    /** The order of work as the room shows it, to draw. */
    roomMarks: () => marks ??= marksNow(),
    payment: () => payment && state.tick < payment.until ? payment.amount : null,
    /** Why guests have just gone, to draw. */
    departures,
    shiftSnapshot,
    dayTally,
    serviceEnd: () => (9 * 60 + ticksToGameMinutes(state.earlyCloseTicks ?? serviceTicks(state))) % (24 * 60),
    /** Whether the sign hangs on the door, to draw. */
    seatingStopped: () => state.seatingStopped,
    setSeating: (stopped: boolean) => send({ type: 'SET_SEATING', stopped }),
    closeEarly: () => send({ type: 'CLOSE_EARLY' }),
    hint,
    hintsOn,
    /** A section of the night is on screen for the first time: its «Нове» goes. */
    openSection(section: NightTab) {
      if (left || phasePending || nightPending || !dispatch(state, pause, { type: 'OPEN_SECTION', section }).changed) return;
      checkpoints?.save();
      for (const listener of listeners) listener();
    },
    /** The scene of the story on screen, or null. */
    scene,
    comic: () => comic,
    seenComics: () => state.story.learned.filter(id => findStrip(id)).join(','),
    seenExplanations: () => state.story.learned.filter(id => findExplanation(id)).join(','),
    readComic(id: string) {
      if (!isPaused(pause) || comic || !state.story.learned.includes(id as Strip['id']) || !findStrip(id)) return;
      comic = id as Strip['id']; replay = true;
      addPauseReason(pause, 'story'); driver.reset();
      for (const listener of listeners) listener();
    },
    closeComic() {
      if (!comic) return;
      if (!replay && dispatch(state, pause, { type: 'CLOSE_COMIC' }).changed) checkpoints?.save();
      comic = null; replay = false;
      clearPauseReason(pause, 'story');
      if (!storyInterrupted && pause.reasons.size === 0) resume(pause);
      driver.reset();
      playComic();
      for (const listener of listeners) listener();
      announce();
    },
    /** The station of the hint, for the scene to point at; none while the other hero is wanted first. */
    hintTarget: () => pointing().station,
    skipHint: (lessonId: string) => send({ type: 'SKIP_HINT', lessonId }),
    setHints: (on: boolean) => send({ type: 'SET_HINTS', on }),
    selectHero: (characterId: string) => { setPrompt(null); closePrep(); send({ type: 'SELECT_CHARACTER', characterId }); },
    toggleOverview: () => { setPrompt(null); closePrep(); send({ type: 'TOGGLE_OVERVIEW' }); },
    overview: () => state.view === 'overview',
    /** What the camera should frame: the whole room, or the zone of the active hero. */
    framing,
    /** From the overview to the zone of a place, through its hero; the pass and the rack open that of the active one. */
    openZone(targetId: string) {
      const zone = findEntry(targetId)!.zone;
      setPrompt(null);
      closePrep();
      send({ type: 'SELECT_CHARACTER', characterId: isShared(targetId) ? state.activeCharacterId : state.characters.find(({ id }) => heroRoles[id].zone === zone)!.id });
    },
    /** The place the active hero has just reached, named for a moment. */
    placeName: () => arrivals.at(state.tick + driver.fraction()),
    /** Orders the active hero. A tap on the other hero's work moves nobody and offers the switch. */
    walkTo(targetId: string) {
      if (left || isPaused(pause)) return;
      setPrompt(null);
      shelving = null;
      closePrep();
      const tap = tapOf(targetId);
      if (tap.type !== 'PREP_CHOOSER') { send(tap); return; }
      prep = { dishId: tap.dishId, portions: 1 };
      publishPrep();
    },
    subscribePlaces(listener: () => void) {
      placeListeners.add(listener);
      return () => { placeListeners.delete(listener); };
    },
    placesSnapshot: () => places ??= JSON.stringify(placeRows(state, {
      tapOf, wordsOf, dish: dishNamed,
      reason: refusal,
    })),
    /** The hero whose work was just asked of the other one, or null. */
    switchPrompt: () => foreignHero,
    manualProgress,
    dishwasherAvailable: () => state.items.includes('dishwasher') && !state.dishwasher,
    dishwasherState: () => !state.dishwasher ? 'empty' : state.dishwasher.remaining ? 'running' : 'clean',
    startDishwasher: () => send({ type: 'START_DISHWASHER' }),
    /** The panel's controls. Only the active hero can be at work by hand. */
    stroke: () => send({ type: 'GESTURE_PROGRESS', characterId: state.activeCharacterId }),
    letWork: () => send({ type: 'SET_PASSIVE', characterId: state.activeCharacterId }),
    cancelTask: () => send({ type: 'CANCEL_TASK', characterId: state.activeCharacterId }),
    prepSnapshot,
    choosePrep(dishId: string) {
      if (!prep || !prepDishes(state).includes(dishId)) return;
      prep = { dishId, portions: 1 };
      publishPrep();
    },
    changePrep(delta: number) {
      if (!prep) return;
      prep = { ...prep, portions: Math.max(1, Math.min(PREP_PLACES, prep.portions + delta)) };
      publishPrep();
    },
    closePrep,
    confirmPrep() {
      if (!prep || isPaused(pause)) return;
      const { dishId, portions } = prep;
      closePrep();
      send({ type: 'PREP', characterId: cook().id, dishId, portions });
    },
    queueSnapshot,
    queueTask: ({ operationId, targetId }: QueuedTask) => send({ type: 'QUEUE_TASK', characterId: state.activeCharacterId, operationId, targetId }),
    cancelQueued: () => send({ type: 'CANCEL_QUEUED', characterId: state.activeCharacterId }),
    heroes: () => state.characters.map(({ id, cell, walk, task, carrying, load }) => (
      { id, cell: { ...cell }, walk: walk ? structuredClone(walk) : null, task: task ? { ...task } : null, carrying: carrying ? { ...carrying } : null, load: [...load ?? []], cue: cues.of(id), ...motionOf(cell, walk?.path ?? [], walk?.stepTicks ?? 0) })),
    /** The clock the drawn walks run on: the tick and the part of the next one that has passed. */
    walkTime: () => state.tick + driver.fraction(),
    room: () => roomOf(state).layout,
    closedTables: () => closedTables(state),
    building: () => !!state.works && state.works.daysLeft > 0,
    /** The staff on the shift, to draw. `waits`: why the cook, the waiter or the helper stands with food. */
    workers: () => state.staff.filter(({ works }) => works).map(({ id, cell, walk, task, carrying, load }) => (
      { id, cell: { ...cell }, task: task ? { ...task } : null, carrying: carrying ? { ...carrying } : null, load: [...load ?? []], cue: cues.of(id), ...staffWaiting(id), ...motionOf(cell, walk?.path ?? [], walk?.stepTicks ?? 0) })),
    /** What the containers hold, the oldest first, to draw; null without them. `last`: it goes tonight. */
    containers: () => state.items.includes(CONTAINERS_ID)
      ? state.preps.map(({ dishId, costsMinor, lastDay }) => ({ dishId, portions: costsMinor.length, last: lastDay <= state.day }))
      : null,
    /** The dishes on the pass, oldest first, to draw. */
    passFood: () => state.pass.map(({ dishId }) => dishId),
    /** What the scene calls a dish. */
    dishName: nameOf,
    /** This game's family book, which names its dishes on every screen. */
    labBookSnapshot: () => JSON.stringify(state.lab.book),
    /** The family book as a text file holds it. */
    familyBookText: () => familyBookText(committedState),
    /**
     * The ware to draw where it stands: the clean stacks, the dirty pieces at the sink and on the rack, the
     * washed ones on the drainer, and the one being washed or stacked.
     */
    wares: () => shownWares(state),
    kettles: () => kettlesAtHome(state),
    /** What lies on each table, to draw: the dirty dish left there, or the dish its guest is eating. */
    tables: () => Object.entries(state.tableWares).map(([id, dirty]) => {
      const guest = state.guests.find((g) => g.tableId === id && g.phase === 'eating');
      return { id, dirty, eating: state.orders.find((order) => order.guestId === guest?.id)?.dishId ?? null };
    }),
    /** The pictures to prepare for the rest of the shift, in arrival order. */
    arrivals: () => state.arrivals.map(({ id, type }) => ({ id, type })),
    /** Scheduled visitors visible on the lane; overdue visitors wait at the door. */
    approaching: () => state.phase === 'service' ? state.arrivals.flatMap(({ id, type, tick }) => {
      const left = tick - (state.tick + driver.fraction());
      return left <= laneTicks() ? [{ id, type, share: Math.max(0, Math.min(1, 1 - left / laneTicks())) }] : [];
    }) : [],
    /** Outgoing lane figures are never persisted. */
    outgoing: () => state.phase === 'service' || state.phase === 'closing'
      ? outgoing.map(person => ({ ...person, share: Math.max(0, Math.min(1, 1 - (state.tick + driver.fraction() - person.start) / laneTicks())) })) : [],
    /** The guests to draw. `patience` is the share left, from 1 down to 0; `returning` is the ware on its way to the rack. */
    guests: () => state.guests.map((guest) => {
      const { id, type, phase, tableId, cell, path, stepTicks, patience, ware, sinceTick } = guest;
      /** Next to pay: at the desk or on the way to it. The others at the till only wait behind. */
      const atTill = (phase === 'paying' || phase === 'to-desk') && cellKey(spotOf(guest)) === cellKey(roomOf(state).layout.guestCells.desk);
      return { id, type, phase, tableId, atTill, wantsToPay: phase === 'eating' && state.tick - sinceTick >= mealTicks(type), dishId: phase === 'waiting-food' ? state.orders.find(order => order.guestId === id)?.dishId ?? null : null, cell: { ...cell }, ...motionOf(cell, path, stepTicks), comesIn: state.tick - guest.tick < TICKS_PER_CELL, walking: path.length > 0, lastStep: path.length === 1, patience: Math.min(1, patience / fullPatience(type, state.day)),
        returning: phase === 'to-desk' ? ware : null, smiling: (smiles.get(id) ?? 0) > state.tick };
    }),
    prioritizeOrder: (orderId: string) => send({ type: 'PRIORITIZE_ORDER', orderId }),
    refuseOrder: (orderId: string) => send({ type: 'REFUSE_ORDER', orderId }),
    /** An order for the hero in front, like a tap on the table: Lev is offered the switch to Mira. */
    warnGuest(orderId: string) {
      const tableId = state.guests.find(g => g.id === orderId)?.tableId;
      if (left || isPaused(pause) || !tableId) return;
      setPrompt(null);
      send({ type: 'ASSIGN_TASK', characterId: state.activeCharacterId, operationId: WARN_ID, targetId: tableId });
    },
    discardFood: (characterId: string) => send({ type: 'DISCARD_FOOD', characterId }),
    shelveAndTake() {
      if (!shelving) return;
      const { slot } = shelving;
      shelving = null;
      closePrep();
      send({ type: 'SHELVE_AND_TAKE', characterId: cook().id, targetId: slot });
    },
    buyStock: (lines: BasketLine[], from: SupplierId = 'market') => send({ type: 'BUY_STOCK', supplierId: from, lines }),
    changeBasket(id: IngredientId, delta: number) {
      if (nightPending || isPaused(pause) || state.phase !== 'night' || !ingredients.some(i => i.id === id)) return;
      addToBasket(id, delta);
      for (const listener of listeners) listener();
    },
    chooseSupplier(id: SupplierId) {
      if (nightPending || isPaused(pause) || state.phase !== 'night' || id === supplierId) return;
      supplierId = id;
      for (const listener of listeners) listener();
    },
    purchaseBasket: () => send({ type: 'BUY_STOCK', supplierId, lines: basket }),
    buyItem: (itemId: string) => send({ type: 'BUY_ITEM', itemId }),
    fitStation: (station: ModStation, id: string | null) => send({ type: 'FIT_STATION', station, id }),
    startProject: (projectId: string) => send({ type: 'START_PROJECT', projectId }),
    sellItem: (itemId: string) => send({ type: 'SELL_ITEM', itemId }),
    takeLoan: () => send({ type: 'TAKE_LOAN' }),
    takeSupplies: () => send({ type: 'TAKE_SUPPLIES' }),
    hireWorker: (workerId: string) => send({ type: 'HIRE_WORKER', workerId }),
    dismissWorker: (workerId: string) => send({ type: 'DISMISS_WORKER', workerId }),
    setShift: (workerId: string, works: boolean) => send({ type: 'SET_SHIFT', workerId, works }),
    setWorkerJobs: (workerId: string, jobs: import('../content/staff').WorkerJob[]) => send({ type: 'SET_WORKER_JOBS', workerId, jobs }),
    setShiftHours: (hours: number) => send({ type: 'SET_SHIFT_HOURS', hours }),
    setAssistantPrep: (dishId: string | null, count: number) => send({ type: 'SET_ASSISTANT_PREP', dishId, count }),
    teachDish: (dishId: string) => send({ type: 'TEACH_DISH', dishId }),
    takeBreak: () => send({ type: 'TAKE_BREAK' }),
    cookSnapshot,
    repairSnapshot,
    repair: () => send({ type: 'REPAIR' }),
    patch: () => send({ type: 'PATCH' }),
    /** Where today's fault stands, to mark in the scene; null when nothing is broken. */
    broken: () => {
      const broken = activeBreakdown(state);
      return broken && !patchActive(state) ? { targetId: stationOf(broken.fault.id), out: broken.mode === 'out' } : null;
    },
    setPrice: (dishId: string, priceMinor: number) => send({ type: 'SET_PRICE', dishId, priceMinor }),
    setMenu: (dishIds: string[]) => send({ type: 'SET_MENU', dishIds }),
    acceptRecipe: (dishId: string) => send({ type: 'ACCEPT_RECIPE', dishId }),
    declineRecipe: (dishId: string) => send({ type: 'DECLINE_RECIPE', dishId }),
    learnSkill: (skillId: string) => send({ type: 'ALLOCATE_SKILL', skillId }),
    refundSkill: (skillId: string) => send({ type: 'RESPEC_SKILL', skillId }),
    tryVariant: (variantId: string, sequence: number) => send({ type: 'TRY_VARIANT', variantId, sequence }),
    nameVariant: (sequence: number, name: string) => send({ type: 'NAME_VARIANT', sequence, name }),
    setFamilyDish: (dishId: string | null) => send({ type: 'SET_FAMILY_DISH', dishId }),
    nightSnapshot: () => JSON.stringify({
      ...sectionData({ ...committedState, story: state.story, newRecipes: { ...committedState.newRecipes, seen: state.newRecipes.seen } }),
      basket, pending: nightPending,
    } satisfies NightData),
    /**
     * The sections by day (Playtest1 (a) 3): the live state, which stands still while they are open,
     * with every sum as it was last saved. 'null' while they are shut.
     */
    bistroSnapshot: () => {
      if (!viewingBistro) return 'null';
      const { paid, ...money } = savedMoney;
      return JSON.stringify({
        ...sectionData({ ...state, ...money, tally: { ...state.tally, paid } }),
        phase: state.phase, basket: [], pending: false,
      } satisfies BistroData);
    },
    strategy,
    clock,
    /** The minute of the day and the id of its weather, for the light outside. */
    sky() {
      const { day, seed } = phasePending ? committedState : state;
      return { minute: clockMinutes(phasePending ? committedState : state), weather: weatherOf(seed, day).id };
    },
    subscribeClock(listener: () => void) { clockListeners.add(listener); return () => { clockListeners.delete(listener); }; },
    openBistro: () => send({ type: 'OPEN_BISTRO' }),
    /** The daytime view holds the clock without changing the saved game. */
    openBistroView() {
      if (left || viewingBistro || phasePending || nightPending || isPaused(pause) || !isTimedPhase(state.phase)) return false;
      viewingBistro = true;
      viewInterrupted = false;
      addPauseReason(pause, 'bistro-view');
      driver.reset();
      announce();
      return true;
    },
    closeBistroView() {
      if (!viewingBistro || left) return;
      clearPauseReason(pause, 'bistro-view');
      viewingBistro = false;
      if (!viewInterrupted && pause.reasons.size === 0) resume(pause);
      driver.reset();
      announce();
      // After an interruption the pause stays, so nothing else says that the view has gone.
      for (const listener of listeners) listener();
    },
    viewingBistro: () => viewingBistro,
    day: () => phasePending ? committedState.day : state.day,
    report: () => eveningReport(committedState),
    week: () => weekReport(committedState),
    history: () => keptDays(committedState),
    advice: () => adviceOf(committedState),
    /** The committed rating, in hundredths. */
    reputation: () => committedState.reputation,
    worldHeld,
    goToNight: () => send({ type: 'GO_TO_NIGHT' }),
    startNextDay: () => send({ type: 'START_NEXT_DAY', devShift }),
    /** The committed sum, in minor units. */
    cash: () => savedMoney.cashMinor,
    pause: () => send({ type: 'PAUSE' }),
    resume: () => send({ type: 'RESUME' }),
    paused: () => isPaused(pause),
    /** A write failed and no retry has succeeded yet: resume is blocked. */
    saveFailed: () => pause.reasons.has('storage-error'),
    saveError: () => options.writer?.error(),
    /** Commits before a reload into a new version. False cancels the update; a failed write shows the retry screen. */
    saveForUpdate: (): Promise<boolean> => left || !checkpoints ? Promise.resolve(false) : checkpoints.commit(),
    /** Writes what a failure left queued. Success unblocks resume; the game stays paused. */
    async retrySave() {
      await options.writer?.retry();
      // Whatever was paid or spent before the freeze is committed now.
      if (phasePending) revealPhase();
      else if (nightPending) revealNight();
      else showMoney(moneyOf(state));
      clearPauseReason(pause, 'storage-error');
      publish();
      announce();
    },
    /** The current state as a save envelope, for the player to keep when it cannot be stored. */
    exportSave: () => createSnapshot(state, options.writer?.nextRevision() ?? 1),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    /** Requests a fresh scene-local frame, even when the selected hero did not change. */
    onCameraRequest(listener: () => void) {
      cameraListeners.add(listener);
      return () => { cameraListeners.delete(listener); };
    },
    /** A lifecycle signal began: pauses until it is cleared and the user resumes. */
    interrupt(reason: LifecycleReason) {
      if (left) return;
      // The first portrait screen can cover the intro before the player has done anything.
      if (comic && (reason !== 'portrait' || seenLandscape)) storyInterrupted = true;
      if (reason !== 'portrait') startingInPortrait = false;
      else if (!seenLandscape && !isPaused(pause)) startingInPortrait = true;
      if (addPauseReason(pause, reason)) driver.reset();
      announce();
    },
    /** The matching signal ended. Only starting in portrait goes on without a user resume. */
    clear(reason: LifecycleReason) {
      if (left) return;
      clearPauseReason(pause, reason);
      if (reason === 'portrait') {
        seenLandscape = true;
        if (startingInPortrait && pause.reasons.size === 0 && resume(pause)) driver.reset();
        startingInPortrait = false;
      }
      announce();
    },
    /** For checkpoints (T06): called for every new pause reason, also while already paused. */
    onPause(listener: (reason: PauseReason) => void) {
      pauseListeners.add(listener);
      return () => { pauseListeners.delete(listener); };
    },
    frame(now: number) {
      if (left) return;
      // Between ticks only commands change what is shown, and they publish it themselves.
      if (driver.frame(now) > 0) { marks = null; publish(); placesChanged(); }
      announce();
      const nextMinute = ticksToGameMinutes(state.tick);
      if (nextMinute !== minute) { minute = nextMinute; onMinute(minute); }
    },
    /** Stop accepting frames and drain the final checkpoint before another session starts. */
    leave() {
      if (!leaving) {
        left = true;
        driver.reset();
        leaving = checkpoints?.leave() ?? Promise.resolve();
      }
      return leaving;
    },
    snapshot() {
      return { tick: state.tick, phase: state.phase, paused: isPaused(pause), reasons: [...pause.reasons] } as const;
    },
  };
}

export type Session = ReturnType<typeof createSession>;
