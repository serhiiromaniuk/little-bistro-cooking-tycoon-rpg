// Teaching the first service and telling the story (TR §3.3 «T19 story»). A hint is read off the
// state and never waited for: an event teaches its lesson however it came about, and a hint only ever
// names a move the core takes. A scene is read off the state too, and stops nothing.
import { allDishes, findDish } from '../content/dishes.ts';
import { dishOf } from './lab.ts';
import { heroRoles, RACK_ENTRY_ID } from '../content/heroes.ts';
import { money } from '../content/money.ts';
import { WEEK_DAYS, type Tally } from './day.ts';
import { daySums } from './ledger.ts';
import { criticColumn } from './reviews.ts';
import { MAX_LOYALTY } from './book.ts';
import { shiftOf } from './shift.ts';
import { districtOf } from './district.ts';
import { CONTAINERS_ID, goodOn } from './stock.ts';
import { BREAK_ID, breakLeftTicks, isSpent, shiftAllowed } from './shift.ts';
import { ingredients, type IngredientId } from '../content/ingredients.ts';
import { items } from '../content/items.ts';
import { projects } from '../content/projects.ts';
import { staff } from '../content/staff.ts';
import { findSkill, payersOf } from '../content/skills.ts';
import { findExplanation, findScene, lessons, type ExplanationId, type LessonId, type SceneId } from '../content/story.ts';
import type { Strip } from '../content/comics.ts';
import { fullPatience } from './guests.ts';
import { workingStoves } from './breakdowns.ts';
import { burnerOf, heatOf } from './heat.ts';
import { ownerOf } from './movement.ts';
import { cookWaits } from './staff.ts';
import { ASIDE_ID, DESK_ID, PASS_ID, kitchenMove, orderTickets, pickupFor, tablesFor, useRejection, openOrders } from './orders.ts';
import { assembleRejection, chopRejection, isPlated, nextStep, wareSpare } from './recipes.ts';
import { dirtyAt, sinkJob, takesFromRack, toWash, wareOf, WARE_KINDS, handsHoldWare } from './wares.ts';
import { PASS_PLACES, stoveSlots, type CharacterState, type GameState, type HeroId } from './state.ts';
import { unseenRecipes } from './newRecipes.ts';

export interface Story {
  /** Lessons learned or skipped, and scenes seen. */
  learned: (LessonId | ExplanationId | SceneId | Strip['id'])[];
  /** Sections that appeared later and have been opened, so they are not «Нове» any more. */
  opened: LaterSection[];
  hints: boolean;
}

/** The move that would teach a lesson now. */
export interface Hint {
  lessonId: LessonId;
  /** Null for «Відкрити» and for the night, which no hero does. */
  characterId: HeroId | null;
  /** The station; at night the item or the ingredient to buy, or the skill to learn. Null with a hero for «Викинути». */
  targetId: string | null;
  /** The work to assign at the station; null when a walk there is the whole order. */
  operationId: string | null;
}

export type StoryEvent = { type: 'HINT_SKIPPED'; lessonId: LessonId | ExplanationId } | { type: 'HINTS_SET'; on: boolean } | { type: 'SCENE_SEEN'; sceneId: SceneId } | { type: 'COMIC_SEEN'; id: Strip['id'] } | { type: 'SECTION_OPENED'; section: LaterSection | 'menu' };

export function startStory(): Story {
  return { learned: [], opened: [], hints: true };
}

type Move = Omit<Hint, 'lessonId'>;

const walk = (hero: CharacterState, targetId: string): Move => ({ characterId: hero.id, targetId, operationId: null });
const work = (hero: CharacterState, targetId: string, operationId: string): Move => ({ characterId: hero.id, targetId, operationId });

/** A hero on the way somewhere or at work is left to finish. */
const idle = (hero: CharacterState) => !hero.task && !hero.walk?.targetId && !handsHoldWare(hero);
/** Lev at rest is asked nothing. */
const cookOf = (state: GameState) => breakLeftTicks(state) ? null : heroOf(state, 'hero-1');

/** A station somebody is heading to or working at is already seen to. */
const free = (state: GameState, targetId: string) => !ownerOf(state, targetId);

const heroOf = (state: GameState, id: HeroId) => state.characters.find(hero => hero.id === id)!;

const buy = (targetId: string): Move => ({ characterId: null, targetId, operationId: null });

/** Fewer portions than this of a dish on the menu are worth a purchase (TUNE). */
const LOW_PORTIONS = 4;

