// Headless players for T33. Each one keeps books of its own from the events and the documented
// rules (GDD §7, §8, §10), and stops the run as soon as the game disagrees.
import { dishes, findDish, type Dish } from '../../src/content/dishes';
import { guestTypes } from '../../src/content/guests';
import { ingredients } from '../../src/content/ingredients';
import { items } from '../../src/content/items';
import { findSkill, payersOf } from '../../src/content/skills';
import { findProject } from '../../src/content/projects';
import { findWorker, LESSON_MINOR } from '../../src/content/staff';
import { variants } from '../../src/content/variants';
import { BOOK_DAYS, factIds } from '../../src/core/book';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { CLOSING_TICKS, dayReport, loanOffered, suppliesOffered, todayRecord, HISTORY_DAYS } from '../../src/core/day';
import { prepDishes, prepRejection } from '../../src/core/recipes';
import { knownDishes } from '../../src/core/items';
import { labQuote } from '../../src/core/lab';
import { hasHappened } from '../../src/core/skills';
import { createPauseController } from '../../src/core/pause';
import { BREAK_ID, budgetLeftTicks, isSpent, serviceTicks, shiftAllowed, TICKS_PER_GAME_HOUR, type ShiftHours } from '../../src/core/shift';
import { cookDishes, lessonRejection } from '../../src/core/staff';
import { dayForecast } from '../../src/core/guests';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { waresWhole } from '../../src/core/wares';
import { finishedProjects } from '../../src/core/works';
import { EMERGENCY_PORTIONS, PREP_PLACES, preparedPortions, unitPrice, type Batch } from '../../src/core/stock';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { ALONE, createMeter, createPlayer, nextMove, stranded, type Habits } from './player';

/** What the player buys, learns and whom they hire. How they play a shift is theirs in every build: `player.ts`. */
export interface Strategy {
  name: 'family' | 'hiring' | 'prep' | 'italian' | 'all-staff' | 'hall' | 'terrace' | 'staffed' | 'author';
  /** Learned in this order, each as soon as its owner has the SP. */
  skills: readonly string[];
  /** Bought one at a time in this order, once the till keeps a reserve on top of the price. */
  items: readonly string[];
  /** Percent of the recommended price. */
  pricePercent: number;
  /** Hired as soon as their skill allows, all but the first only once the project is finished; the tables are then left to Taras. */
  crew?: readonly string[];
  /** Hired once the project is finished, when there is work for one more. */
  later?: readonly string[];
  /** Cuts ahead every morning what the last days' orders ask for, up to two portions of a dish. */
  preps?: boolean;
  /** Hires only once the containers are bought, and sets the assistant to work in them. */
  allStaff?: boolean;
  /** Dishes the cook is taught as Lev masters them. Once he covers them all, the menu is what he knows. */
  teach?: readonly string[];
  /** Lev takes his break (F11) when his budget has under an hour left and his hands are free. */
  breaks?: boolean;
  /** The laboratory waits for this day, and then takes two swaps a night. */
  labFromDay?: number;
  /** Chosen at night as soon as the shift is allowed. */
  shiftHours?: ShiftHours;
  /** Builds it as soon as the till keeps the reserve on top of the price, before more equipment. */
  project?: string;
  /**
   * The names Mira gives Lev's swaps (GDD §5). With them the bot tries every swap of a dish it knows
   * once the laboratory opens, sells the good ones and picks the rest of the menu by the guest book.
   */
  familyNames?: Readonly<Record<string, string>>;
}

export const familyRun: Strategy = {
  name: 'family', pricePercent: 115,
  skills: ['D01', 'D06', 'F01', 'D03', 'D07', 'F03', 'D02', 'F05', 'D04', 'F04', 'F02'],
  items: ['comfy-chairs', 'chalkboard', 'breakfast-book', 'pro-knife', 'plant', 'lamp', 'second-burner', 'record-player'],
};

export const hiringRun: Strategy = {
  name: 'hiring', pricePercent: 100, crew: ['helper-1'],
  skills: ['D03', 'D11', 'F05', 'F14', 'D06', 'D07', 'F01', 'F03'],
  items: ['dishwasher', 'second-burner', 'e-queue', 'comfy-chairs', 'chalkboard', 'breakfast-book'],
};

/** The family, preparing ahead as soon as a write-off lets it. */
export const prepRun: Strategy = {
  ...familyRun, name: 'prep', preps: true,
  skills: ['F07', ...familyRun.skills],
  items: ['containers', ...familyRun.items],
};

export const italianRun: Strategy = {
  ...familyRun, name: 'italian',
  items: ['italian-book', ...familyRun.items],
};

export const hallRun: Strategy = { ...familyRun, name: 'hall', project: 'larger-hall' };
export const terraceRun: Strategy = { ...familyRun, name: 'terrace', project: 'terrace' };

export const allStaffRun: Strategy = {
  ...hiringRun, name: 'all-staff', allStaff: true, pricePercent: 115,
  crew: ['helper-1', 'waiter-1', 'cook-1', 'assistant-1'],
  skills: ['D03', 'D11', 'F07', 'F09', 'F10', 'D06', 'D07', 'F01', 'F03'],
  items: ['containers', 'second-burner', 'dishwasher', 'e-queue'],
};

