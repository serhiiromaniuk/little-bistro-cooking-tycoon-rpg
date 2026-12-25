// The only path to the save slot (TR §4.2): one write at a time, in the order requested.
import type { GameState } from '../core/state.ts';
import type { SaveDatabase } from './save.ts';
import { createSnapshot, type SaveEnvelope } from './snapshot.ts';

type Waiter = { resolve: () => void; reject: (error: unknown) => void };
/** A snapshot not yet committed. Its revision is assigned when it is written. */
type Job = { snapshot: SaveEnvelope; critical: boolean; waiters: Waiter[] };

/**
 * Both save methods copy the state immediately. Their promise resolves once that state, or a
 * newer one, is committed. A failed write stops the queue: every waiting promise rejects,
 * nothing is discarded as a result, and retry() writes it. Later requests reject too until then.
 */
export function createSaveWriter(store: Pick<SaveDatabase, 'write'>, observedSnapshot: SaveEnvelope | null) {
  let observed = observedSnapshot === null ? null : structuredClone(observedSnapshot);
  let revision = observed?.saveRevision ?? 0;
  const queue: Job[] = [];
  let writing = false;
  let failure: { error: unknown } | null = null;
  let drains: Waiter[] = [];

  /** A promise for one of the lists of waiters, already rejected while the queue is stopped. */
  function wait(waiters: Waiter[]): Promise<void> {
    const promise = failure
      ? Promise.reject(failure.error)
      : new Promise<void>((resolve, reject) => { waiters.push({ resolve, reject }); });
    // An autosave may be fired and forgotten; whoever awaits the promise still gets the error.
    promise.catch(() => {});
    return promise;
  }

  async function pump(): Promise<void> {
    if (writing || failure) return;
    writing = true;
    while (queue.length > 0 && !failure) {
      const job = queue.shift()!;
      try {
        const committed = { ...job.snapshot, saveRevision: revision + 1 };
        await store.write(committed, observed);
        observed = committed;
        revision += 1;
        for (const waiter of job.waiters) waiter.resolve();
      } catch (error) {
        failure = { error };
        queue.unshift(job);
        for (const waiter of [...queue.flatMap((queued) => queued.waiters.splice(0)), ...drains]) waiter.reject(error);
        drains = [];
      }
    }
    writing = false;
    if (!failure) {
      for (const waiter of drains) waiter.resolve();
      drains = [];
    }
  }

  function save(state: GameState, critical: boolean): Promise<void> {
    const job: Job = { snapshot: createSnapshot(state, revision + 1), critical, waiters: [] };
    // Only the last queued job can be an autosave. A newer snapshot of either kind supersedes it.
    const last = queue.at(-1);
    if (last && !last.critical) job.waiters = queue.pop()!.waiters;
    queue.push(job);
    const committed = wait(job.waiters);
    void pump();
    return committed;
  }

  /** Resolves when nothing is left to write; rejects if a write fails first. */
  function drain(): Promise<void> {
    return !failure && !writing && queue.length === 0 ? Promise.resolve() : wait(drains);
  }

  return {
    /** A checkpoint that a newer request may replace while it waits. */
    autosave: (state: GameState) => save(state, false),
    /** A critical transaction: always written, in order. Show it as done only after this resolves. */
    commit: (state: GameState) => save(state, true),
    drain,
    error: () => failure?.error,
    /** The revision the next successful write takes. */
    nextRevision: () => revision + 1,
    /** Writes what a failure left queued, with the same revision, then resolves like drain(). */
    retry(): Promise<void> {
      failure = null;
      const drained = drain();
      void pump();
      return drained;
    },
  };
}

export type SaveWriter = ReturnType<typeof createSaveWriter>;