/** The first ingredient the menu is running out of by tomorrow and the till can pay for, or undefined. */
function lowIngredient(state: GameState): IngredientId | undefined {
  const needed = allDishes.filter(dish => state.menu.includes(dish.id)).flatMap(dish => dish.ingredients);
  const kept = goodOn(state.batches, state.day + 1);
  return ingredients.find(({ id, unitCostMinor }) => needed.includes(id) && unitCostMinor <= state.cashMinor
    && kept.reduce((sum, batch) => batch.ingredientId === id ? sum + batch.count : sum, 0) < LOW_PORTIONS)?.id;
}

/** The way to the first order of a source, once the place its food goes to next is free. */
function fetchFrom(state: GameState, source: 'tea-corner' | 'fridge'): Move | null {
  const cook = cookOf(state);
  if (!cook || !idle(cook) || cook.carrying) return null;
  const pickup = pickupFor(state, cook, source);
  if (typeof pickup === 'string' || !free(state, pickup.stops[0]!)) return null;
  const next = findDish(pickup.order.dishId)!.steps[1];
  const blocked = next === 'heat' ? !workingStoves(state).some(slot => !state.stations[slot] && free(state, slot))
    : next === 'chop' ? !free(state, 'cutting-board')
    : (next === 'assemble' || next === 'mix') && !free(state, 'counter');
  return blocked ? null : work(cook, pickup.stops[0]!, 'take');
}

/** Whether the kitchen stands with a finished dish for the pass: Lev with one somebody waits for, or the cook, who throws nothing away. */
function kitchenBrings(state: GameState): boolean {
  const cook = cookOf(state);
  return (!!cook && idle(cook) && !!cook.carrying && isPlated(cook.carrying) && tablesFor(state, cook.carrying.dishId).length > 0)
    || cookWaits(state)?.for === 'pass';
}

