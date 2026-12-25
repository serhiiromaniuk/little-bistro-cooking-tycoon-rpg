import type { GameState } from '../core/state';
import type { SaveWriter } from '../platform/writer';

const INTERVAL_TICKS = 20;
type CheckpointWriter = Pick<SaveWriter, 'autosave' | 'commit' | 'drain'>;

/**
 * The writer captures state synchronously, including when a write is already pending.
 * `failed` is called for every checkpoint that could not be written.
 */
export function createCheckpoints(state: GameState, writer: CheckpointWriter, failed: () => void = () => {}) {
  let dirty = false;
  let activeTicks = 0;
  function request() {
    dirty = false;
    void writer.autosave(state).catch(failed);
  }
  return {
    changed() { dirty = true; },
    save() { request(); },
    /** A critical transaction (TR §4.2). Resolves true once it is committed, false if the write failed. */
    commit(): Promise<boolean> {
      dirty = false;
      return writer.commit(state).then(() => true, () => { failed(); return false; });
    },
    tick() {
      dirty = true;
      activeTicks += 1;
      if (activeTicks === INTERVAL_TICKS) {
        activeTicks = 0;
        if (dirty) request();
      }
    },
    pause() { request(); },
    leave() { request(); return writer.drain(); },
  };
}

/** Serializes session creation with the previous session's final durable checkpoint. */
export function createSessionCoordinator<T extends { leave(): Promise<void>; retrySave(): Promise<void> }>() {
  let current: T | undefined;
  let pending: Promise<void> = Promise.resolve();
  return {
    start(create: () => T | Promise<T>): Promise<T> {
      const started = pending.then(async () => {
        if (current) {
          await current.leave();
          current = undefined;
        }
        current = await create();
        return current;
      });
      pending = started.then(() => {});
      void pending.catch(() => {});
      return started;
    },
    leave(): Promise<void> {
      const target = current;
      const leaving = target?.leave();
      void leaving?.catch(() => {});
      pending = pending.then(async () => {
        if (leaving) await leaving;
        if (current && current !== target) await current.leave();
        current = undefined;
      });
      void pending.catch(() => {});
      return pending;
    },
    /** After a failed final write: writes what stayed queued, then releases that session. */
    retry(): Promise<void> {
      pending = pending.catch(async () => {
        await current?.retrySave();
        current = undefined;
      });
      void pending.catch(() => {});
      return pending;
    },
  };
}