/** The long day: a trained cook covers what Lev leaves, in a larger hall. */
export const staffedRun: Strategy = {
  name: 'staffed', pricePercent: 115, project: 'larger-hall', shiftHours: 15,
  crew: ['helper-1', 'cook-1', 'assistant-1'], teach: ['salad'], breaks: true,
  skills: ['D01', 'D03', 'D11', 'F07', 'F09', 'F10', 'D06', 'D07', 'F01', 'F03', 'F11', 'F12', 'F13'],
  items: ['second-burner', 'comfy-chairs', 'chalkboard'],
};

/** An author's kitchen: up to the family book (J01) first, then its own dishes (GDD §5). */
export const authorRun: Strategy = {
  name: 'author', pricePercent: 115,
  skills: ['F05', 'D01', 'F06', 'D02', 'J01', 'D06', 'F01', 'D03', 'F03'],
  items: ['comfy-chairs', 'chalkboard', 'second-burner', 'plant', 'lamp'],
  familyNames: { 'salad-cucumber-basil': 'Пряний салат Міри', 'soup-water-milk': 'Молочний суп Лева', 'toast-cheese-mozzarella': 'Тягучий тост' },
};
/** How many dishes an author's menu has. */
const AUTHOR_MENU = 6;

/** The most of one ingredient a bot holds after shopping for a day of six hours; more for a longer one. */
const PORTIONS = 12;
/** Morning ticks a bot may spend cutting ahead before it opens. */
const MORNING_TICKS = 1000;
/** What a bot buys over a day's usual use, so that a busier day does not run out. */
const SPARE = 1;
/** The least a bot holds of what the menu needs, so that a rare order can be taken. */
const LEAST = 2;
/** How many days of orders the bot goes by. */
const DEMAND_DAYS = 5;
const RESERVE_MINOR = 30_000;
/** What a bot of long days buys over the forecast, and how much more of one ingredient it may hold. */
const FORECAST_MARGIN = 1.4;
const LONG_DAY_STOCK = 2;

/** Levels and SP of one hero, counted from events alone. */
interface Expected { earned: number; spent: number; gifts: number }

/**
 * `restoreDay`: on that day, while a family dish is on order, the game goes on from its own save,
 * as after a reload.
 */