const moves: Record<LessonId, (state: GameState) => Move | null> = {
  open: state => state.phase === 'morning' ? { characterId: null, targetId: null, operationId: null } : null,

  stock: state => {
    const ingredientId = state.phase === 'night' ? lowIngredient(state) : undefined;
    return ingredientId ? buy(ingredientId) : null;
  },

  // The board answers guests who found nothing left; otherwise the chairs keep them waiting longer.
  shop: state => {
    if (state.phase !== 'night') return null;
    const order = state.tally.lost.stockout ? ['chalkboard', 'comfy-chairs'] : ['comfy-chairs', 'chalkboard'];
    const itemId = order.find(id => !state.items.includes(id));
    const item = items.find(({ id }) => id === itemId);
    return item && item.priceMinor <= state.cashMinor ? buy(item.id) : null;
  },

  // The guest book is the daughter's recommended first perk (GDD §6).
  skill: state => {
    const book = findSkill('D01')!;
    return state.phase === 'night' && !state.skills.includes(book.id) && payersOf(book).every(hero => state.growth[hero].sp >= book.costSp) ? buy(book.id) : null;
  },

  order: state => {
    const daughter = heroOf(state, 'hero-2');
    const [guest] = state.guests.filter(g => g.phase === 'ordering' && free(state, g.tableId!)).sort((a, b) => a.patience - b.patience);
    return guest && idle(daughter) ? walk(daughter, guest.tableId!) : null;
  },

  // Food begun and in his hands goes on first; what waits on the shelf comes before anything new.
  load: state => {
    const cook = cookOf(state);
    if (!cook || !idle(cook)) return null;
    const slots = workingStoves(state).filter(slot => free(state, slot));
    const burnt = slots.find(slot => state.stations[slot] && heatOf(state.stations[slot], state.tick, state.skills, burnerOf(state, slot)).stage === 'burnt');
    if (!cook.carrying) {
      if (kitchenMove(state, ASIDE_ID)) return walk(cook, ASIDE_ID);
      // Nothing hot can be begun, by him or by the cook, until a burnt pan is emptied.
      return burnt && !cook.load && workingStoves(state).every(slot => state.stations[slot]) ? walk(cook, burnt) : null;
    }
    // A burnt pan is emptied first.
    const slot = slots.find(slot => !state.stations[slot]) ?? burnt;
    return nextStep(cook.carrying) === 'heat' && slot ? walk(cook, slot) : null;
  },

  tea: state => fetchFrom(state, 'tea-corner'),

  products: state => fetchFrom(state, 'fridge'),

  assemble: state => {
    const cook = cookOf(state);
    if (!cook) return null;
    const next = cook.carrying && nextStep(cook.carrying);
    return idle(cook) && free(state, 'counter') && (next === 'assemble' || next === 'mix') ? work(cook, 'counter', 'assemble') : null;
  },

  chop: state => {
    const cook = cookOf(state);
    if (!cook) return null;
    return idle(cook) && free(state, 'cutting-board') && !chopRejection(cook) ? work(cook, 'cutting-board', 'chop') : null;
  },

  take: state => {
    const cook = cookOf(state);
    if (!cook) return null;
    if (!idle(cook) || cook.load) return null;
    // Food that goes on next is swapped for the dish, when no other burner is free for it.
    if (cook.carrying && (nextStep(cook.carrying) !== 'heat' || workingStoves(state).some(slot => !state.stations[slot] && free(state, slot)))) return null;
    const at = (stage: 'ready' | 'overcooking') => stoveSlots(state.items).find(slot => {
      const pan = state.stations[slot];
      return pan && free(state, slot) && heatOf(pan, state.tick, state.skills, burnerOf(state, slot)).stage === stage;
    });
    // The pan that is already losing comes first.
    const due = at('overcooking') ?? at('ready');
    return due ? walk(cook, due) : null;
  },

  plate: state => {
    const cook = cookOf(state);
    if (!cook) return null;
    return free(state, 'counter') && idle(cook) && cook.carrying && nextStep(cook.carrying) === 'plate' && !assembleRejection(state, cook) ? work(cook, 'counter', 'assemble') : null;
  },

  pass: state => {
    const cook = cookOf(state);
    if (!cook) return null;
    return idle(cook) && cook.carrying && isPlated(cook.carrying) && free(state, PASS_ID) && !useRejection(state, cook, PASS_ID) ? walk(cook, PASS_ID) : null;
  },

  serve: state => {
    const waiting = state.orders.flatMap(order => {
      const guest = state.guests.find(g => g.id === order.guestId && g.phase === 'waiting-food');
      return guest ? [{ dishId: order.dishId, tableId: guest.tableId! }] : [];
    });
    const daughter = heroOf(state, 'hero-2');
    const held = idle(daughter) && daughter.carrying && isPlated(daughter.carrying) ? daughter.carrying.dishId : null;
    const table = waiting.find(({ dishId, tableId }) => dishId === held && free(state, tableId));
    if (table) return walk(daughter, table.tableId);
    const onPass = state.pass.some(food => waiting.some(order => order.dishId === food.dishId));
    return onPass && idle(daughter) && !daughter.carrying && free(state, PASS_ID) ? walk(daughter, PASS_ID) : null;
  },

  // Whoever wanted what Mira carries has gone: back on the pass it serves the next order of that dish.
  return: state => {
    const daughter = heroOf(state, 'hero-2');
    const held = idle(daughter) && daughter.carrying && isPlated(daughter.carrying) ? daughter.carrying.dishId : null;
    // The last place is for what the kitchen brings.
    if (kitchenBrings(state) && state.pass.length === PASS_PLACES - 1) return null;
    return held && !tablesFor(state, held).length && free(state, PASS_ID) && !useRejection(state, daughter, PASS_ID) ? walk(daughter, PASS_ID) : null;
  },

  // A full pass and food nobody waits for: only «Викинути» frees those hands.
  discard: state => {
    if (state.pass.length < PASS_PLACES) return null;
    const waited = (dishId: string) => tablesFor(state, dishId).length > 0;
    // What the hall can still serve off the pass makes room, unless the stuck one is who serves.
    const clears = state.pass.some(food => waited(food.dishId));
    const hero = state.characters.find(hero => (hero.id !== 'hero-1' || cookOf(state)) && idle(hero) && hero.carrying && isPlated(hero.carrying) && !waited(hero.carrying.dishId)
      && (heroRoles[hero.id].zone === 'dining' || !clears));
    if (hero) return { characterId: hero.id, targetId: null, operationId: null };
    // The kitchen has a dish to bring and nobody waits for any on the pass: Mira takes one from there to throw away.
    const daughter = heroOf(state, 'hero-2');
    return !clears && kitchenBrings(state) && idle(daughter) && !daughter.carrying && free(state, PASS_ID) ? walk(daughter, PASS_ID) : null;
  },

  pay: state => {
    const daughter = heroOf(state, 'hero-2');
    return state.guests.some(g => g.phase === 'paying') && idle(daughter) && free(state, DESK_ID) ? walk(daughter, DESK_ID) : null;
  },

  clear: state => {
    const daughter = heroOf(state, 'hero-2');
    const tableId = Object.keys(state.tableWares).find(id => state.tableWares[id] && free(state, id));
    return tableId && idle(daughter) && !daughter.carrying ? work(daughter, tableId, 'clear') : null;
  },

  rack: state => {
    const cook = cookOf(state);
    if (!cook || isSpent(state) || !idle(cook)) return null;
    // What waits at the sink or on the drainer comes before another trip.
    return !sinkJob(state, cook) && !cook.carrying && takesFromRack(state, cook) ? walk(cook, RACK_ENTRY_ID) : null;
  },

  // Said while he washes, and afterwards only of a job that was left.
  wash: state => {
    const cook = cookOf(state);
    if (!cook) return null;
    if (cook.task?.operationId === 'wash') return { characterId: null, targetId: null, operationId: null };
    if (!idle(cook)) return null;
    // Spent on the way to the sink, he can only give the ware back, for the help to wash.
    if (cook.load && isSpent(state)) return free(state, RACK_ENTRY_ID) && !useRejection(state, cook, RACK_ENTRY_ID) ? walk(cook, RACK_ENTRY_ID) : null;
    const job = sinkJob(state, cook);
    if (isSpent(state) && job !== 'stack') return null;
    // A tap on the sink also starts stacking, which is done at the drainer.
    return job && free(state, job === 'stack' ? 'drainer' : 'sink') ? work(cook, 'sink', 'wash') : null;
  },
};

