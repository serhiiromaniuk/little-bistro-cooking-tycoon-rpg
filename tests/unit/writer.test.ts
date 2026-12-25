import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createGameState, type GameState } from '../../src/core/state';
import { SaveConflictError, SaveDatabase } from '../../src/platform/save';
import { createSnapshot, type SaveEnvelope } from '../../src/platform/snapshot';
import { createSaveWriter } from '../../src/platform/writer';

/** A store whose writes stay open until the test completes or aborts them. */
function delayedStore() {
  const durable: SaveEnvelope[] = [];
  const open: { snapshot: SaveEnvelope; expected: SaveEnvelope | null; finish: (error?: Error) => void }[] = [];
  let active = 0;
  let mostActive = 0;
  return {
    durable,
    open,
    mostActive: () => mostActive,
    write(snapshot: SaveEnvelope, expected: SaveEnvelope | null): Promise<void> {
      mostActive = Math.max(mostActive, ++active);
      return new Promise((resolve, reject) => {
        open.push({
          snapshot,
          expected,
          finish(error) {
            active -= 1;
            if (error) return reject(error);
            durable.push(snapshot);
            resolve();
          },
        });
      });
    },
    /** Ends the oldest open write and lets the writer react. */
    async finish(error?: Error) {
      const write = open.shift();
      if (!write) throw new Error('No write is open');
      write.finish(error);
      await settle();
    },
  };
}

const settle = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

function track(promise: Promise<void>) {
  const result = { status: 'pending' as 'pending' | 'resolved' | 'rejected' };
  promise.then(() => { result.status = 'resolved'; }, () => { result.status = 'rejected'; });
  return result;
}

/** One state object that keeps changing, as the running game's does. */
function game() {
  const state = createGameState(7);
  return { state, at(tick: number): GameState { state.tick = tick; return state; } };
}

const ticks = (snapshots: SaveEnvelope[]) => snapshots.map((snapshot) => snapshot.state.tick);
const revisions = (snapshots: SaveEnvelope[]) => snapshots.map((snapshot) => snapshot.saveRevision);

describe('save writer', () => {
  it('writes one at a time and keeps only the latest pending autosave', async () => {
    const store = delayedStore();
    const observed = createSnapshot(createGameState(7), 4);
    const writer = createSaveWriter(store, observed);
    const { at } = game();
    const saves = [1, 2, 3, 4].map((tick) => track(writer.autosave(at(tick))));
    at(99);
    expect(store.open).toHaveLength(1);
    expect(store.open[0]!.expected).toEqual(observed);
    await store.finish();
    expect(saves.map((save) => save.status)).toEqual(['resolved', 'pending', 'pending', 'pending']);
    expect(store.open).toHaveLength(1);
    expect(store.open[0]!.expected).toEqual(store.durable[0]);
    await store.finish();
    expect(saves.map((save) => save.status)).toEqual(['resolved', 'resolved', 'resolved', 'resolved']);
    expect(store.open).toHaveLength(0);
    expect(ticks(store.durable)).toEqual([1, 4]);
    expect(revisions(store.durable)).toEqual([5, 6]);
    expect(store.mostActive()).toBe(1);
  });

  it('captures the whole state when asked, not when written', async () => {
    const store = delayedStore();
    const writer = createSaveWriter(store, null);
    const { state, at } = game();
    void writer.commit(at(1));
    void writer.commit(at(2));
    state.activeCharacterId = 'hero-2';
    state.characters.reverse();
    await store.finish();
    await store.finish();
    expect(store.durable[1]!.state).toEqual({ ...createGameState(7), tick: 2 });
  });

  it('keeps every critical commit in order and acknowledges each only once committed', async () => {
    const store = delayedStore();
    const writer = createSaveWriter(store, null);
    const { at } = game();
    const first = track(writer.autosave(at(1)));
    const superseded = track(writer.autosave(at(2)));
    const pay = track(writer.commit(at(3)));
    const between = track(writer.autosave(at(4)));
    const buy = track(writer.commit(at(5)));
    const later = track(writer.autosave(at(6)));
    const latest = track(writer.autosave(at(7)));
    const drained = track(writer.drain());
    await settle();
    expect([first, pay, buy].map((save) => save.status)).toEqual(['pending', 'pending', 'pending']);

    await store.finish();
    expect([first.status, superseded.status, pay.status]).toEqual(['resolved', 'pending', 'pending']);
    await store.finish();
    expect([superseded.status, pay.status, between.status, buy.status]).toEqual(['resolved', 'resolved', 'pending', 'pending']);
    await store.finish();
    expect([between.status, buy.status, later.status, drained.status]).toEqual(['resolved', 'resolved', 'pending', 'pending']);
    await store.finish();
    expect([later.status, latest.status, drained.status]).toEqual(['resolved', 'resolved', 'resolved']);

    expect(ticks(store.durable)).toEqual([1, 3, 5, 7]);
    expect(revisions(store.durable)).toEqual([1, 2, 3, 4]);
    expect(store.mostActive()).toBe(1);
  });

  it('stops at a failed write until retried, without dropping or reordering commits', async () => {
    const store = delayedStore();
    const writer = createSaveWriter(store, null);
    const { at } = game();
    const pay = track(writer.commit(at(1)));
    const buy = track(writer.commit(at(2)));
    const drained = track(writer.drain());
    await store.finish(new Error('quota'));
    expect([pay.status, buy.status, drained.status]).toEqual(['rejected', 'rejected', 'rejected']);
    await expect(writer.commit(at(3))).rejects.toThrow('quota');
    await expect(writer.drain()).rejects.toThrow('quota');
    expect(store.open).toHaveLength(0);

    const again = track(writer.retry());
    await store.finish(new Error('still full'));
    expect(again.status).toBe('rejected');
    expect(store.durable).toEqual([]);

    const retried = track(writer.retry());
    await store.finish();
    await store.finish();
    expect(retried.status).toBe('pending');
    await store.finish();
    expect(retried.status).toBe('resolved');
    expect(ticks(store.durable)).toEqual([1, 2, 3]);
    expect(revisions(store.durable)).toEqual([1, 2, 3]);
    expect(store.mostActive()).toBe(1);
  });

  it('lets a newer autosave replace a failed one', async () => {
    const store = delayedStore();
    const writer = createSaveWriter(store, null);
    const { at } = game();
    void writer.autosave(at(1));
    await store.finish(new Error('quota'));
    void writer.autosave(at(2));
    const retried = track(writer.retry());
    await store.finish();
    expect(retried.status).toBe('resolved');
    expect(store.open).toHaveLength(0);
    expect(ticks(store.durable)).toEqual([2]);
    expect(revisions(store.durable)).toEqual([1]);
  });
});

