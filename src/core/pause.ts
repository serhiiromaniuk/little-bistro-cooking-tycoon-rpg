// Pause controller (TR §4.1). Session data only: never part of GameState or a save.

export type PauseReason = 'manual' | 'hidden' | 'blur' | 'portrait' | 'display-change' | 'unexpected-gap' | 'restored' | 'storage-error' | 'story' | 'bistro-view';

export interface PauseController {
  /** Signalled reasons that have not been cleared. */
  reasons: Set<PauseReason>;
  /** Resume latch: set by any reason and released only by a user resume. */
  latched: boolean;
}

/**
 * Ongoing conditions. Only their matching signal clears them; a resume cannot override them.
 * `storage-error` ends only when a retried save succeeds.
 */
const blockers: readonly PauseReason[] = ['hidden', 'blur', 'portrait', 'storage-error', 'story', 'bistro-view'];

export function createPauseController(): PauseController {
  return { reasons: new Set(), latched: false };
}

export function isPaused(pause: PauseController): boolean {
  return pause.latched;
}

/** Records a reason and latches the pause. A repeated signal changes nothing. */
export function addPauseReason(pause: PauseController, reason: PauseReason): boolean {
  if (pause.reasons.has(reason)) return false;
  pause.reasons.add(reason);
  pause.latched = true;
  return true;
}

/** Clears one reason. The game stays paused until the user resumes. */
export function clearPauseReason(pause: PauseController, reason: PauseReason): boolean {
  return pause.reasons.delete(reason);
}

/**
 * Call only for a user action. Rejected while a blocker is active; otherwise it also
 * drops the remaining one-off reasons (manual, display-change, unexpected-gap, restored).
 */
export function resume(pause: PauseController): boolean {
  if (!pause.latched || blockers.some((reason) => pause.reasons.has(reason))) return false;
  pause.reasons.clear();
  pause.latched = false;
  return true;
}
