// Teaching the first service and telling the story (TR §3.3 «T19 story»). A hint is read off the
// state and never waited for: an event teaches its lesson however it came about, and a hint only ever
// names a move the core takes. A scene is read off the state too, and stops nothing.
import { dishes } from '../content/dishes.ts';
import { ingredients, type IngredientId } from '../content/ingredients.ts';
import { items } from '../content/items.ts';
import { findSkill } from '../content/skills.ts';
import { findScene, lessons, type LessonId, type SceneId } from '../content/story.ts';
import { heatOf, stoveRejection } from './heat.ts';
import { ownerOf } from './movement.ts';
import { DESK_ID, PASS_ID, useRejection } from './orders.ts';
import { assembleRejection, chopRejection, isPlated, nextStep } from './recipes.ts';
import { hasDirtyWare } from './wares.ts';
import { stoveSlots, type CharacterState, type GameState, type HeroId } from './state.ts';

export interface Story {
  /** Lessons learned or skipped, and scenes seen. */
  learned: (LessonId | SceneId)[];
  hints: boolean;
}

/** The move that would teach a lesson now. */
export interface Hint {
  lessonId: LessonId;
  /** Null for «Відкрити» and for the night, which no hero does. */
  characterId: HeroId | null;
  /** The station; at night the item or the ingredient to buy, or the skill to learn. */
  targetId: string | null;
  /** The work to assign at the station; null when a walk there is the whole order. */
  operationId: string | null;
}

export type StoryEvent = { type: 'HINT_SKIPPED'; lessonId: LessonId } | { type: 'HINTS_SET'; on: boolean } | { type: 'SCENE_SEEN'; sceneId: SceneId };

export function startStory(): Story {
  return { learned: [], hints: true };
}

type Move = Omit<Hint, 'lessonId'>;

const walk = (hero: CharacterState, targetId: string): Move => ({ characterId: hero.id, targetId, operationId: null });
const work = (hero: CharacterState, targetId: string, operationId: string): Move => ({ characterId: hero.id, targetId, operationId });

/** A hero on the way somewhere or at work is left to finish. */
const idle = (hero: CharacterState) => !hero.task && !hero.walk?.targetId;

/** A station somebody is heading to or working at is already seen to. */
const free = (state: GameState, targetId: string) => !ownerOf(state, targetId);

const heroOf = (state: GameState, id: HeroId) => state.characters.find(hero => hero.id === id)!;

const buy = (targetId: string): Move => ({ characterId: null, targetId, operationId: null });

/** Fewer portions than this of a dish on the menu are worth a purchase (TUNE). */
const LOW_PORTIONS = 4;

