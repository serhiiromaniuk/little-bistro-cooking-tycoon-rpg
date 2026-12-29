// Work the core ends at once, shown on one person for a moment (RL (c)). Never saved; nothing waits for it.
import { isTimedPhase, type StepEvent } from '../core/clock';
import type { DomainEvent } from '../core/commands';
import { ASSEMBLE_ID, CHOP_ID, MIX_ID, TAKE_ID } from '../core/recipes';
import type { GameState } from '../core/state';

/** Work whose end leaves the food in empty hands, which hands nothing over. */
const MAKING: readonly string[] = [CHOP_ID, MIX_ID, ASSEMBLE_ID];

/** About half a second: one pass through a clip of six frames. */
export const CUE_TICKS = 6;

export interface Cue {
  /** What the person is seen doing, as in `workClips` of the scene. */
  operationId: string;
  /** The station they face; null when it is not known. */
  targetId: string | null;
  /** Ticks it has been shown. */
  age: number;
}

/** Call `note` after every tick and every command that changed something, with its events. */
export function createCues(state: GameState) {
  const taskKey = (task: { operationId: string; targetId: string } | null) => task && `${task.operationId}:${task.targetId}`;
  let stations = new Map<string, string>();
  const look = () => new Map([...state.characters, ...state.staff].map((person) => [person.id, {
    walking: !!person.walk,
    task: taskKey(person.task),
    // The helper has no events for his ware, so his hands tell of it. A hero's ware has its own.
    holds: !!person.carrying || ('xp' in person && !!person.load),
    makes: person.task?.stage === 'working' && MAKING.includes(person.task.operationId),
    /** Taking products has a clip of its own, from the first touch. */
    gathers: person.task?.stage === 'working' && person.task.operationId === TAKE_ID,
    /** A pan he has put on and watches. */
    watches: person.task?.operationId === 'heat' && person.task.stage === 'working',
    /** Where they are going or working, else where they last were. */
    at: person.walk?.targetId ?? person.task?.targetId ?? stations.get(person.id) ?? null,
  }]));
  let seen = look();
  const cues = new Map<string, { operationId: string; targetId: string | null; task: string | null; from: number }>();

  return {
    /** `order` is the walk just asked for: someone who already stands there has no walk to tell the station. */
    note(events: readonly (DomainEvent | StepEvent)[], order?: { characterId: string; targetId: string }) {
      stations = new Map([...seen].flatMap(([id, { at }]) => at ? [[id, at]] : []));
      if (order) stations.set(order.characterId, order.targetId);
      const now = look();
      const show = (id: string, operationId: string) => {
        const person = now.get(id);
        if (person) cues.set(id, { operationId, targetId: person.at, task: person.task, from: state.tick });
      };
      // A handoff is told by the hands; a cook may put a new dish straight into the pan.
      for (const [id, { holds, watches, gathers }] of now) {
        const before = seen.get(id);
        if (!before) continue;
        if (holds !== before.holds) { if (!before.makes && !gathers) show(id, holds ? 'take' : 'put'); }
        else if (watches && !before.watches) show(id, 'put');
      }
      for (const event of events) {
        if (event.type === 'GUEST_GREETED') show('hero-2', 'greeting');
        else if (event.type === 'ORDER_TAKEN' && event.characterId) show(event.characterId, 'order');
        else if (event.type === 'ORDER_PAID' && event.characterId) show(event.characterId, 'payment');
        // Lev may swap one dish for another at the stove, or throw a burnt one away, with no change to see.
        else if (event.type === 'DISH_LOADED' || event.type === 'WARE_PUT') show(event.characterId, 'put');
        else if (event.type === 'WARE_TAKEN' || event.type === 'DISH_TAKEN' || event.type === 'DISH_DISCARDED') show(event.characterId, 'take');
        // `FOOD_SERVED` names Mira also when the waiter carried the dish, so the hands and this tell them apart.
        else if (event.type === 'WORKER_DONE') show(event.workerId, event.operationId === 'cook' ? 'pass' : event.operationId);
      }
      for (const [id, cue] of cues) {
        const person = now.get(id);
        if (!person || person.walking || (person.task && person.task !== cue.task) || !isTimedPhase(state.phase)) cues.delete(id);
      }
      seen = now;
    },
    of(id: string): Cue | null {
      const cue = cues.get(id);
      const age = cue ? state.tick - cue.from : CUE_TICKS;
      return cue && age < CUE_TICKS ? { operationId: cue.operationId, targetId: cue.targetId, age } : null;
    },
  };
}
