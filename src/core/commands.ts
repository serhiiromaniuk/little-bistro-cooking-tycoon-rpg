import { addPauseReason, isPaused, resume, type PauseController } from './pause.ts';
import type { GameState, HeroId } from './state.ts';

export type Command =
  | { type: 'SELECT_CHARACTER'; characterId: string }
  | { type: 'PAUSE' }
  | { type: 'RESUME' };

export type DomainEvent =
  | { type: 'CHARACTER_SELECTED'; characterId: HeroId }
  | { type: 'PAUSED'; reason: 'manual' }
  | { type: 'RESUMED' };

export interface TickResult {
  changed: boolean;
  events: DomainEvent[];
}

export type CommandResult =
  | (TickResult & { accepted: true })
  | (TickResult & { accepted: false; reason: 'paused' | 'unknown-character' | 'resume-blocked' | 'not-paused' });

/** Applies a command atomically to the game and session pause controller. */
export function dispatch(state: GameState, pause: PauseController, command: Command): CommandResult {
  switch (command.type) {
    case 'SELECT_CHARACTER': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return { accepted: false, reason: 'unknown-character', changed: false, events: [] };
      if (state.activeCharacterId === character.id) return { accepted: true, changed: false, events: [] };
      state.activeCharacterId = character.id;
      return { accepted: true, changed: true, events: [{ type: 'CHARACTER_SELECTED', characterId: character.id }] };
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