/** What cannot wait comes first. Passing comes before serving, so the cook is shown the pass. */
const urgency: readonly LessonId[] = ['open', 'take', 'plate', 'pass', 'serve', 'return', 'discard', 'pay', 'order', 'load', 'tea', 'products', 'assemble', 'chop', 'clear', 'rack', 'wash'];
/** At night food comes before comfort, and what costs money before what costs SP. */
const nightUrgency: readonly LessonId[] = ['stock', 'shop', 'skill'];

/** The most urgent thing to do now that is not learned, or null. */
export function hintOf(state: GameState): Hint | null {
  if (!state.story.hints || state.phase === 'evening') return null;
  for (const lessonId of state.phase === 'night' ? nightUrgency : urgency) {
    if (state.story.learned.includes(lessonId)) continue;
    const move = moves[lessonId](state);
    if (move) return { lessonId, ...move };
  }
  return null;
}

/**
 * Where the next dirty piece is while the first order of a source waits for a clean one (rule 4):
 * the sink or the rack, which the hint mark points at. Null while Lev cannot go for it.
 */
export function wareHint(state: GameState): 'sink' | 'rack' | null {
  const cook = cookOf(state);
  if (!state.story.hints || !cook || cook.carrying || (state.phase !== 'service' && state.phase !== 'closing')) return null;
  const seen = new Set<boolean>();
  for (const { dishId } of openOrders(state)) {
    // Tea waits at the tea corner and food at «Продукти», each with a first order of its own.
    const tea = dishId === 'tea';
    if (seen.has(tea)) continue;
    seen.add(tea);
    const kind = wareOf(dishId);
    const stackable = sinkJob(state, cook) === 'stack' && (state.drainer[kind] || (state.dishwasher?.remaining === 0 && state.dishwasher[kind]));
    const at = wareSpare(state, dishId) ? null : isSpent(state) ? stackable ? 'sink' : null : dirtyAt(state, kind);
    if (at) return at;
  }
  return null;
}

/** Explanations wait for move hints and remain eligible until dismissed. */
export function explanationOf(state: GameState): ExplanationId | null {
  if (!state.story.hints || hintOf(state)) return null;
  const moments: [ExplanationId, boolean][] = [
    // Ahead of the rest of the night, so that it answers the choice just made.
    ['late-shift', state.phase === 'night' && state.shiftHours > 10],
    ['passive-work', state.characters.some(({ task }) => task?.stage === 'working' && task.mode === 'passive' && task.operationId !== 'warn' && task.operationId !== 'take')],
    ['patience', state.guests.some(guest => ['queue', 'ordering', 'waiting-food', 'paying'].includes(guest.phase)
      && guest.patience > 0 && guest.patience <= fullPatience(guest.type, state.day) / 2)],
    // From the morning, so that there is time to get ready.
    ['critic', (state.phase === 'morning' || state.phase === 'service' || state.phase === 'closing') && districtOf(state.seed, state.day).event?.id === 'critic'],
    ['regular', state.guests.some(guest => guest.type === 'regular' && (guest.phase === 'to-table' || guest.phase === 'ordering'))],
    ['freelancer', state.guests.some(guest => guest.type === 'freelancer' && guest.phase === 'eating')],
    ['expired', (state.tally.wasted.expired ?? 0) > 0],
    ['write-off', state.wroteOff && !state.skills.includes('F07')],
    ['prep-skill', state.skills.includes('F07') && !state.items.includes(CONTAINERS_ID)],
    ['containers', state.items.includes(CONTAINERS_ID)],
    ['board', state.items.includes('chalkboard') && (state.phase === 'morning' || state.phase === 'service' || state.phase === 'closing')],
    ['machine-burner', state.items.includes('second-burner')],
    ['machine-dishwasher', state.items.includes('dishwasher')],
    ['machine-queue', state.items.includes('e-queue')],
    ['queued-job', state.skills.includes('D11') && state.characters.some(hero => hero.id === 'hero-2' && !!hero.task)],
    ['cook-queue', state.skills.includes('F09') && state.characters.some(hero => hero.id === 'hero-1' && !!hero.task)],
    ['delay-warning', orderTickets(state).some(ticket => ticket.warning === 'offer')],
    ['pass-order', state.pass.length > 0],
    ['spent', isSpent(state)],
    ['break', state.skills.includes(BREAK_ID) && state.phase === 'service' && state.breakTick === null],
    ['early-close', state.skills.includes('D05') && state.phase === 'service'],
    ['helper', state.staff.some(({ id }) => id === 'helper-1')],
    ['cook', state.staff.some(({ id }) => id === 'cook-1')],
    ['prices', state.phase === 'night'],
    ['rating', state.phase === 'night'],
    ['shift-length', state.phase === 'night' && shiftAllowed(state, 8)],
    // Told once the first project is within reach, or already under way.
    ['works', state.phase === 'night' && (state.works !== null || projects.some(({ id, priceMinor }) => !state.built.includes(id) && priceMinor <= state.cashMinor))],
    // Once Lev has washed: nothing on screen asks for stacking, so it is only told.
    ['stacking', (state.phase === 'service' || state.phase === 'closing') && state.story.learned.includes('wash')],
  ];
  return moments.find(([id, due]) => due && !state.story.learned.includes(id))?.[0] ?? null;
}