export function simulate(seed: number, days: number, strategy: Strategy, options: {
  /** Two seconds from seeing a move to tapping it, and all work alone, unless told otherwise. */
  habits?: Habits;
  splurgeNights?: readonly number[];
  restoreDay?: number;
  /** Reload immediately after this skill is learned at night. */
  restoreSkill?: string;
  /** Called after every tick and command, where the game may be killed: a returned state goes on in its stead. */
  at?: (state: GameState) => GameState | void;
} = {}) {
  const { habits = ALONE, splurgeNights = [], restoreDay, restoreSkill, at } = options;
  let state = createGameState(seed);
  const pause = createPauseController();
  const player = createPlayer(habits);
  const meter = createMeter();
  const log: DomainEvent[] = [];
  const paidOrders = new Set<string>();
  /** Lev's own servings of each dish, which is what mastery counts. */
  const servings: Record<string, number> = {};
  /** Swaps already tried, and what tonight's trials cost. */
  const tried = new Set<string>();
  let trialsMinor = 0;
  let restoredAt = 0;
  const wageDays = new Set<string>();
  const facts = new Set<string>();
  const xp: Record<HeroId, Expected> = { 'hero-1': { earned: 0, spent: 0, gifts: 0 }, 'hero-2': { earned: 0, spent: 0, gifts: 0 } };
  const totals = { arrived: 0, paid: 0, lost: 0, revenueMinor: 0, resultMinor: 0, wagesMinor: 0, upkeepMinor: 0, expiredMinor: 0, cleared: 0, carried: 0, washed: 0, loans: 0, supplies: 0, repaidMinor: 0, prepped: 0, prepDays: 0, assistantPrepped: 0, fullStaffDays: 0, paidAfterStop: 0, levServed: 0, cookServed: 0, trials: 0, trialsMinor: 0, familySold: 0 };
  /** The days of more than ten hours, which no kitchen gets through without a cook. */
  const longDays: { levServed: number; cookServed: number; paidAfterStop: number; resultMinor: number }[] = [];
  /** `saveBytes`: the size of the save the next morning, which must not grow with the days. */
  const daily: { resultMinor: number; upkeepMinor: number; wasteMinor: number; lost: number; saveBytes: number }[] = [];
  const menus: string[][] = [];
  const purchaseDays: Record<string, number> = {};
  const skillDays: Record<string, number> = {};
  /** The last day the bot was through with its prep, and the last one counted as a prep day. */
  let preppedOn = 0, countedOn = 0;
  /** The night each batch was bought, as the player saw it; the starting ones count as night 0. */
  const boughtOn = new Map<string, number>(state.batches.map(batch => [batch.id, 0]));
  /** Orders that were served as a family dish and are still to be paid. */
  const familyOrders = new Set<string>();
  /** Orders taken after Lev had stopped for the day. */
  const lateOrders = new Set<string>();
  /** The most of one ingredient the bot has meant to hold, which grows with the day. */
  let mostPortions = PORTIONS;
  /** The hours each past day ran for, beside what was ordered in it. */
  const hours: number[] = [];
  /** Portions ordered of each dish, day by day. */
  const ordered: Record<string, number>[] = [{}];
  /** What a usual day asks of a dish, by the last days' orders. */
  const usual = (dishId: string) => {
    const past = ordered.slice(-1 - DEMAND_DAYS, -1);
    return past.reduce((sum, day) => sum + (day[dishId] ?? 0), 0) / Math.max(1, past.length);
  };
  const tomorrowHours = () => serviceTicks({ ...state, day: state.day + 1 }) / TICKS_PER_GAME_HOUR;
  /**
   * A player who has chosen a longer day buys for the guests expected tomorrow (D08), split as the
   * last days' orders were, with a margin: by past orders alone, what ran out would never show.
   */
  const expected = (dishId: string) => {
    if (!strategy.shiftHours) return usual(dishId);
    const all = state.menu.reduce((sum, id) => sum + usual(id), 0);
    const tomorrow = { ...state, day: state.day + 1 };
    return usual(dishId) / Math.max(1, all) * dayForecast(tomorrow, serviceTicks(tomorrow)).total * FORECAST_MARGIN;
  };
  let till = state.cashMinor;
  let loan = null as { day: number; owedMinor: number } | null;
  const boughtBooks = new Set<string>();
  /** The night the works were paid for. */
  let builtFrom = null as { day: number; upkeepMinor: number; days: number } | null;

  const fail = (what: string): never => { throw Error(`${what}: ${strategy.name}, seed ${seed}, day ${state.day}, tick ${state.tick}, ${state.phase}`); };
  const check = (ok: boolean, what: string) => { if (!ok) fail(what); };

  /** Six plates and two cups, whatever has just happened. */
  const countWare = () => check(waresWhole(state), 'A piece of ware is lost or doubled');

  /** Takes each event into the player's own books. */
  const record = (events: readonly DomainEvent[]) => {
    for (const event of events) {
      log.push(event);
      if (event.type === 'ORDER_TAKEN') {
        const { dishId } = state.orders.find(order => order.id === event.orderId) ?? { dishId: '' };
        const today = ordered.at(-1)!;
        today[dishId] = (today[dishId] ?? 0) + 1;
        if (isSpent(state)) lateOrders.add(event.orderId);
      }
      if (event.type === 'ORDER_PAID') {
        check(!paidOrders.has(event.orderId), `Paid twice for ${event.orderId}`);
        paidOrders.add(event.orderId);
        if (familyOrders.has(event.orderId)) totals.familySold += 1;
        if (lateOrders.has(event.orderId)) totals.paidAfterStop += 1;
        till += event.priceMinor + (event.tipMinor ?? 0);
        xp['hero-2'].earned += 5;
      } else if (event.type === 'FOOD_SERVED') {
        if (event.warned) xp['hero-2'].earned += 5;
        if (findDish(event.dishId)!.base) familyOrders.add(event.orderId);
        const earned = event.quality >= 80 ? 8 : 5;
        if (event.byStaff) totals.cookServed += 1;
        else {
          totals.levServed += 1;
          servings[event.dishId] = (servings[event.dishId] ?? 0) + 1;
        }
        xp['hero-1'].earned += event.byStaff ? Math.floor(earned / 2) : earned;
      }
      else if (event.type === 'STOCK_BOUGHT') till -= event.totalMinor;
      else if (event.type === 'LESSON_STARTED') till -= LESSON_MINOR;
      else if (event.type === 'PROJECT_STARTED') {
        const { priceMinor, upkeepMinor, days } = findProject(event.projectId)!;
        till -= priceMinor;
        builtFrom = { day: state.day, upkeepMinor, days };
        purchaseDays[event.projectId] = state.day;
      }
      else if (event.type === 'ITEM_BOUGHT') {
        till -= event.priceMinor;
        purchaseDays[event.itemId] = state.day;
        // Each recipe of a book is worth 25 XP, the first time it is bought.
        if (!boughtBooks.has(event.itemId)) xp['hero-1'].earned += 25 * dishes.filter(dish => dish.book === event.itemId).length;
        boughtBooks.add(event.itemId);
      } else if (event.type === 'SKILL_ALLOCATED') {
        const skill = findSkill(event.skillId)!;
        till -= skill.costMinor ?? 0;
        skillDays[event.skillId] = state.day;
        for (const hero of payersOf(skill)) xp[hero].spent += skill.costSp;
      } else if (event.type === 'STORY_REWARD') xp[event.characterId].gifts += 1;
      else if (event.type === 'LOAN_TAKEN') {
        check(!loan?.owedMinor, 'Second loan while one is owed');
        check(till < 20_000, 'Loan with money in the till');
        till += event.amountMinor;
        loan = { day: state.day, owedMinor: event.amountMinor };
        totals.loans += 1;
      } else if (event.type === 'SUPPLIES_TAKEN') totals.supplies += 1;
      else if (event.type === 'DISH_PREPPED') totals.prepped += event.portions;
      else if (event.type === 'WORKER_DONE' && event.operationId === 'clear') totals.cleared += event.count;
      else if (event.type === 'WORKER_DONE' && event.operationId === 'carry') totals.carried += event.count;
      else if (event.type === 'WORKER_DONE' && event.operationId === 'wash') totals.washed += event.count;
    }
  };

  /** A new fact in the guest book is worth 10 XP to Mira, once. */
  const readBook = () => {
    for (const id of Object.keys(state.book.facts)) {
      if (facts.has(id)) continue;
      facts.add(id);
      xp['hero-2'].earned += 10;
    }
  };

  const checkGrowth = () => {
    for (const id of ['hero-1', 'hero-2'] as const) {
      const { level, xp: left, sp } = state.growth[id];
      let earned = left;
      for (let past = 1; past < level; past++) earned += 30 + 15 * (past - 1);
      check(earned === xp[id].earned, `XP of ${id} is ${earned}, events give ${xp[id].earned}`);
      check(sp === level - 1 + xp[id].gifts - xp[id].spent, `SP of ${id} does not add up`);
    }
    for (const id of new Set([...Object.keys(state.mastery), ...Object.keys(servings)])) {
      check((state.mastery[id] ?? 0) === (servings[id] ?? 0), `Mastery of ${id} is ${state.mastery[id]}, Лев served ${servings[id]}`);
    }
  };

  /** The things that must hold after any step, whole saved state included. */
  const audit = () => {
    check(till === state.cashMinor && till >= 0, `Till is ${state.cashMinor}, the player counts ${till}`);
    readBook();
    checkGrowth();
    const snapshot = readSnapshot(createSnapshot(state, 1, '2026-01-01T00:00:00.000Z'));
    if (!snapshot.ok) fail(`Invalid snapshot (${snapshot.reason})`);
    for (const { id } of ingredients) {
      check(unitsOf(id) >= 0, `Negative stock of ${id}`);
      // At night what is on its last day may still lie beside the food bought for tomorrow.
      const held = state.phase === 'night' ? keptUnits(id) : unitsOf(id);
      check(held >= 0 && held <= (state.phase === 'night' ? mostPortions : 2 * mostPortions) + EMERGENCY_PORTIONS, `Stock of ${id} is ${held}`);
    }
    check(state.batches.length <= ingredients.length * mostPortions, `${state.batches.length} batches`);
    check(state.history.length <= 30, 'History too long');
    check(state.book.orders.every(visit => visit.day > state.day - BOOK_DAYS), 'Old orders in the book');
    // The book keeps no more than was ordered in its days; at night the list already holds tomorrow.
    const booked = ordered.slice(-BOOK_DAYS - 1).reduce((sum, day) => sum + Object.values(day).reduce((all, count) => all + count, 0), 0);
    check(state.book.orders.length <= booked, `${state.book.orders.length} orders in the book, ${booked} taken`);
    check(Object.keys(state.book.facts).length <= factIds.length && Object.keys(state.book.totals).length <= guestTypes.length, 'Book too large');
  };

  const send = (command: Command) => {
    meter.command(state, command);
    const outcome = dispatch(state, pause, command);
    // A stroke changes nothing but the pace, and there are thousands.
    if (command.type === 'GESTURE_PROGRESS' && outcome.accepted) return;
    meter.events(state, outcome.events);
    record(outcome.events);
    if (command.type === 'PREP') {
      if (countedOn !== state.day) totals.prepDays += 1;
      countedOn = state.day;
    }
    if (!outcome.accepted) fail(`${command.type} rejected (${outcome.reason})`);
    countWare();
    state = at?.(state) ?? state;
    countWare();
    if (command.type === 'ALLOCATE_SKILL' && command.skillId === restoreSkill) {
      const saved = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1, '2026-01-01T00:00:00.000Z'))));
      if (!saved.ok) fail(`The save does not load (${saved.reason})`);
      else state = saved.snapshot.state;
      restoredAt = state.tick;
      countWare();
    }
  };

  const prepValue = (prep: GameState['preps'][number]) => prep.costsMinor.reduce((sum, cost) => sum + cost, 0);
  const stockValue = () => state.batches.reduce((sum, batch) => sum + batch.count * batch.unitCostMinor, 0)
    + state.preps.reduce((sum, prep) => sum + prepValue(prep), 0);
  const unitsOf = (ingredientId: string, batches: readonly Batch[] = state.batches) => batches.reduce((sum, batch) => batch.ingredientId === ingredientId ? sum + batch.count : sum, 0);
  const shelfOf = (ingredientId: string) => ingredients.find(({ id }) => id === ingredientId)!.shelfDays;
  /** The batches that will be past their date on `day`, by the bot's own note of when it bought them. */
  const pastDate = (day: number) => state.batches.filter(batch => {
    const shelfDays = shelfOf(batch.ingredientId);
    return !batch.emergency && shelfDays !== null && boughtOn.get(batch.id)! + shelfDays < day;
  });
  /** What will still be good tomorrow. */
  const keptUnits = (ingredientId: string) => unitsOf(ingredientId) - unitsOf(ingredientId, pastDate(state.day + 1));
  /** Buys, and notes the night of every new batch. */
  const buy = (lines: { ingredientId: typeof ingredients[number]['id']; count: number }[]) => {
    const before = state.batches.length;
    const costMinor = lines.reduce((sum, { ingredientId, count }) => sum + count * unitPrice(ingredientId, count, state.skills), 0);
    const tillBefore = till;
    send({ type: 'BUY_STOCK', supplierId: 'market', lines });
    check(tillBefore - till === costMinor, 'Wrong price of a basket');
    for (const batch of state.batches.slice(before)) boughtOn.set(batch.id, state.day);
  };

  /** The next of the day's preps, one dish at a time, before anything else; null when there is none left to make. */
  const prep = (): Command | null => {
    if (!strategy.preps || preppedOn === state.day || state.phase !== 'morning') return null;
    const cook = state.characters[0]!;
    if (cook.task || cook.walk || cook.carrying) return null;
    const chops = prepDishes(state).map(id => findDish(id)!);
    const room = state.items.includes('containers') ? PREP_PLACES - preparedPortions(state.preps) : 1;
    // Round expected demand up: a fraction of an order still needs a whole portion, the most wanted first.
    for (const dish of [...chops].sort((a, b) => usual(b.id) - usual(a.id))) {
      const kept = state.preps.reduce((sum, prep) => prep.dishId === dish.id ? sum + prep.costsMinor.length : sum, 0);
      for (let portions = Math.min(room, Math.ceil(usual(dish.id)) - kept); portions > 0; portions--) {
        if (!prepRejection(state, cook, dish.id, portions)) return { type: 'PREP', characterId: cook.id, dishId: dish.id, portions };
      }
    }
    preppedOn = state.day;
    return null;
  };

  /** What the player means to do next: the prep, the break, or else the most urgent move the hints know of. */
  const wanted = (): Command | null => {
    const cutting = prep();
    if (cutting) return cutting;
    const lev = state.characters[0]!;
    if (strategy.breaks && state.phase === 'service' && state.skills.includes(BREAK_ID) && state.breakTick === null
      && budgetLeftTicks(state) < TICKS_PER_GAME_HOUR && !lev.task && !lev.walk?.targetId && !lev.carrying
      && !Object.values(state.stations).some(pan => pan && !pan.food.byStaff)) return { type: 'TAKE_BREAK' };
    // «Відкрити» would not wait for a prep on the board, nor for its products on the way there.
    return state.phase === 'morning' && (lev.task?.portions || lev.carrying) ? null : nextMove(state, player.last());
  };

  /**
   * Every swap of a known dish, tried once, the dish the book shows ordered most first. One portion of
   * the stock goes into each, and what it cost is the day's waste.
   */
  const tryFamilyDishes = () => {
    const names = strategy.familyNames;
    if (!names || !state.skills.includes('J01') || state.day < (strategy.labFromDay ?? 1)) return;
    let left = strategy.labFromDay ? 2 : Infinity;
    const ordersOf = (dishId: string) => Object.values(state.book.totals).reduce((sum, type) => sum + (type.dishes[dishId] ?? 0), 0);
    const known = knownDishes(state);
    const untried = variants.filter(variant => !tried.has(variant.id) && known.some(dish => dish.id === variant.base))
      .sort((a, b) => ordersOf(b.base) - ordersOf(a.base));
    for (const variant of untried) {
      const recipe = findDish(variant.base)!.ingredients.map(id => id === variant.removes ? variant.adds : id);
      const missing = ingredients.filter(({ id }) => recipe.includes(id) && !unitsOf(id));
      if (missing.reduce((sum, { unitCostMinor }) => sum + unitCostMinor, 0) > state.cashMinor) continue;
      if (!left--) return;
      if (missing.length) buy(missing.map(({ id }) => ({ ingredientId: id, count: 1 })));
      const before = { units: ingredients.map(({ id }) => unitsOf(id)), worthMinor: stockValue(), quote: labQuote(state, variant.id) };
      send({ type: 'TRY_VARIANT', variantId: variant.id, sequence: state.lab.sequence });
      check(ingredients.every(({ id }, index) => unitsOf(id) === before.units[index]! - (recipe.includes(id) ? 1 : 0)), `A trial of ${variant.id} took the wrong stock`);
      const costMinor = before.worthMinor - stockValue();
      check(costMinor === before.quote && costMinor === state.lab.latest?.costMinor, `Wrong cost of a trial of ${variant.id}`);
      tried.add(variant.id);
      trialsMinor += costMinor;
      totals.trials += 1;
      // The result is on the screen now, and only a good one can be named.
      if (variant.quality === 'good') send({ type: 'NAME_VARIANT', sequence: state.lab.sequence, name: names[variant.id]! });
    }
  };

  /**
   * The family dishes, each in place of the one it was made from, and beside them the dishes that
   * most of the visits in the guest book were from guests who like. Until there is one, everything.
   */
  const byTheBook = (known: readonly Dish[]) => {
    const family = known.filter(dish => dish.base);
    if (!family.length) return known;
    const visitsLiking = (dish: Dish) => guestTypes.reduce((sum, { id }) =>
      dish.tags.some(tag => state.book.facts[`${id}:${tag}`]) ? sum + (state.book.visits[id] ?? 0) : sum, 0);
    const others = known.filter(dish => !dish.base && !family.some(({ base }) => base === dish.id))
      .sort((a, b) => visitsLiking(b) - visitsLiking(a));
    return [...family, ...others.slice(0, Math.max(0, AUTHOR_MENU - family.length))];
  };

  /** Skills, equipment, menu, prices, staff and stock, in that order. */
  const spendNight = () => {
    if (loanOffered(state)) send({ type: 'TAKE_LOAN' });
    else if (suppliesOffered(state)) send({ type: 'TAKE_SUPPLIES' });
    for (const id of strategy.skills) {
      const skill = findSkill(id)!;
      if (!state.skills.includes(id) && state.cashMinor >= (skill.costMinor ?? 0) + (skill.costMinor ? RESERVE_MINOR : 0)
        && skill.prerequisites.every(before => state.skills.includes(before)) && hasHappened(skill, state)
        && payersOf(skill).every(hero => state.growth[hero].sp >= skill.costSp)) send({ type: 'ALLOCATE_SKILL', skillId: id });
    }
    if (strategy.crew && (!strategy.allStaff || state.items.includes('containers'))) {
      const grown = !!strategy.project && finishedProjects(state).includes(strategy.project);
      // Two tables pay one wage at a human pace, not three: the kitchen is hired for the new rooms.
      for (const id of strategy.project && !grown ? strategy.crew.slice(0, 1) : [...strategy.crew, ...strategy.later ?? []]) {
        if (!state.skills.includes(findWorker(id)!.requires)) continue;
        const worker = state.staff.find(worker => worker.id === id);
        if (!worker) send({ type: 'HIRE_WORKER', workerId: id });
        else if (!worker.works && state.cashMinor >= RESERVE_MINOR) send({ type: 'SET_SHIFT', workerId: id, works: true });
      }
    }
    const project = strategy.project ? findProject(strategy.project)! : null;
    if (project && !builtFrom && state.cashMinor >= project.priceMinor + RESERVE_MINOR) send({ type: 'START_PROJECT', projectId: project.id });
    const next = strategy.items.map(id => items.find(item => item.id === id)!)
      .find(item => !state.items.includes(item.id) && (!item.requires || state.skills.includes(item.requires)));
    if (next && state.cashMinor >= next.priceMinor + RESERVE_MINOR) send({ type: 'BUY_ITEM', itemId: next.id });
    const lesson = strategy.teach?.find(id => !lessonRejection(state, id));
    if (lesson && state.cashMinor >= LESSON_MINOR + RESERVE_MINOR) send({ type: 'TEACH_DISH', dishId: lesson });
    const hired = state.staff.some(worker => worker.id === 'cook-1' && worker.works);
    const trained = !!strategy.teach && hired && strategy.teach.every(id => cookDishes(state).includes(id));
    tryFamilyDishes();
    const known = knownDishes(state).filter(dish => !trained || cookDishes(state).includes(dish.id));
    const menu = strategy.familyNames ? byTheBook(known) : known;
    send({ type: 'SET_MENU', dishIds: menu.map(dish => dish.id) });
    if (trained && strategy.shiftHours && state.shiftHours !== strategy.shiftHours && shiftAllowed(state, strategy.shiftHours)) send({ type: 'SET_SHIFT_HOURS', hours: strategy.shiftHours });
    // A day twice as long as the usual six hours may use twice as much.
    const most = Math.ceil(PORTIONS * Math.max(1, tomorrowHours() / 6) * (strategy.shiftHours ? LONG_DAY_STOCK : 1));
    mostPortions = Math.max(mostPortions, most);
    if (state.staff.some(worker => worker.id === 'assistant-1') && state.items.includes('containers') && menu.some(dish => dish.id === 'salad') && !state.assistantPrep) send({ type: 'SET_ASSISTANT_PREP', dishId: 'salad', count: 2 });
    for (const dish of menu) {
      const priceMinor = Math.round(dish.priceMinor * strategy.pricePercent / 10_000) * 100;
      if (state.prices[dish.id] !== priceMinor) send({ type: 'SET_PRICE', dishId: dish.id, priceMinor });
    }
    const needed = new Set(menu.flatMap(dish => dish.ingredients));
    // Food comes every night, so of what perishes it is enough to hold a usual day's use and one to
    // spare, and a couple for the dishes hardly anyone orders.
    const target = (id: string) => {
      if (shelfOf(id) === null || ordered.length === 1) return most;
      const wanted = menu.filter(dish => dish.ingredients.some(used => used === id)).reduce((sum, dish) => sum + expected(dish.id), 0);
      return Math.min(most, Math.max(LEAST, Math.ceil(wanted) + SPARE));
    };
    // Round by round, so that a short till still buys something of everything.
    const basket = new Map<typeof ingredients[number]['id'], number>();
    let left = state.cashMinor;
    for (let portion = 1; portion <= most; portion++) {
      for (const { id, unitCostMinor } of ingredients) {
        if (!needed.has(id) || portion > target(id) || keptUnits(id) + (basket.get(id) ?? 0) >= portion || unitCostMinor > left) continue;
        basket.set(id, (basket.get(id) ?? 0) + 1);
        left -= unitCostMinor;
      }
    }
    if (basket.size) buy([...basket].map(([ingredientId, count]) => ({ ingredientId, count })));
  };

  /** A bad night: the till goes on equipment and ingredients nobody can use yet, and no food for the menu. */
  const splurge = () => {
    for (const id of ['record-player', 'comfy-chairs', 'chalkboard', 'lamp', 'plant']) {
      if (!state.items.includes(id) && state.cashMinor >= items.find(item => item.id === id)!.priceMinor) send({ type: 'BUY_ITEM', itemId: id });
    }
    const onMenu = new Set(knownDishes(state).flatMap(dish => dish.ingredients));
    for (const { id, unitCostMinor } of [...ingredients].reverse()) {
      const count = Math.min(PORTIONS - keptUnits(id), Math.floor(state.cashMinor / unitCostMinor));
      if (!onMenu.has(id) && count > 0) buy([{ ingredientId: id, count }]);
    }
  };

  for (let day = 1; day <= days; day++) {
    check(state.day === day && state.phase === 'morning', `Cannot start day ${day}`);
    menus.push([...state.menu]);
    const morning = { tillMinor: state.cashMinor, stockMinor: stockValue() };
    const paidBefore = paidOrders.size;
    const onShift = state.staff.filter(worker => worker.works).map(worker => worker.id);
    if (onShift.length === 4) totals.fullStaffDays += 1;
    const longest = MORNING_TICKS + serviceTicks(state) + CLOSING_TICKS;
    const long = serviceTicks(state) > 10 * TICKS_PER_GAME_HOUR;
    const { levServed, cookServed, paidAfterStop } = totals;
    hours.push(serviceTicks(state) / TICKS_PER_GAME_HOUR);
    for (let ticks = 0; state.phase !== 'evening'; ticks++) {
      check(ticks <= longest, 'Deadlock');
      player.act(state, wanted(), send);
      const assistantCutting = state.staff.some(worker => worker.id === 'assistant-1' && worker.task?.operationId === 'chop' && worker.task.stage === 'working');
      const prepIds = assistantCutting ? new Set(state.preps.map(prep => prep.id)) : null;
      const events: StepEvent[] = [];
      check(step(state, pause, events), 'Time stopped');
      if (prepIds) totals.assistantPrepped += state.preps.filter(prep => !prepIds.has(prep.id)).length;
      // The evening's own entries are reckoned below, after what was paid on its last tick.
      record(events);
      meter.events(state, events);
      meter.tick(state);
      countWare();
      state = at?.(state) ?? state;
      countWare();
      if (day === restoreDay && !restoredAt && state.orders.some(order => findDish(order.dishId)!.base)) {
        const saved = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1, '2026-01-01T00:00:00.000Z'))));
        if (!saved.ok) fail(`The save does not load (${saved.reason})`);
        else state = saved.snapshot.state;
        restoredAt = state.tick;
        countWare();
      }
      if ((state.phase as GameState['phase']) !== 'evening' && state.tick % 100 === 0) audit();
    }
    check(!meter.stuck(), `${meter.stuck()}`);
    const left = stranded(state);
    check(!left.length, `Left behind: ${left.join(', ')}`);

    // The close of the day by the rules: upkeep, then the wage, then the loan.
    const paidToday = paidOrders.size - paidBefore;
    const dayRevenue = till - morning.tillMinor;
    // The finished rooms cost their own from the first day they are open.
    const upkeepMinor = Math.min(till, 10_000 + (state.skills.includes('J04') ? findSkill('J04')!.upkeepMinor! : 0) + (builtFrom && day > builtFrom.day + builtFrom.days ? builtFrom.upkeepMinor : 0));
    till -= upkeepMinor;
    let wageMinor = 0;
    const expectedWages = onShift.map(id => {
      const paid = Math.min(till, findWorker(id)!.wageMinor);
      till -= paid;
      wageMinor += paid;
      check(!wageDays.has(`${day}-${id}`), 'Two wages in a day');
      wageDays.add(`${day}-${id}`);
      return [id, paid];
    });
    if (loan?.owedMinor && day - loan.day >= 3) {
      const payment = Math.min(5_000, loan.owedMinor, Math.max(0, till - 20_000));
      till -= payment;
      loan.owedMinor -= payment;
      totals.repaidMinor += payment;
    }
    check(loan?.owedMinor === state.loan?.owedMinor, 'The debt does not add up');
    const wages = state.ledger.entries.filter(entry => entry.kind === 'wages');
    check(JSON.stringify(wages.map(entry => [entry.entityId, entry.amountMinor])) === JSON.stringify(expectedWages), 'Wrong wage entries');
    // Every ingredient used was either sold or written off, so the stock tells what food cost today.
    const foodMinor = morning.stockMinor - stockValue();
    // What expired overnight is this day's waste, though it left the stock before the morning count.
    const expiredMinor = state.tally.wasted.expired ?? 0;
    const resultMinor = dayRevenue - foodMinor - expiredMinor - upkeepMinor - wageMinor;
    ordered.push({});
    const report = dayReport(todayRecord(state));
    check(report.upkeepMinor === upkeepMinor, `Upkeep ${report.upkeepMinor}, expected ${upkeepMinor}`);
    check(report.revenueMinor === dayRevenue, `Revenue ${report.revenueMinor}, events ${dayRevenue}`);
    check(report.resultMinor === resultMinor, `Result ${report.resultMinor}, stock and till give ${resultMinor}`);
    check(report.tally.paid === paidToday && paidToday > 0, `Paid ${report.tally.paid}, events ${paidToday}`);
    if (resultMinor > 0) for (const hero of Object.values(xp)) hero.earned += 15;
    audit();

    daily.push({ resultMinor, upkeepMinor, wasteMinor: Object.values(report.tally.wasted).reduce((sum, amount) => sum + amount, 0), lost: Object.values(report.tally.lost).reduce((sum, count) => sum + count, 0), saveBytes: 0 });
    totals.arrived += report.tally.arrived;
    totals.paid += paidToday;
    totals.lost += Object.values(report.tally.lost).reduce((sum, count) => sum + count, 0);
    totals.revenueMinor += dayRevenue;
    totals.resultMinor += resultMinor;
    totals.wagesMinor += wageMinor;
    totals.upkeepMinor += upkeepMinor;
    totals.expiredMinor += expiredMinor;
    if (long) longDays.push({ levServed: totals.levServed - levServed, cookServed: totals.cookServed - cookServed, paidAfterStop: totals.paidAfterStop - paidAfterStop, resultMinor });

    // A recipe that opens tomorrow is worth 25 XP to Lev on the way into the night.
    xp['hero-1'].earned += 25 * dishes.filter(dish => dish.fromDay === day + 1).length;
    send({ type: 'GO_TO_NIGHT' });
    audit();
    trialsMinor = 0;
    if (splurgeNights.includes(day)) {
      splurge();
      // A purchase that leaves too little brings the loan card up at once, above every night tab.
      if (loanOffered(state) || suppliesOffered(state)) spendNight();
    } else spendNight();
    audit();
    const lost = [
      ...pastDate(day + 1).filter(batch => batch.count > 0 && batch.unitCostMinor > 0).map(batch => [batch.id, batch.count * batch.unitCostMinor]),
      ...state.preps.filter(prep => prep.lastDay < day + 1).map(prep => [prep.id, prepValue(prep)]),
    ];
    send({ type: 'START_NEXT_DAY' });
    const writtenOff = state.ledger.entries.filter(entry => entry.kind === 'waste');
    check(JSON.stringify(writtenOff.map(entry => [entry.entityId, entry.amountMinor])) === JSON.stringify(lost),
      'What expired and the waste differ');
    check((state.tally.wasted.expired ?? 0) === writtenOff.reduce((sum, entry) => sum + entry.amountMinor, 0), 'Expired waste is not in the tally');
    // The night's trials belong to the day that was closed, after its evening report.
    const closed = dayReport(state.history.at(-1)!);
    check((closed.tally.wasted.trial ?? 0) === trialsMinor && closed.wasteMinor === report.wasteMinor + trialsMinor
      && closed.resultMinor === resultMinor - trialsMinor, 'The history does not hold the trials');
    daily.at(-1)!.wasteMinor += trialsMinor;
    daily.at(-1)!.resultMinor -= trialsMinor;
    totals.resultMinor -= trialsMinor;
    totals.trialsMinor += trialsMinor;
    audit();
    check(state.batches.every(batch => batch.count > 0), 'Empty batches kept overnight');
    check(!pastDate(state.day).length, 'Food past its date kept overnight');
    daily.at(-1)!.saveBytes = new TextEncoder().encode(JSON.stringify(createSnapshot(state, 1, '2026-01-01T00:00:00.000Z'))).length;
  }

  if (days <= HISTORY_DAYS) check(state.history.reduce((sum, day) => sum + dayReport(day).resultMinor, 0) === totals.resultMinor, 'The kept days give another result');

  return {
    state, log, daily, longDays, menus, purchaseDays, skillDays, restoredAt, shifts: meter.result(),
    row: {
      strategy: strategy.name, seed, days, guests: totals.arrived, paid: totals.paid, lost: totals.lost,
      revenue: totals.revenueMinor / 100, result: totals.resultMinor / 100, upkeep: totals.upkeepMinor / 100, wages: totals.wagesMinor / 100, expired: totals.expiredMinor / 100, till: state.cashMinor / 100,
      cleared: totals.cleared, carried: totals.carried, washed: totals.washed, loans: totals.loans, supplies: totals.supplies, repaid: totals.repaidMinor / 100,
      levels: `${state.growth['hero-1'].level}/${state.growth['hero-2'].level}`,
      prepped: totals.prepped, prepDays: totals.prepDays, assistantPrepped: totals.assistantPrepped, fullStaffDays: totals.fullStaffDays,
      trials: totals.trials, trialsCost: totals.trialsMinor / 100, familySold: totals.familySold,
      longDays: longDays.length, paidAfterStop: totals.paidAfterStop, levServed: totals.levServed, cookServed: totals.cookServed,
    },
  };
}

/** First day that extra operating result since purchase covers its price, against the same seed. */
export function paybackDay(baseline: { daily: readonly { resultMinor: number }[] }, run: { daily: readonly { resultMinor: number }[]; purchaseDays: Record<string, number> }, itemId: string): number | null {
  const bought = run.purchaseDays[itemId];
  if (bought === undefined) return null;
  const price = (findProject(itemId) ?? items.find(item => item.id === itemId)!).priceMinor;
  let gain = 0;
  for (let index = bought; index < run.daily.length; index++) {
    gain += run.daily[index]!.resultMinor - baseline.daily[index]!.resultMinor;
    if (gain >= price) return index + 1;
  }
  return null;
}

/** Average the daily books before looking for payback. One seed alone can move it by weeks. */
export function meanRun(runs: ReturnType<typeof simulate>[]) {
  return {
    daily: runs[0]!.daily.map((day, i) => ({ ...day, resultMinor: runs.reduce((sum, run) => sum + run.daily[i]!.resultMinor, 0) / runs.length })),
    purchaseDays: Object.fromEntries(Object.keys(runs[0]!.purchaseDays).map(item => [item, Math.max(...runs.map(run => run.purchaseDays[item]!))])),
  };
}
