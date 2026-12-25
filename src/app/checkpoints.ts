import type { GameState } from '../core/state';
import type { SaveWriter } from '../platform/writer';

const INTERVAL_TICKS = 20;
type CheckpointWriter = Pick<SaveWriter, 'autosave' | 'drain'>;

/** The writer captures state synchronously, including when a write is already pending. */
export function createCheckpoints(state: GameState, writer: CheckpointWriter) {
  let dirty = false;
  let activeTicks = 0;
  function request() {
    dirty = false;
    void writer.autosave(state);
  }
  return {
    changed() { dirty = true; },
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
export function createSessionCoordinator<T extends { leave(): Promise<void> }>() {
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
  };
}