const taughtBy: Readonly<Record<string, readonly LessonId[]>> = {
  BISTRO_OPENED: ['open'], ORDER_TAKEN: ['order'], DISH_LOADED: ['load'], DISH_CHOPPED: ['chop'], DISH_PREPPED: ['chop'], DISH_ASSEMBLED: ['assemble'], DISH_MIXED: ['assemble'],
  DISH_TAKEN: ['take'], DISH_PLATED: ['plate'], FOOD_PASSED: ['pass'], FOOD_SERVED: ['serve'], FOOD_DISCARDED: ['discard'], ORDER_PAID: ['pay'],
  WARE_TAKEN: ['rack'], STOCK_BOUGHT: ['stock'], ITEM_BOUGHT: ['shop'], SKILL_ALLOCATED: ['skill'],
};

/** What shows that a dish has been fetched from its source: the first thing done to it after that. */
const FIRST_WORK: readonly string[] = ['DISH_LOADED', 'DISH_CHOPPED', 'DISH_MIXED', 'DISH_ASSEMBLED', 'DISH_PLATED'];

function lessonsOf({ type, operationId, dishId, characterId }: { type: string; operationId?: string; dishId?: string; characterId?: string | null }): readonly LessonId[] {
  // Only what was carried out to the hall comes back to the pass by Mira's hands.
  if (type === 'FOOD_PASSED' && characterId === 'hero-2') return ['return'];
  if (type === 'TASK_COMPLETED') return operationId === 'wash' || operationId === 'clear' ? [operationId] : [];
  const source: LessonId[] = FIRST_WORK.includes(type) ? [dishId === 'tea' ? 'tea' : 'products'] : [];
  return [...source, ...taughtBy[type] ?? []];
}

/** What the player has done needs no hint, also while hints are off. */
export function learn(story: Story, events: readonly { type: string; operationId?: string; characterId?: string | null; dishId?: string }[]): void {
  for (const event of events) {
    // A guest who pays by themselves at the deadline of closing teaches nothing.
    if (event.type === 'ORDER_PAID' && event.characterId === null) continue;
    for (const lessonId of lessonsOf(event)) if (!story.learned.includes(lessonId)) story.learned.push(lessonId);
  }
}

export function skipHint(state: GameState, lessonId: string): StoryEvent[] | 'unknown-hint' {
  const lesson = lessons.find(({ id }) => id === lessonId) ?? findExplanation(lessonId);
  if (!lesson) return 'unknown-hint';
  if (state.story.learned.includes(lesson.id)) return [];
  state.story.learned.push(lesson.id);
  return [{ type: 'HINT_SKIPPED', lessonId: lesson.id }];
}

const morning = (day: number) => (state: GameState) => state.day === day && state.phase === 'morning';

/** Guests who could not have what they chose, or anything at all. */
const shortages = ({ missing, lost }: Tally) => Math.max(lost.stockout ?? 0, Object.values(missing).reduce((sum, count) => sum + count, 0));

/** The night's sections in the order of their row, which a choice of the evening opens. */
export const sectionRow = ['stock', 'shop', 'menu', 'staff', 'shift', 'build', 'decor', 'skills', 'book', 'lab'] as const;
export type NightTab = (typeof sectionRow)[number];
/** The sections that are not there from the first night. */
export type LaterSection = 'staff' | 'build' | 'book' | 'lab';
type SectionState = Pick<GameState, 'day' | 'phase' | 'skills' | 'reachedBuildMoney' | 'items' | 'lab'> & { story: Pick<Story, 'opened'>; newRecipes: Pick<GameState['newRecipes'], 'seen'> };

