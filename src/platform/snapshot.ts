// Versioned save envelope (TR §4.2). Stored or imported data is unknown until readSnapshot accepts it.
import type { GameState, HeroId, Phase } from '../core/state.ts';

export const SCHEMA_VERSION = 1;
export const CONTENT_VERSION = 1;

export interface SaveEnvelope {
  schemaVersion: typeof SCHEMA_VERSION;
  contentVersion: typeof CONTENT_VERSION;
  /** Number of this write, starting at 1; 0 is left for an empty slot. */
  saveRevision: number;
  /** ISO 8601 wall-clock date for the UI only; never used as game time. */
  savedAt: string;
  state: GameState;
}

export type SnapshotResult =
  | { ok: true; snapshot: SaveEnvelope }
  | { ok: false; reason: 'corrupt' | 'unsupported-version' };

/** Copies the state, so later ticks cannot change a snapshot that is waiting to be written. */
export function createSnapshot(state: GameState, saveRevision: number, savedAt = new Date().toISOString()): SaveEnvelope {
  return { schemaVersion: SCHEMA_VERSION, contentVersion: CONTENT_VERSION, saveRevision, savedAt, state: structuredClone(state) };
}

/** Longest each phase lasts in ticks (TR §3.2); 18,000 is a 15 hour shift. Evening and night never tick. */
const maxPhaseTicks: Record<Phase, number> = { morning: 600, service: 18_000, closing: 600, evening: 0, night: 0 };
const heroIds: readonly HeroId[] = ['hero-1', 'hero-2'];

/** An object with exactly these fields. An unknown field means the schema version is wrong or the data is damaged. */
function isRecord<K extends string>(value: unknown, keys: readonly K[]): value is Record<K, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isInteger(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isPhase(value: unknown): value is Phase {
  return typeof value === 'string' && Object.hasOwn(maxPhaseTicks, value);
}

function isHeroId(value: unknown): value is HeroId {
  return heroIds.some((id) => id === value);
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString() === value;
}

/** Returns a new GameState built from valid data, or null. */
function readState(value: unknown): GameState | null {
  if (!isRecord(value, ['seed', 'rngState', 'tick', 'day', 'phase', 'phaseStartTick', 'activeCharacterId', 'characters'])) return null;
  const { seed, rngState, tick, day, phase, phaseStartTick, activeCharacterId, characters } = value;
  if (!isInteger(seed, 0, 0xffff_ffff) || !isInteger(rngState, 0, 0xffff_ffff)) return null;
  if (!isInteger(tick, 0) || !isInteger(day, 1)) return null;
  if (!isPhase(phase) || !isInteger(phaseStartTick, 0, tick) || tick - phaseStartTick > maxPhaseTicks[phase]) return null;
  // Two entries that include both hero IDs cannot hold a duplicate or a stranger.
  if (!Array.isArray(characters) || characters.length !== heroIds.length) return null;
  if (!heroIds.every((id) => characters.some((character) => isRecord(character, ['id']) && character.id === id))) return null;
  if (!isHeroId(activeCharacterId)) return null;
  return {
    seed,
    rngState,
    tick,
    day,
    phase,
    phaseStartTick,
    activeCharacterId,
    characters: characters.map(({ id }: { id: HeroId }) => ({ id })),
  };
}

/**
 * Validates data read from storage or an import. The input is never changed, and an accepted
 * snapshot shares no objects with it. Versions are checked first, because another version may
 * have other fields.
 */
export function readSnapshot(data: unknown): SnapshotResult {
  const corrupt: SnapshotResult = { ok: false, reason: 'corrupt' };
  const unsupported: SnapshotResult = { ok: false, reason: 'unsupported-version' };
  if (typeof data !== 'object' || data === null) return corrupt;
  const { schemaVersion, contentVersion } = data as Partial<Record<'schemaVersion' | 'contentVersion', unknown>>;
  if (!isInteger(schemaVersion, 1)) return corrupt;
  if (schemaVersion !== SCHEMA_VERSION) return unsupported;
  if (!isInteger(contentVersion, 1)) return corrupt;
  if (contentVersion !== CONTENT_VERSION) return unsupported;
  if (!isRecord(data, ['schemaVersion', 'contentVersion', 'saveRevision', 'savedAt', 'state'])) return corrupt;
  const { saveRevision, savedAt } = data;
  const state = readState(data.state);
  if (!isInteger(saveRevision, 1) || !isIsoDate(savedAt) || !state) return corrupt;
  return { ok: true, snapshot: { schemaVersion, contentVersion, saveRevision, savedAt, state } };
}