/** The first ingredient the menu is running out of and the till can pay for, or undefined. */
function lowIngredient(state: GameState): IngredientId | undefined {
  const needed = dishes.filter(dish => state.menu.includes(dish.id)).flatMap(dish => dish.ingredients);
  return ingredients.find(({ id, unitCostMinor }) => needed.includes(id) && unitCostMinor <= state.cashMinor
    && state.batches.reduce((sum, batch) => batch.ingredientId === id ? sum + batch.count : sum, 0) < LOW_PORTIONS)?.id;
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
    return state.phase === 'night' && !state.skills.includes(book.id) && state.growth[book.owner].sp >= book.costSp ? buy(book.id) : null;
  },

  order: state => {
    const daughter = heroOf(state, 'hero-2');
    const [guest] = state.guests.filter(g => g.phase === 'ordering' && free(state, g.tableId!)).sort((a, b) => a.patience - b.patience);
    return guest && idle(daughter) ? walk(daughter, guest.tableId!) : null;
  },

  load: state => {
    const cook = heroOf(state, 'hero-1');
    if (!idle(cook)) return null;
    const empty = stoveSlots(state.items).find(slot => !state.stations[slot] && free(state, slot));
    // Food begun and in his hands goes on first: to the counter if it is still to be assembled.
    if (cook.carrying) {
      const next = nextStep(cook.carrying);
      if (next === 'assemble' || next === 'mix') return free(state, 'counter') ? work(cook, 'counter', 'assemble') : null;
      return next === 'heat' && empty ? walk(cook, empty) : null;
    }
    if (empty && !stoveRejection(state, cook, empty)) return walk(cook, empty);
    return free(state, 'counter') && !assembleRejection(state, cook) ? work(cook, 'counter', 'assemble') : null;
  },

  chop: state => {
    const cook = heroOf(state, 'hero-1');
    return idle(cook) && free(state, 'cutting-board') && !chopRejection(state, cook) ? work(cook, 'cutting-board', 'chop') : null;
  },

  take: state => {
    const cook = heroOf(state, 'hero-1');
    if (!idle(cook) || cook.carrying) return null;
    const at = (stage: 'ready' | 'overcooking') => stoveSlots(state.items).find(slot => {
      const pan = state.stations[slot];
      return pan && free(state, slot) && heatOf(pan, state.tick, state.skills).stage === stage;
    });
    // The pan that is already losing comes first.
    const due = at('overcooking') ?? at('ready');
    return due ? walk(cook, due) : null;
  },

  plate: state => {
    const cook = heroOf(state, 'hero-1');
    return free(state, 'counter') && idle(cook) && cook.carrying && nextStep(cook.carrying) === 'plate' && !assembleRejection(state, cook) ? work(cook, 'counter', 'assemble') : null;
  },

  pass: state => {
    const cook = heroOf(state, 'hero-1');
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

  pay: state => {
    const daughter = heroOf(state, 'hero-2');
    return state.guests.some(g => g.phase === 'paying') && idle(daughter) && free(state, DESK_ID) ? walk(daughter, DESK_ID) : null;
  },

  clear: state => {
    const daughter = heroOf(state, 'hero-2');
    const tableId = Object.keys(state.tableWares).find(id => state.tableWares[id] && free(state, id));
    return tableId && idle(daughter) ? work(daughter, tableId, 'clear') : null;
  },

  wash: state => {
    const cook = heroOf(state, 'hero-1');
    return hasDirtyWare(state) && idle(cook) && free(state, 'sink') ? work(cook, 'sink', 'wash') : null;
  },
};

/** What cannot wait comes first. Passing comes before serving, so the cook is shown the pass. */
const urgency: readonly LessonId[] = ['open', 'take', 'plate', 'pass', 'serve', 'pay', 'order', 'load', 'chop', 'clear', 'wash'];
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

const taughtBy: Readonly<Record<string, LessonId>> = {
  BISTRO_OPENED: 'open', ORDER_TAKEN: 'order', DISH_LOADED: 'load', DISH_CHOPPED: 'chop', DISH_TAKEN: 'take', DISH_PLATED: 'plate',
  FOOD_PASSED: 'pass', FOOD_SERVED: 'serve', ORDER_PAID: 'pay', STOCK_BOUGHT: 'stock', ITEM_BOUGHT: 'shop', SKILL_ALLOCATED: 'skill',
};

/** What the player has done needs no hint, also while hints are off. */
export function learn(story: Story, events: readonly { type: string; operationId?: string; characterId?: string | null }[]): void {
  for (const { type, operationId, characterId } of events) {
    // A guest who pays by themselves at the deadline of closing teaches nothing.
    if (type === 'ORDER_PAID' && characterId === null) continue;
    const lessonId = type !== 'TASK_COMPLETED' ? taughtBy[type] : operationId === 'wash' || operationId === 'clear' ? operationId : undefined;
    if (lessonId && !story.learned.includes(lessonId)) story.learned.push(lessonId);
  }
}

export function skipHint(state: GameState, lessonId: string): StoryEvent[] | 'unknown-hint' {
  const lesson = lessons.find(({ id }) => id === lessonId);
  if (!lesson) return 'unknown-hint';
  if (state.story.learned.includes(lesson.id)) return [];
  state.story.learned.push(lesson.id);
  return [{ type: 'HINT_SKIPPED', lessonId: lesson.id }];
}

/** Whether the moment of each scene is now. */
const moments: Record<SceneId, (state: GameState) => boolean> = {
  'first-morning': state => state.day === 1 && state.phase === 'morning',
  // The first money of the game, on whatever day it comes.
  'first-payment': state => (state.phase === 'service' || state.phase === 'closing') && state.tally.paid > 0 && state.history.every(day => !day.tally.paid),
  'first-evening': state => state.day === 1 && state.phase === 'evening',
  'second-morning': state => state.day === 2 && state.phase === 'morning',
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