/** When each later section becomes usable (docs/Playtest1.md (a) 1, TUNE). */
const appears: Record<LaterSection, (state: SectionState) => boolean> = {
  staff: ({ skills }) => skills.includes('D11') || skills.includes('F10'),
  build: ({ reachedBuildMoney, day, phase }) => reachedBuildMoney || day > WEEK_DAYS || (day === WEEK_DAYS && (phase === 'evening' || phase === 'night')),
  book: ({ skills }) => skills.includes('D01'),
  lab: ({ skills }) => skills.includes('J01'),
};
export const isLaterSection = (id: unknown): id is LaterSection => typeof id === 'string' && Object.hasOwn(appears, id);

export interface Section { id: NightTab; isNew: boolean }

/** The open sections, and where a player who wants one of them is: «Герої» once it is hidden. */
export function sectionsOf(state: SectionState, wanted: NightTab = 'stock'): { sections: Section[]; focus: NightTab } {
  const sections = sectionRow.flatMap((id): Section[] => {
    if (!isLaterSection(id)) return [{ id, isNew: id === 'menu' && unseenRecipes(state).length > 0 }];
    return appears[id](state) ? [{ id, isNew: !state.story.opened.includes(id) }] : [];
  });
  return { sections, focus: sections.some(section => section.id === wanted) ? wanted : 'skills' };
}

export function openSection(state: GameState, id: string): StoryEvent[] | 'closed-section' {
  if (id === 'menu') {
    const unseen = unseenRecipes(state);
    state.newRecipes.seen.push(...unseen);
    return unseen.length ? [{ type: 'SECTION_OPENED', section: 'menu' }] : [];
  }
  if (!isLaterSection(id)) return [];
  if (!appears[id](state)) return 'closed-section';
  if (state.story.opened.includes(id)) return [];
  state.story.opened.push(id);
  return [{ type: 'SECTION_OPENED', section: id }];
}

export interface Choice {
  tab: NightTab;
  /** The skill whose details the choice opens. */
  skill?: string;
  label: string;
  /** What still stands in the way, if anything does. */
  note?: string;
}
export interface Advice {
  title: string;
  text: string;
  choices: Choice[];
}

function itemChoice(state: GameState, itemId: string): Choice {
  const item = items.find(({ id }) => id === itemId)!;
  const short = item.priceMinor - state.cashMinor;
  const skill = item.requires && !state.skills.includes(item.requires) ? findSkill(item.requires)! : null;
  return { tab: item.category ? 'decor' : 'shop', label: `${item.name} · ${money(item.priceMinor)}`,
    ...(skill ? { note: `спершу навичка «${skill.name}»` } : short > 0 ? { note: `ще бракує ${money(short)}` } : {}) };
}

/** The skill itself, or the first one still to learn on the way to it. */
function skillChoice(state: GameState, skillId: string): Choice {
  let skill = findSkill(skillId)!;
  for (let before; (before = skill.prerequisites.find(id => !state.skills.includes(id)));) skill = findSkill(before)!;
  const notes = [skill.id !== skillId && `крок до «${findSkill(skillId)!.name}»`,
    ...payersOf(skill).map(hero => state.growth[hero].sp < skill.costSp && `в ${heroRoles[hero].genitive} ще немає очка`)].filter(Boolean);
  return { tab: 'skills', label: `Навичка «${skill.name}»`, ...(notes.length ? { note: notes.join(' · ') } : {}) };
}

/** The next comfort for the room, or undefined when it has them all. */
function roomChoice(state: GameState): Choice | undefined {
  const id = ['comfy-chairs', 'plant', 'lamp', 'record-player'].find(id => !state.items.includes(id));
  return id ? itemChoice(state, id) : undefined;
}

/** The first helper, while nobody is hired. */
function helperChoice(state: GameState): Choice | undefined {
  const worker = staff[0]!;
  if (state.staff.some(({ id }) => id === worker.id)) return undefined;
  const label = `Найняти: ${worker.name} · ${money(worker.wageMinor)} за зміну`;
  // Without the skill the choice leads to it, never to a section that may be hidden.
  return state.skills.includes(worker.requires) ? { tab: 'staff', label }
    : { tab: 'skills', skill: worker.requires, label, note: `спершу навичка «${findSkill(worker.requires)!.name}»` };
}

const stockChoice: Choice = { tab: 'stock', label: 'Докупити продукти' };
const menuChoice: Choice = { tab: 'menu', label: 'Переглянути меню' };

