// Plain JSON data only (TR §3.1): no class instances, functions, timers or wall-clock values.

export type Phase = 'morning' | 'service' | 'closing' | 'evening' | 'night';

export type HeroId = 'hero-1' | 'hero-2';

export interface CharacterState {
  id: HeroId;
}

export interface GameState {
  /** Seed the run started from. */
  seed: number;
  /** Logical ticks of active time since the run started. */
  tick: number;
  day: number;
  phase: Phase;
  phaseStartTick: number;
  activeCharacterId: HeroId;
  characters: CharacterState[];
}

export function createGameState(seed: number): GameState {
  return {
    seed,
    tick: 0,
    day: 1,
    phase: 'morning',
    phaseStartTick: 0,
    activeCharacterId: 'hero-1',
    characters: [{ id: 'hero-1' }, { id: 'hero-2' }],
  };
}
