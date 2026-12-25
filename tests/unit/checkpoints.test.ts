import { expect, test } from 'vitest';
import { createSessionCoordinator } from '../../src/app/checkpoints';
import { createSession } from '../../src/app/session';
import { createGameState } from '../../src/core/state';
import { createSaveWriter } from '../../src/platform/writer';
import type { SaveEnvelope } from '../../src/platform/snapshot';

function setup(state = createGameState(0)) {
  const writes: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { writes.push(snapshot); } }, 0);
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
  const writer = createSaveWriter({ write: async (snapshot) => { writes.push(snapshot.state.tick); await delayed; } }, 0);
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
  const writer = createSaveWriter({ write: async () => { throw new Error('disk'); } }, 0);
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