/** The way to the dishwasher: its skills, then the machine; undefined once it stands. */
function dishwasherChoice(state: GameState): Choice | undefined {
  if (state.items.includes('dishwasher')) return undefined;
  return state.skills.includes('F14') ? itemChoice(state, 'dishwasher') : skillChoice(state, 'F14');
}

/** What each of Days 2–6 is about (GDD §11), told from what did happen; and what to do if it did not. */
const topics: Record<number, (state: GameState) => Advice> = {
  2: (state) => {
    const { full = 0, queue = 0, service = 0, food = 0 } = state.tally.lost;
    const lost = full + queue + service + food;
    return { title: 'Кілька гостей водночас',
      text: lost ? `Не дочекалися: ${lost}. Поки плита гріє сама, Лев може готувати наступне, а Міра — приймати замовлення.` : 'Усіх дочекалися. Коли гостей побільшає, стане в пригоді затишок і трохи більше терпіння.',
      choices: [roomChoice(state) ?? menuChoice, !state.skills.includes('D03') ? skillChoice(state, 'D03') : state.skills.includes('F01') ? stockChoice : skillChoice(state, 'F01')] };
  },
  3: (state) => {
    const missing = Object.entries(state.tally.missing).map(([id, count]) => `${dishOf(state.lab.book, id)!.name} ×${count}`).join(', ');
    const gone = state.tally.lost.stockout ?? 0;
    return { title: 'Чи вистачає продуктів',
      text: shortages(state.tally) ? `Бракувало продуктів${missing ? `: ${missing}` : ''}. Пішли без страви: ${gone}. Докупи запас на завтра.` : 'Продуктів вистачило на всіх. Перед ранком усе ж перевір, чого лишилося мало.',
      choices: [stockChoice, state.items.includes('chalkboard') ? menuChoice : itemChoice(state, 'chalkboard')] };
  },
  4: (state) => {
    const dirty = WARE_KINDS.reduce((sum, kind) => sum + toWash(state, kind), 0) + Object.values(state.tableWares).filter(Boolean).length;
    return { title: 'Посуд',
      text: dirty ? `Немитого посуду лишилося: ${dirty}. Без чистого страву не викласти: Міра прибирає столи, Лев миє.` : 'Увесь посуд чистий. Коли гостей побільшає, мийка забиратиме в Лева дедалі більше часу.',
      choices: [dishwasherChoice(state) ?? stockChoice, state.skills.includes('D11') ? stockChoice : skillChoice(state, 'D11')] };
  },
  5: (state) => {
    const waste = daySums(state.ledger).wasteMinor;
    const { burnt = 0, thrown = 0, unsold = 0, expired = 0 } = state.tally.wasted;
    const causes = [burnt && `пригоріло на ${money(burnt)}`, thrown && `викинуто на ${money(thrown)}`, unsold && `не продано на ${money(unsold)}`, expired && `прострочено на ${money(expired)}`].filter(Boolean).join(', ');
    // Expired stock is filed under its batch, which is no dish.
    const names = [...new Set(state.ledger.entries.filter(entry => entry.kind === 'waste').flatMap(entry => dishOf(state.lab.book, entry.entityId)?.name ?? []))].join(', ');
    const fix = burnt || thrown || unsold ? 'Готуй під замовлення й стеж за плитою.' : 'Купуй стільки, скільки продаси до кінця строку.';
    const served = Object.values(state.tally.served).reduce((sum, count) => sum + count, 0);
    return { title: 'Списання',
      text: waste ? `Списано ${money(waste)}: ${causes}.${names && ` Це ${names}.`} ${fix}` : `Нічого не списано. Сьогодні подано страв: ${served} — купуй приблизно стільки порцій, скільки продаєш.`,
      choices: [stockChoice, burnt && !state.skills.includes('F03') ? skillChoice(state, 'F03') : menuChoice] };
  },
  6: (state) => {
    const title = 'Домашні сніданки';
    if (state.items.includes('breakfast-book')) return { title, choices: [menuChoice, stockChoice],
      text: state.menu.includes('pancakes') ? 'Млинці вже в меню. Для них треба борошно, яйця, молоко й масло.' : 'Книга вже є. Додай млинці в меню й купи борошно, яйця, молоко та масло.' };
    return state.skills.includes('F05')
      ? { title, text: 'Лев згадав рецепти. Купи книгу «Домашні сніданки» — і в меню можна додати млинці.', choices: [itemChoice(state, 'breakfast-book'), menuChoice] }
      : { title, text: 'Навичка «Кулінарні спогади» відкриває книгу з млинцями. А поки меню можна змінити й без неї.', choices: [skillChoice(state, 'F05'), menuChoice] };
  },
  // The week ends on an investment: the first helper, the kitchen or the room.
  [WEEK_DAYS]: (state) => ({ title: 'У що вкласти далі',
    text: 'Перший помічник чи вкладення в кухню або зал? Обери одне — решта зачекає.',
    choices: [
      helperChoice(state),
      state.skills.includes('D11') && !state.items.includes('e-queue') ? itemChoice(state, 'e-queue') : undefined,
      state.items.includes('second-burner') ? dishwasherChoice(state) : itemChoice(state, 'second-burner'),
      roomChoice(state),
      { ...stockChoice, label: 'Просто докупити продукти' },
    ].filter(choice => choice !== undefined) }),
};

