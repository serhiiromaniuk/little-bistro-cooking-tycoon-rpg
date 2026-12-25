import { isTimedPhase } from './clock.ts';
import { cancelWalk, orderWalk, type WalkRejection } from './movement.ts';
import { addPauseReason, isPaused, resume, type PauseController } from './pause.ts';
import type { GameState, HeroId, View } from './state.ts';

export type Command =
  | { type: 'SELECT_CHARACTER'; characterId: string }
  | { type: 'TOGGLE_OVERVIEW' }
  | { type: 'WALK'; characterId: string; targetId: string }
  | { type: 'CANCEL_WALK'; characterId: string }
  | { type: 'PAUSE' }
  | { type: 'RESUME' };

export type DomainEvent =
  | { type: 'CHARACTER_SELECTED'; characterId: HeroId }
  | { type: 'VIEW_CHANGED'; view: View }
  | { type: 'WALK_ORDERED'; characterId: HeroId; targetId: string }
  | { type: 'WALK_CANCELLED'; characterId: HeroId; targetId: string }
  | { type: 'PAUSED'; reason: 'manual' }
  | { type: 'RESUMED' };

export interface TickResult {
  changed: boolean;
  events: DomainEvent[];
}

export type CommandResult =
  | (TickResult & { accepted: true })
  | (TickResult & { accepted: false; reason: RejectionReason });

export type RejectionReason =
  | 'paused' | 'wrong-phase' | 'unknown-character' | 'not-walking' | 'resume-blocked' | 'not-paused' | WalkRejection;

/** Applies a command atomically to the game and session pause controller. */
export function dispatch(state: GameState, pause: PauseController, command: Command): CommandResult {
  switch (command.type) {
    case 'SELECT_CHARACTER': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return { accepted: false, reason: 'unknown-character', changed: false, events: [] };
      const events: DomainEvent[] = [];
      if (state.activeCharacterId !== character.id) {
        state.activeCharacterId = character.id;
        events.push({ type: 'CHARACTER_SELECTED', characterId: character.id });
      }
      // Any portrait tap returns to focus, also on the hero who is already active.
      if (state.view !== 'focus') {
        state.view = 'focus';
        events.push({ type: 'VIEW_CHANGED', view: state.view });
      }
      return { accepted: true, changed: events.length > 0, events };
    }
    case 'TOGGLE_OVERVIEW': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      state.view = state.view === 'overview' ? 'focus' : 'overview';
      return { accepted: true, changed: true, events: [{ type: 'VIEW_CHANGED', view: state.view }] };
    }
    case 'WALK': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      // A walk ordered while ticks are frozen would hold its target without ever arriving.
      if (!isTimedPhase(state.phase)) return { accepted: false, reason: 'wrong-phase', changed: false, events: [] };
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return { accepted: false, reason: 'unknown-character', changed: false, events: [] };
      const changed = orderWalk(state, character, command.targetId);
      if (typeof changed === 'string') return { accepted: false, reason: changed, changed: false, events: [] };
      return { accepted: true, changed, events: changed ? [{ type: 'WALK_ORDERED', characterId: character.id, targetId: command.targetId }] : [] };
    }
    case 'CANCEL_WALK': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return { accepted: false, reason: 'unknown-character', changed: false, events: [] };
      const targetId = cancelWalk(character);
      if (targetId === null) return { accepted: false, reason: 'not-walking', changed: false, events: [] };
      return { accepted: true, changed: true, events: [{ type: 'WALK_CANCELLED', characterId: character.id, targetId }] };
    }
    case 'PAUSE': {
      const changed = addPauseReason(pause, 'manual');
      return { accepted: true, changed, events: changed ? [{ type: 'PAUSED', reason: 'manual' }] : [] };
    }
    case 'RESUME': {
      if (!isPaused(pause)) return { accepted: false, reason: 'not-paused', changed: false, events: [] };
      if (!resume(pause)) return { accepted: false, reason: 'resume-blocked', changed: false, events: [] };
      return { accepted: true, changed: true, events: [{ type: 'RESUMED' }] };
    }
  }
}
