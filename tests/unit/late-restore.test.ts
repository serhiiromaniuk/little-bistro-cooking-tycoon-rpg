// Q11, Q12, Q15: a late game killed at any moment goes on from its save as if nothing had happened.
import { describe, expect, it } from 'vitest';
import { breakLeftTicks } from '../../src/core/shift';
import { drawInt } from '../../src/core/rng';
import type { GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { authorRun, simulate, staffedRun, type Strategy } from './simulation';

type Kind = 'walk' | 'stove' | 'payment' | 'break' | 'closing' | 'lab';

/** What a moment of play is in the middle of, apart from the laboratory. */
const kindsOf = (state: GameState): Kind[] => ([
  ['walk', [...state.characters, ...state.staff].some(({ walk }) => walk && walk.stepTicks > 0)],
  ['stove', !!(state.stations.stove ?? state.stations.stove2)],
  ['payment', state.guests.some(({ phase }) => phase === 'to-desk' || phase === 'paying')],
  ['break', breakLeftTicks(state) > 0],
  ['closing', state.phase === 'closing'],
] as const).flatMap(([kind, now]) => now ? [kind] : []);

function reload(state: GameState): GameState {
  const saved = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1, '2026-01-01T00:00:00.000Z'))));
  if (!saved.ok) throw Error(`The save does not load (${saved.reason}): day ${state.day}, tick ${state.tick}`);
  expect(saved.snapshot.state).toEqual(state);
  return saved.snapshot.state;
}

/**
 * Plays `days` twice with the same seed and player. The first run is left alone and notes the late
 * moments of each kind; the second is killed at one of each a day, picked by the seed.
 */
function killLate(seed: number, days: number, fromDay: number, strategy: Strategy) {
  /** Numbers the ticks and commands of a run, and tells the laboratory's: the ones that changed it. */
  const counter = () => {
    let moment = 0, lab = '';
    return (state: GameState) => {
      const now = `${state.lab.sequence} ${state.lab.book.length}`;
      const changed = lab !== '' && now !== lab;
      lab = now;
      return { moment: moment++, changed };
    };
  };
  /** Each day's close and the next morning, as the run had them. */
  const closes = () => {
    const states: GameState[] = [];
    let phase = '';
    return {
      states,
      see: (state: GameState) => {
        if (state.phase !== phase && state.day >= fromDay && (state.phase === 'evening' || state.phase === 'morning')) states.push(structuredClone(state));
        phase = state.phase;
      },
    };
  };

  const found = new Map<string, number[]>();
  const untouched = closes();
  const count = counter();
  const first = simulate(seed, days, strategy, {
    at: state => {
      const { moment, changed } = count(state);
      untouched.see(state);
      if (state.day < fromDay) return;
      for (const kind of [...kindsOf(state), ...changed ? ['lab' as const] : []]) {
        const key = `${kind} ${state.day}`;
        found.set(key, [...found.get(key) ?? [], moment]);
      }
    },
  });

  const dice = { rngState: seed };
  const kills = new Set<number>();
  /** The days on which each kind of moment was hit. */
  const hit: Partial<Record<Kind, number>> = {};
  for (const [key, moments] of found) {
    kills.add(moments[drawInt(dice, moments.length)]!);
    const kind = key.split(' ')[0] as Kind;
    hit[kind] = (hit[kind] ?? 0) + 1;
  }

  const restored = closes();
  const recount = counter();
  let restores = 0;
  const second = simulate(seed, days, strategy, {
    at: state => {
      const { moment } = recount(state);
      const next = kills.has(moment) ? reload(state) : state;
      if (next !== state) restores += 1;
      restored.see(next);
      return next;
    },
  });

  expect(restores).toBe(kills.size);
  expect(restored.states).toHaveLength(untouched.states.length);
  for (const [index, state] of untouched.states.entries()) {
    const other = restored.states[index]!;
    const when = `day ${state.day}, ${state.phase}`;
    expect([other.cashMinor, other.growth], when).toEqual([state.cashMinor, state.growth]);
    expect(other, when).toEqual(state);
  }
  expect(second.log).toEqual(first.log);
  expect(second.state).toEqual(first.state);
  return { first, hit };
}

describe('a late game killed at any moment', () => {
  it('keeps a staffed 15-hour day', () => {
    const { first, hit } = killLate(7, 33, 30, { ...staffedRun, breaks: true, skills: [...staffedRun.skills, 'F11'] });
    expect(first.state.shiftHours).toBe(15);
    for (const kind of ['walk', 'stove', 'payment', 'break', 'closing'] as const) expect(hit[kind], kind).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it("keeps an author's kitchen, the laboratory too", () => {
    const { first, hit } = killLate(7, 20, 16, { ...authorRun, labFromDay: 16 });
    expect(first.state.lab.book.length).toBeGreaterThanOrEqual(3);
    for (const kind of ['walk', 'stove', 'payment', 'closing', 'lab'] as const) expect(hit[kind], kind).toBeGreaterThanOrEqual(3);
  }, 60_000);
});