/** The talk of the evening report: what the day showed and where to go from it, or null. */
export function adviceOf(state: GameState): Advice | null {
  return state.phase === 'evening' ? topics[state.day]?.(state) ?? null : null;
}

/** Whether the moment of each scene is now. */
const moments: Record<SceneId, (state: GameState) => boolean> = {
  // The first money of the game, on whatever day it comes.
  'first-payment': state => (state.phase === 'service' || state.phase === 'closing') && state.tally.paid > 0 && state.history.every(day => !day.tally.paid),
  'second-morning': state => state.day === 2 && state.phase === 'morning',
  'third-morning': morning(3),
  'fourth-morning': morning(4),
  'fifth-morning': morning(5),
  'sixth-morning': morning(6),
  'seventh-morning': morning(7),
  // Before the other troubles, so that the week is what Day 7 ends on.
  'first-waste': state => state.phase !== 'morning' && daySums(state.ledger).wasteMinor > 0 && state.history.every(day => !day.wasteMinor),
  // Day 1 teaches the first order and is left in peace.
  'first-shortage': state => state.day > 1 && state.phase !== 'morning' && shortages(state.tally) > 0,
  'first-dirty': state => state.day > 1 && state.phase !== 'morning' && WARE_KINDS.some(kind => !state.wares[kind].clean && toWash(state, kind) > 0),
  'critic-praise': state => (state.phase === 'evening' || state.phase === 'night') && criticColumn(state.reviews)?.praised === true,
  'critic-blame': state => (state.phase === 'evening' || state.phase === 'night') && criticColumn(state.reviews)?.praised === false,
  'larger-hall': state => state.built.includes('larger-hall'),
  'terrace-open': state => state.built.includes('terrace'),
  'first-late-shift': state => (state.phase === 'service' || state.phase === 'closing' || state.phase === 'evening') && shiftOf(state) > 10,
  // J01 requires the guest book; match its delivered order to the actual payment, including staff service.
  'first-named-sale': state => state.book.orders.some(order => order.servedTick !== null && state.lab.book.some(({ variantId }) => variantId === order.dishId)
    && state.ledger.entries.some(entry => entry.kind === 'sale' && entry.entityId === order.id)),
  'first-joint-skill': state => state.skills.some(id => findSkill(id)?.owner === 'joint'),
  'marko-loyal': state => state.regular.loyalty === MAX_LOYALTY,

};

/** The scene to play now: its moment has come and it has not been seen. */
export function sceneOf(state: GameState): SceneId | null {
  return (Object.keys(moments) as SceneId[]).find(id => moments[id](state) && !state.story.learned.includes(id)) ?? null;
}

/** A scene counts as seen from the moment it is shown, so a reload never repeats it. */
export function seeScene(state: GameState, sceneId: string): StoryEvent[] | 'unknown-scene' {
  const scene = findScene(sceneId);
  if (!scene) return 'unknown-scene';
  if (state.story.learned.includes(scene.id)) return [];
  state.story.learned.push(scene.id);
  return [{ type: 'SCENE_SEEN', sceneId: scene.id }];
}

export function setHints(state: GameState, on: boolean): StoryEvent[] {
  if (state.story.hints === on) return [];
  state.story.hints = on;
  return [{ type: 'HINTS_SET', on }];
}

/** The first unclosed strip at its story moment. */
export function comicOf(state: GameState): Strip['id'] | null {
  const moments: [Strip['id'], boolean][] = [
    ['intro', state.day === 1 && state.phase === 'morning'],
    ['first-evening', state.day === 1 && state.phase === 'evening'],
    ['first-helper', state.staff.some(({ id }) => id === 'helper-1')],
    ['first-dish', state.lab.book.length > 0],
    ['first-week', state.day === WEEK_DAYS && state.phase === 'evening'],
    ['first-month', state.day === 30 && state.phase === 'evening'],
  ];
  return moments.find(([id, due]) => due && !state.story.learned.includes(id))?.[0] ?? null;
}

export function closeComic(state: GameState): StoryEvent[] {
  const id = comicOf(state);
  if (!id) return [];
  state.story.learned.push(id);
  return [{ type: 'COMIC_SEEN', id }];
}
