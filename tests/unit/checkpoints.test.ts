import { expect, test } from 'vitest';
import { createCheckpoints, createSessionCoordinator } from '../../src/app/checkpoints';
import { createSession as createActualSession } from '../../src/app/session';
import { createGameState } from '../../src/core/state';
import { createSaveWriter } from '../../src/platform/writer';
import type { SaveEnvelope } from '../../src/platform/snapshot';

// These tests start after the comics; their behavior has its own session tests.
function createSession(onMinute: Parameters<typeof createActualSession>[0], options: Parameters<typeof createActualSession>[1] = {}) {
  const state = structuredClone(options.state ?? createGameState(options.seed ?? 0));
  for (const id of ['intro', 'first-evening', 'first-helper', 'first-week'] as const) {
    if (!state.story.learned.includes(id)) state.story.learned.push(id);
  }
  return createActualSession(onMinute, { ...options, state });
}

function setup(state = createGameState(0)) {
  const writes: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { writes.push(snapshot); } }, null);
  return { writes, writer, session: createSession(() => {}, { state, writer }) };
}

test('active ticks save at exact intervals even inside a multi-step frame, never on idle frames', async () => {
  const { session, writer, writes } = setup();
  session.frame(0);
  for (let now = 100; now <= 1900; now += 100) session.frame(now);
  expect(writes).toHaveLength(0);
  session.frame(2150); // ticks 20 and 21 in one frame
  await writer.drain();
  expect(writes.map(({ state }) => state.tick)).toEqual([20]);
  for (let now = 2250; now <= 4050; now += 100) session.frame(now);
  await writer.drain();
  expect(writes.map(({ state }) => state.tick)).toEqual([20, 40]);

  const idle = createGameState(1);
  idle.phase = 'evening';
  const frozen = setup(idle);
  for (let now = 0; now <= 10_000; now += 100) frozen.session.frame(now);
  expect(frozen.writes).toHaveLength(0);
});

test('each new pause reason and leave requests a checkpoint between intervals', async () => {
  const { session, writer, writes } = setup();
  session.frame(0);
  session.frame(100);
  session.frame(200);
  session.frame(300);
  session.pause();
  await writer.drain();
  session.interrupt('hidden');
  await writer.drain();
  session.interrupt('hidden');
  session.frame(1000);
  await session.leave();
  session.frame(1100);
  session.interrupt('blur');
  expect(writes.map(({ state }) => state.tick)).toEqual([3, 3, 3]);
});

test('a delayed leave drains before creating another session and freezes old frames', async () => {
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  const writes: number[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { writes.push(snapshot.state.tick); await delayed; } }, null);
  const coordinator = createSessionCoordinator<ReturnType<typeof createSession>>();
  const first = await coordinator.start(() => createSession(() => {}, { writer }));
  first.frame(0);
  first.frame(100);
  const leaving = coordinator.leave();
  let created = false;
  const next = coordinator.start(() => { created = true; return createSession(() => {}); });
  first.frame(200);
  await Promise.resolve();
  expect(created).toBe(false);
  expect(first.snapshot().tick).toBe(1);
  expect(writes).toEqual([1]);
  release();
  await leaving;
  await next;
  expect(created).toBe(true);
});

test('a failed final checkpoint prevents the next session from starting', async () => {
  const writer = createSaveWriter({ write: async () => { throw new Error('disk'); } }, null);
  const coordinator = createSessionCoordinator<ReturnType<typeof createSession>>();
  await coordinator.start(() => createSession(() => {}, { writer }));
  const leaving = coordinator.leave();
  let created = false;
  const next = coordinator.start(() => { created = true; return createSession(() => {}); });
  await expect(leaving).rejects.toThrow('disk');
  await expect(next).rejects.toThrow('disk');
  expect(created).toBe(false);
});


test('leave queued while creation is pending closes the newly created session', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const coordinator = createSessionCoordinator<ReturnType<typeof createSession>>();
  const starting = coordinator.start(async () => { await gate; return createSession(() => {}); });
  const leaving = coordinator.leave();
  release();
  const session = await starting;
  await leaving;
  session.frame(0);
  session.frame(100);
  expect(session.snapshot().tick).toBe(0);
});

