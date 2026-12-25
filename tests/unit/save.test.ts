import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createGameState } from '../../src/core/state';
import { SaveConflictError, SaveDataError, SaveDatabase } from '../../src/platform/save';
import { createSnapshot, SCHEMA_VERSION } from '../../src/platform/snapshot';

const name = `save-test-${crypto.randomUUID()}`;
const connections: SaveDatabase[] = [];
function connect() {
  const db = new SaveDatabase(name);
  connections.push(db);
  return db;
}
const snapshot = (revision: number) => createSnapshot(createGameState(revision), revision, '2026-12-25T10:00:00.000Z');
async function slots(db: SaveDatabase) {
  return [await db.slots.get('primary'), await db.slots.get('backup')];
}
afterEach(async () => {
  connections.forEach((db) => db.close());
  connections.length = 0;
  const db = new SaveDatabase(name);
  await db.delete();
});

describe('transactional save slots', () => {
  it('distinguishes empty from corrupt, and loads primary before backup', async () => {
    const db = connect();
    expect(await db.read()).toEqual({ kind: 'empty' });
    await db.slots.put({ slot: 'primary', value: null });
    expect(await db.read()).toEqual({ kind: 'corrupt' });
    await expect(db.write(snapshot(1), null)).rejects.toMatchObject({ reason: 'corrupt' });
    await db.slots.put({ slot: 'backup', value: snapshot(1) });
    expect(await db.read()).toEqual({ kind: 'saved', source: 'backup', snapshot: snapshot(1) });
    await db.slots.put({ slot: 'primary', value: snapshot(2) });
    expect(await db.read()).toEqual({ kind: 'saved', source: 'primary', snapshot: snapshot(2) });
  });

  it('rolls back both writes on an injected abort and retains committed data after reopening', async () => {
    const db = connect();
    await db.write(snapshot(1), null);
    await db.write(snapshot(2), snapshot(1));
    const before = await slots(db);
    db.slots.hook('updating', (changes, key) => {
      if (key === 'primary') throw new Error('injected failure between writes');
    });
    await expect(db.write(snapshot(3), snapshot(2))).rejects.toThrow('injected failure');
    db.close();
    const reopened = connect();
    expect(await slots(reopened)).toEqual(before);
    expect(await reopened.read()).toEqual({ kind: 'saved', source: 'primary', snapshot: snapshot(2) });
    await reopened.write(snapshot(3), snapshot(2));
    expect(await slots(reopened)).toEqual([
      { slot: 'primary', value: snapshot(3) }, { slot: 'backup', value: snapshot(2) },
    ]);
  });

  it('recovers a valid backup and keeps it when repairing a corrupt primary', async () => {
    const db = connect();
    await db.write(snapshot(1), null);
    await db.write(snapshot(2), snapshot(1));
    await db.slots.put({ slot: 'primary', value: { damaged: true } });
    db.close();
    const reopened = connect();
    expect(await reopened.read()).toEqual({ kind: 'saved', source: 'backup', snapshot: snapshot(1) });
    await reopened.write(snapshot(2), snapshot(1));
    expect(await slots(reopened)).toEqual([
      { slot: 'primary', value: snapshot(2) }, { slot: 'backup', value: snapshot(1) },
    ]);
  });

  it('rejects a stale connection without changing either slot', async () => {
    const first = connect();
    const second = connect();
    await first.write(snapshot(1), null);
    expect((await second.read()).kind).toBe('saved');
    await first.write(snapshot(2), snapshot(1));
    const before = await slots(first);
    await expect(second.write(snapshot(2), snapshot(1))).rejects.toBeInstanceOf(SaveConflictError);
    first.close(); second.close();
    expect(await slots(connect())).toEqual(before);
  });

  it('serializes simultaneous writes from separate connections', async () => {
    const first = connect();
    const second = connect();
    const results = await Promise.allSettled([first.write(snapshot(1), null), second.write(snapshot(1), null)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const failure = results.find((result) => result.status === 'rejected');
    expect(failure).toMatchObject({ status: 'rejected', reason: expect.any(SaveConflictError) });
    expect(await slots(first)).toEqual([{ slot: 'primary', value: snapshot(1) }, undefined]);
  });

  it('does not overwrite unsupported versions, even with a valid fallback', async () => {
    const db = connect();
    await db.slots.put({ slot: 'primary', value: { schemaVersion: SCHEMA_VERSION + 1 } });
    expect(await db.read()).toEqual({ kind: 'unsupported-version' });
    await db.slots.put({ slot: 'backup', value: snapshot(1) });
    expect(await db.read()).toEqual({ kind: 'saved', source: 'backup', snapshot: snapshot(1) });
    const before = await slots(db);
    await expect(db.write(snapshot(2), snapshot(1))).rejects.toBeInstanceOf(SaveDataError);
    expect(await slots(db)).toEqual(before);
  });

  it('rechecks unreadable slots during restart and never replaces a repaired save', async () => {
    const first = connect();
    const second = connect();
    await first.slots.put({ slot: 'primary', value: null });
    expect(await first.read()).toEqual({ kind: 'corrupt' });
    await second.restartUnreadable(snapshot(100));
    const before = await slots(first);
    await expect(first.restartUnreadable(snapshot(200))).rejects.toBeInstanceOf(SaveConflictError);
    expect(await slots(first)).toEqual(before);
    await expect(first.write(snapshot(1), null)).rejects.toBeInstanceOf(SaveConflictError);
  });

  it('refuses an older version without overwriting it until an explicit restart', async () => {
    const db = connect();
    const older = { ...snapshot(1), schemaVersion: SCHEMA_VERSION - 1 } as unknown as ReturnType<typeof snapshot>;
    await db.slots.put({ slot: 'primary', value: older });
    await db.slots.put({ slot: 'backup', value: older });
    const before = await slots(db);
    expect(await db.read()).toEqual({ kind: 'unsupported-version' });
    // Neither a new game's first save nor the old one brought back in may replace it.
    await expect(db.write(snapshot(1), null)).rejects.toMatchObject({ reason: 'unsupported-version' });
    await expect(db.write(older, null)).rejects.toMatchObject({ reason: 'unsupported-version' });
    await expect(db.restartUnreadable(older)).rejects.toMatchObject({ reason: 'unsupported-version' });
    expect(await slots(db)).toEqual(before);
    await db.restartUnreadable(snapshot(1));
    expect(await slots(db)).toEqual([{ slot: 'primary', value: snapshot(1) }, undefined]);
  });

  it('rejects malformed snapshots and nonconsecutive revisions', async () => {
    const db = connect();
    await expect(db.write(snapshot(2), null)).rejects.toBeInstanceOf(SaveConflictError);
    await expect(db.write({ ...snapshot(1), savedAt: 'bad' }, null)).rejects.toBeInstanceOf(SaveDataError);
    expect(await db.read()).toEqual({ kind: 'empty' });
  });
});
