import { describe, expect, it } from 'vitest';
import { step } from '../../src/core/clock';
import { createPauseController } from '../../src/core/pause';
import { drawInt } from '../../src/core/rng';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot, type SaveEnvelope } from '../../src/platform/snapshot';

const savedAt = '2026-12-25T10:00:00.000Z';

/** A game in progress: some ticks and draws done, the second hero active. */
function playedState(): GameState {
  const state = createGameState(12345);
  for (let i = 0; i < 250; i += 1) step(state, createPauseController());
  for (let i = 0; i < 5; i += 1) drawInt(state, 100);
  state.activeCharacterId = 'hero-2';
  return state;
}

/** The envelope as plain stored JSON, open to any damage. */
function stored(): any {
  return JSON.parse(JSON.stringify(createSnapshot(playedState(), 3, savedAt)));
}

function freeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(value).forEach(freeze);
  return Object.freeze(value);
}

/** Damages a valid envelope, then checks the reason and that reading left the input alone. */
function expectRejected(damage: (data: any) => void, reason: 'corrupt' | 'unsupported-version' = 'corrupt') {
  const data = stored();
  damage(data);
  const original = structuredClone(data);
  expect(readSnapshot(freeze(data))).toEqual({ ok: false, reason });
  expect(data).toStrictEqual(original);
}

function accepted(data: unknown): SaveEnvelope {
  const result = readSnapshot(data);
  if (!result.ok) throw new Error(`Rejected as ${result.reason}`);
  return result.snapshot;
}

describe('save envelope v1', () => {
  it('carries the versions, revision, UI date and state', () => {
    expect(createSnapshot(playedState(), 3, savedAt)).toStrictEqual({
      schemaVersion: 1,
      contentVersion: 1,
      saveRevision: 3,
      savedAt,
      state: playedState(),
    });
    expect(accepted(createSnapshot(playedState(), 1)).saveRevision).toBe(1);
  });

  it('keeps the captured state while the game goes on', () => {
    const state = playedState();
    const snapshot = createSnapshot(state, 1, savedAt);

    step(state, createPauseController());
    drawInt(state, 100);
    state.characters.reverse();

    expect(snapshot.state).toStrictEqual(playedState());
  });

  it('keeps the next draws and tick through a JSON round trip', () => {
    const state = playedState();
    const restored = accepted(stored()).state;

    expect(restored).toStrictEqual(state);
    for (const bound of [2 ** 32, 7, 2 ** 31 + 1]) expect(drawInt(restored, bound)).toBe(drawInt(state, bound));
    step(state, createPauseController());
    step(restored, createPauseController());
    expect(restored.tick).toBe(251);
    expect(restored).toStrictEqual(state);
  });

  it('returns a copy that shares nothing with the input', () => {
    const data = stored();
    const snapshot = accepted(data);
    snapshot.state.characters[0]!.id = 'hero-2';
    snapshot.state.tick = 0;

    expect(data).toStrictEqual(stored());
  });

  it.each([
    { phase: 'morning', ticks: 600 },
    { phase: 'service', ticks: 18_000 },
    { phase: 'closing', ticks: 600 },
    { phase: 'evening', ticks: 0 },
    { phase: 'night', ticks: 0 },
  ])('accepts $phase up to $ticks ticks and no further', ({ phase, ticks }) => {
    const data = stored();
    Object.assign(data.state, { phase, phaseStartTick: 100, tick: 100 + ticks });
    expect(accepted(data).state.tick).toBe(100 + ticks);

    expectRejected((damaged) => Object.assign(damaged.state, { phase, phaseStartTick: 100, tick: 101 + ticks }));
  });

  it('accepts the limits of the seed and RNG range', () => {
    const data = stored();
    Object.assign(data.state, { seed: 0, rngState: 0xffff_ffff });
    expect(accepted(data).state).toMatchObject({ seed: 0, rngState: 0xffff_ffff });
  });
});

describe('rejected saves', () => {
  it.each([undefined, null, 0, '', 'save', true, [], {}])('rejects %j as a whole save', (data) => {
    expect(readSnapshot(data)).toEqual({ ok: false, reason: 'corrupt' });
  });

  const envelopeFields = ['schemaVersion', 'contentVersion', 'saveRevision', 'savedAt', 'state'];
  const stateFields = Object.keys(createGameState(0));

  it.each(envelopeFields)('rejects a missing %s', (field) => {
    expectRejected((data) => delete data[field]);
  });

  it.each(stateFields)('rejects a missing state.%s', (field) => {
    expectRejected((data) => delete data.state[field]);
  });

  it('rejects unknown fields instead of dropping them', () => {
    expectRejected((data) => { data.extra = 1; });
    expectRejected((data) => { data.state.extra = 1; });
    expectRejected((data) => { data.state.characters[0].extra = 1; });
  });

  const uint32 = [-1, 2 ** 32, 1.5, NaN, '1', null];
  const count = [-1, 1.5, NaN, Infinity, 2 ** 53, '1', null];
  it.each<[string, unknown[]]>([
    ['seed', uint32],
    ['rngState', uint32],
    ['tick', count],
    ['day', [0, ...count]],
    ['phaseStartTick', [251, ...count]],
    ['phase', ['lunch', 'toString', '__proto__', 0, null]],
    ['activeCharacterId', ['hero-3', '', 1, null]],
    ['characters', [
      null,
      {},
      [],
      [{ id: 'hero-1' }],
      [{ id: 'hero-1' }, { id: 'hero-1' }],
      [{ id: 'hero-2' }, { id: 'hero-2' }],
      [{ id: 'hero-1' }, { id: 'hero-3' }],
      [{ id: 'hero-1' }, null],
      [{ id: 'hero-1' }, 'hero-2'],
      [{ id: 'hero-1' }, { id: 'hero-2' }, { id: 'hero-1' }],
      new Array(2),
    ]],
  ])('rejects corrupt state.%s', (field, values) => {
    for (const value of values) expectRejected((data) => { data.state[field] = value; });
  });

  it('rejects a corrupt revision, date or state', () => {
    for (const value of [0, ...count]) expectRejected((data) => { data.saveRevision = value; });
    for (const value of ['', 'yesterday', '2026-12-25', '2026-13-01T00:00:00.000Z', 0, null]) {
      expectRejected((data) => { data.savedAt = value; });
    }
    for (const value of [null, [], 'state']) expectRejected((data) => { data.state = value; });
  });

  it.each(['schemaVersion', 'contentVersion'])('tells an unsupported %s from a corrupt one', (field) => {
    expectRejected((data) => { data[field] = 2; }, 'unsupported-version');
    for (const value of [0, -1, 1.5, '1', null]) expectRejected((data) => { data[field] = value; });
  });

  it('reports a newer schema even when its fields differ', () => {
    expect(readSnapshot({ schemaVersion: 2, world: {} })).toEqual({ ok: false, reason: 'unsupported-version' });
  });
});