/** A store that refuses writes while `full`, as a quota fault does. */
function faultyStore() {
  const durable: SaveEnvelope[] = [];
  const store = {
    full: false,
    durable,
    write: async (snapshot: SaveEnvelope) => {
      if (store.full) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      durable.push(snapshot);
    },
  };
  return store;
}

const settle = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

test('a failed write freezes the game and blocks resume until a retry writes the frozen state', async () => {
  const store = faultyStore();
  const session = createSession(() => {}, { writer: createSaveWriter(store, null) });
  const seen: boolean[] = [];
  session.subscribe(() => seen.push(session.saveFailed()));
  session.frame(0);
  store.full = true;
  for (let now = 100; now <= 2000; now += 100) session.frame(now);
  await settle();
  expect(session.snapshot()).toMatchObject({ tick: 20, paused: true, reasons: ['storage-error'] });
  expect(seen).toEqual([true]);
  const frozen = session.exportSave();
  expect(frozen).toMatchObject({ saveRevision: 1, state: { tick: 20 } });

  session.resume();
  session.frame(2100);
  session.frame(2200);
  await expect(session.retrySave()).rejects.toThrow('Quota exceeded');
  session.resume();
  expect(session.snapshot()).toMatchObject({ tick: 20, paused: true, reasons: ['storage-error'] });
  expect(store.durable).toEqual([]);

  store.full = false;
  await session.retrySave();
  expect(store.durable.at(-1)!.state).toEqual(frozen.state);
  expect(session.snapshot()).toMatchObject({ tick: 20, paused: true, reasons: [] });
  expect(seen).toEqual([true, false]);
  session.resume();
  session.frame(3000);
  session.frame(3100);
  expect(session.snapshot()).toMatchObject({ tick: 21, paused: false });
});

test('a failure while already paused is announced', async () => {
  const store = faultyStore();
  const session = createSession(() => {}, { writer: createSaveWriter(store, null) });
  let changes = 0;
  session.subscribe(() => changes++);
  store.full = true;
  session.pause();
  expect(changes).toBe(1);
  await settle();
  expect(session.saveFailed()).toBe(true);
  expect(changes).toBe(2);
});

test('a failed final write holds the session until a retry commits its state', async () => {
  const store = faultyStore();
  const writer = createSaveWriter(store, null);
  const coordinator = createSessionCoordinator<ReturnType<typeof createSession>>();
  const first = await coordinator.start(() => createSession(() => {}, { writer }));
  first.frame(0);
  first.frame(100);
  store.full = true;
  await expect(coordinator.leave()).rejects.toThrow('Quota exceeded');
  await expect(coordinator.leave()).rejects.toThrow('Quota exceeded');
  await expect(coordinator.retry()).rejects.toThrow('Quota exceeded');
  await expect(coordinator.start(() => createSession(() => {}))).rejects.toThrow('Quota exceeded');
  expect(store.durable).toEqual([]);
  expect(first.exportSave().state.tick).toBe(1);

  store.full = false;
  await coordinator.retry();
  expect(store.durable.map(({ state }) => state.tick)).toEqual([1]);
  await coordinator.leave();
  const next = await coordinator.start(() => createSession(() => {}));
  expect(next).not.toBe(first);
});

test('a commit is written even when newer autosaves wait behind it, and reports a failure', async () => {
  const store = faultyStore();
  const writer = createSaveWriter(store, null);
  const state = createGameState(0);
  let failures = 0;
  const checkpoints = createCheckpoints(state, writer, () => failures++);
  checkpoints.save(); // being written
  state.cashMinor = 97_000;
  const committed = checkpoints.commit();
  state.tick = 1;
  checkpoints.save();
  await expect(committed).resolves.toBe(true);
  await writer.drain();
  expect(store.durable.map(({ state }) => [state.tick, state.cashMinor])).toEqual([[0, 90_000], [0, 97_000], [1, 97_000]]);

  store.full = true;
  await expect(checkpoints.commit()).resolves.toBe(false);
  expect(failures).toBe(1);
});