describe('save writer on IndexedDB', () => {
  const name = `writer-test-${crypto.randomUUID()}`;
  const connections: SaveDatabase[] = [];
  function connect() {
    const db = new SaveDatabase(name);
    connections.push(db);
    return db;
  }
  const slots = async (db: SaveDatabase) => [await db.slots.get('primary'), await db.slots.get('backup')];
  const saved = async (db: SaveDatabase) => {
    const read = await db.read();
    if (read.kind !== 'saved') throw new Error(`Read ${read.kind}`);
    return read.snapshot;
  };

  afterEach(async () => {
    connections.forEach((db) => db.close());
    connections.length = 0;
    await new SaveDatabase(name).delete();
  });

  it('leaves the last durable state after an aborted commit, and retry commits it once', async () => {
    const db = connect();
    const writer = createSaveWriter(db, null);
    const { at } = game();
    await writer.commit(at(1));
    await writer.commit(at(2));
    const before = await slots(db);

    let abort = true;
    const committed: number[] = [];
    db.slots.hook('updating', (_changes, key, _value, transaction) => {
      if (key !== 'primary') return;
      // The backup has already been rotated inside this transaction.
      if (abort) throw new Error('injected abort');
      transaction.on('complete', () => { committed.push(1); });
    });
    await expect(writer.commit(at(3))).rejects.toThrow('injected abort');
    expect(await slots(connect())).toEqual(before);

    abort = false;
    await writer.retry();
    await writer.retry();
    expect(committed).toHaveLength(1);
    expect(await saved(db)).toMatchObject({ saveRevision: 3, state: { tick: 3 } });
    expect((await db.slots.get('backup'))!.value).toMatchObject({ saveRevision: 2, state: { tick: 2 } });
    await writer.commit(at(4));
    expect(await saved(db)).toMatchObject({ saveRevision: 4, state: { tick: 4 } });
  });

  it('rejects a stale revision collision after backup repair and lets the repairing writer continue', async () => {
    const first = connect();
    const second = connect();
    const original = createSaveWriter(first, null);
    const { at } = game();
    await original.commit(at(10));
    await original.commit(at(20));
    const oldSnapshot = await saved(first);
    const stale = createSaveWriter(first, oldSnapshot);

    await first.slots.put({ slot: 'primary', value: { damaged: true } });
    const recovered = await saved(second);
    expect(recovered).toMatchObject({ saveRevision: 1, state: { tick: 10 } });
    const repairing = createSaveWriter(second, recovered);
    await repairing.commit(at(11));
    expect(await saved(second)).toMatchObject({ saveRevision: 2, state: { tick: 11 } });
    const repairedSlots = await slots(second);
    await expect(stale.commit(at(25))).rejects.toBeInstanceOf(SaveConflictError);
    await expect(stale.retry()).rejects.toBeInstanceOf(SaveConflictError);
    expect(await slots(second)).toEqual(repairedSlots);
    await repairing.commit(at(12));
    expect(await saved(second)).toMatchObject({ saveRevision: 3, state: { tick: 12 } });
    expect((await second.slots.get('backup'))!.value).toEqual(repairedSlots[0]!.value);
  });

  it('never overwrites the progress of another writer', async () => {
    const first = createSaveWriter(connect(), null);
    const stale = createSaveWriter(connect(), null);
    const { at } = game();
    await first.commit(at(10));
    const before = await slots(connections[0]!);
    await expect(stale.commit(at(1))).rejects.toBeInstanceOf(SaveConflictError);
    await expect(stale.retry()).rejects.toBeInstanceOf(SaveConflictError);
    expect(await slots(connections[0]!)).toEqual(before);
  });
});
