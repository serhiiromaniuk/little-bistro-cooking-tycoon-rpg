// Teaching the first service (TR §3.3 «T19 story»). A hint is read off the state and never waited for:
// an event teaches its lesson however it came about, and a hint only ever names a move the core takes.
import { lessons, type LessonId } from '../content/story.ts';
import { heatOf, STOVE_ID, stoveRejection } from './heat.ts';
import { ownerOf } from './movement.ts';
import { DESK_ID, PASS_ID, useRejection } from './orders.ts';
import { assembleRejection, isPlated, nextStep } from './recipes.ts';
import { hasDirtyWare } from './wares.ts';
import type { CharacterState, GameState, HeroId } from './state.ts';

export interface Story {
  /** Lessons learned or skipped. */
  learned: LessonId[];
  hints: boolean;
}

/** The move that would teach a lesson now. */
export interface Hint {
  lessonId: LessonId;
  /** Null for «Відкрити», which no hero does. */
  characterId: HeroId | null;
  targetId: string | null;
  /** The work to assign at the station; null when a walk there is the whole order. */
  operationId: string | null;
}

export type StoryEvent = { type: 'HINT_SKIPPED'; lessonId: LessonId } | { type: 'HINTS_SET'; on: boolean };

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

const moves: Record<LessonId, (state: GameState) => Move | null> = {
  open: state => state.phase === 'morning' ? { characterId: null, targetId: null, operationId: null } : null,

  order: state => {
    const daughter = heroOf(state, 'hero-2');
    const [guest] = state.guests.filter(g => g.phase === 'ordering' && free(state, g.tableId!)).sort((a, b) => a.patience - b.patience);
    return guest && idle(daughter) ? walk(daughter, guest.tableId!) : null;
  },

  load: state => {
    if (!state.stations.stove && free(state, STOVE_ID)) {
      // Assembled food in somebody's hands goes on first; the father starts the rest.
      const holder = state.characters.find(hero => idle(hero) && hero.carrying && nextStep(hero.carrying) === 'heat');
      if (holder) return walk(holder, STOVE_ID);
    }
    const cook = heroOf(state, 'hero-1');
    if (!idle(cook) || cook.carrying) return null;
    if (!state.stations.stove && free(state, STOVE_ID) && !stoveRejection(state, cook)) return walk(cook, STOVE_ID);
    return free(state, 'counter') && !assembleRejection(state, cook) ? work(cook, 'counter', 'assemble') : null;
  },

  take: state => {
    const pan = state.stations.stove, cook = heroOf(state, 'hero-1');
    if (!pan || !idle(cook) || cook.carrying || !free(state, STOVE_ID)) return null;
    const { stage } = heatOf(pan, state.tick);
    return stage === 'ready' || stage === 'overcooking' ? walk(cook, STOVE_ID) : null;
  },

  plate: state => {
    if (!free(state, 'counter')) return null;
    const holder = state.characters.find(hero => idle(hero) && hero.carrying && nextStep(hero.carrying) === 'plate' && !assembleRejection(state, hero));
    return holder ? work(holder, 'counter', 'assemble') : null;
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
    for (const { dishId, tableId } of waiting) {
      const holder = state.characters.find(hero => idle(hero) && hero.carrying?.dishId === dishId && isPlated(hero.carrying));
      if (holder && free(state, tableId)) return walk(holder, tableId);
    }
    const daughter = heroOf(state, 'hero-2');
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
const urgency: readonly LessonId[] = ['open', 'take', 'plate', 'pass', 'serve', 'pay', 'order', 'load', 'clear', 'wash'];

/** The most urgent thing to do now that is not learned, or null. */
export function hintOf(state: GameState): Hint | null {
  if (!state.story.hints || state.phase === 'evening' || state.phase === 'night') return null;
  for (const lessonId of urgency) {
    if (state.story.learned.includes(lessonId)) continue;
    const move = moves[lessonId](state);
    if (move) return { lessonId, ...move };
  }
  return null;
}

const taughtBy: Readonly<Record<string, LessonId>> = {
  BISTRO_OPENED: 'open', ORDER_TAKEN: 'order', DISH_LOADED: 'load', DISH_TAKEN: 'take', DISH_PLATED: 'plate',
  FOOD_PASSED: 'pass', FOOD_SERVED: 'serve', ORDER_PAID: 'pay',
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

export function setHints(state: GameState, on: boolean): StoryEvent[] {
  if (state.story.hints === on) return [];
  state.story.hints = on;
  return [{ type: 'HINTS_SET', on }];
}
