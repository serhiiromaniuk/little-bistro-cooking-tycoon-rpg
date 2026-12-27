// The developer's short day, `?shift=1|2` (Playtest1 (a) 5).
import { describe, expect, it } from 'vitest';
import { devShiftOption } from '../../src/app/harness';
import { createSession } from '../../src/app/session';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { criticVisit } from '../../src/core/critic';
import { demandPlan, planDay, regularVisit } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { serviceTicks, type DevShift } from '../../src/core/shift';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const pause = createPauseController();

/** A save and a load; the loaded state must be the saved one. */
function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick} in ${state.phase}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

function send(state: GameState, ...commands: Command[]) {
  for (const command of commands) expect(dispatch(state, pause, command).accepted, command.type).toBe(true);
}

function run(state: GameState, until: () => boolean): StepEvent[] {
  const events: StepEvent[] = [];
  for (let i = 0; i < 15_000 && !until(); i++) expect(step(state, pause, events)).toBe(true);
  expect(until()).toBe(true);
  return events;
}

/** The plan of `day` on a fresh game, opened at tick 0. */
function planned(devShift: DevShift | null, day: number, seed = 1, changes: Partial<GameState> = {}): GameState {
  const state = createGameState(seed, devShift);
  Object.assign(state, { day, phase: 'service' }, changes);
  planDay(state);
  return state;
}

describe('the developer’s short day', () => {
  it('reads 1 or 2 from the address and nothing else', () => {
    expect([devShiftOption('?shift=1'), devShiftOption('?seed=3&shift=2')]).toEqual([1, 2]);
    for (const search of ['', '?shift=', '?shift=3', '?shift=1.0', '?shift=4']) expect(devShiftOption(search)).toBeNull();
  });

  it.each([[1, 2], [2, 4]] as const)('runs %i h to the tick, with %i guests on Day 1, the first for tea', (hours, guests) => {
    let state = createGameState(1, hours);
    send(state, { type: 'OPEN_BISTRO' });
    expect(serviceTicks(state)).toBe(hours * 1200);
    expect(state.arrivals).toHaveLength(guests);
    const opened = state.phaseStartTick;
    run(state, () => state.guests[0]?.phase === 'ordering');
    send(state, { type: 'WALK', characterId: 'hero-2', targetId: state.guests[0]!.tableId! });
    run(state, () => state.orders.length > 0);
    expect(state.orders[0]!.dishId).toBe('tea');
    run(state, () => state.phase === 'closing');
    expect(state.tick - opened).toBe(hours * 1200);
    state = reload(state);
    run(state, () => state.phase === 'evening');
    expect(reload(state).devShift).toBe(hours);
  });

  it('changes neither the guests who come in time nor how they walk and wait', () => {
    const normal = createGameState(4);
    const short = createGameState(4, 1);
    send(normal, { type: 'OPEN_BISTRO' });
    send(short, { type: 'OPEN_BISTRO' });
    expect(short.arrivals).toEqual(normal.arrivals.filter(({ tick }) => tick < short.phaseStartTick + 1200));
    for (let i = 0; i < 1199; i++) {
      step(normal, pause);
      step(short, pause);
    }
    expect(short.guests.length).toBeGreaterThan(0);
    // Only the plan of the hours that will not be played differs.
    expect({ ...short, devShift: null, arrivals: [] }).toEqual({ ...normal, arrivals: [] });
  });

  it('drops the guest due exactly at closing, tick 1200', () => {
    const state = planned(1, 2);
    expect(demandPlan(state, 1200)).toEqual([400, 1200]);
    expect(state.arrivals).toHaveLength(1);
  });

  it('plans everybody before closing after the random spread of the first week', () => {
    for (const hours of [1, 2] as const) {
      for (let seed = 0; seed < 40; seed++) {
        for (let day = 1; day <= 7; day++) {
          const { arrivals } = planned(hours, day, seed, { reputation: 10_000 });
          expect(arrivals.length).toBeGreaterThan(0);
          expect(arrivals.every(({ tick }) => tick < hours * 1200), `seed ${seed}, day ${day}`).toBe(true);
        }
      }
    }
  });

  it('keeps the named visitors inside the day', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      for (let day = 8; day <= 20; day++) {
        const state = planned(1, day, seed, { skills: ['J05'], regular: { ...createGameState(0).regular, lastDay: day - 3 } });
        const expected = [regularVisit(state, 1200) && 'regular', criticVisit(seed, day, 1200) && 'critic', 'oksana', 'taras'].filter(Boolean);
        const types = state.arrivals.map(({ type }) => type as string);
        for (const type of expected) {
          expect(types).toContain(type);
          seen.add(type as string);
        }
        expect(state.arrivals.every(({ tick }) => tick < 1200)).toBe(true);
        expect(new Set(state.arrivals.map(({ id }) => id)).size).toBe(state.arrivals.length);
      }
    }
    expect([...seen].sort()).toEqual(['critic', 'oksana', 'regular', 'taras']);
  });

  it('is not cut further by building works, also after a reload', () => {
    let state = createGameState(1);
    Object.assign(state, { day: 2, phase: 'night', cashMinor: 1_000_000, ledger: { openingMinor: 1_000_000, entries: [] } });
    send(state, { type: 'START_PROJECT', projectId: 'larger-hall' }, { type: 'START_NEXT_DAY', devShift: 1 }, { type: 'OPEN_BISTRO' });
    expect(state.works!.daysLeft).toBeGreaterThan(0);
    expect(serviceTicks(state)).toBe(1200);
    state = reload(state);
    const opened = state.phaseStartTick;
    run(state, () => state.phase === 'closing');
    expect(state.tick - opened).toBe(1200);
  });

  it('keeps the saved length for the day and takes a changed option the next morning', () => {
    const night = createGameState(1, 1);
    Object.assign(night, { day: 2, phase: 'night' });
    for (const option of [2, null] as const) {
      const session = createSession(() => {}, { state: night, devShift: option });
      expect(session.snapshot().phase).toBe('night');
      expect(session.exportSave().state.devShift).toBe(1);
      // The night screen plans tomorrow with the option.
      expect(JSON.parse(session.nightSnapshot()).devShift).toBe(option);
      session.startNextDay();
      expect(session.exportSave().state).toMatchObject({ day: 3, devShift: option });
    }
    expect(createSession(() => {}, { devShift: 2 }).exportSave().state.devShift).toBe(2);
    expect(createSession(() => {}).exportSave().state.devShift).toBeNull();
  });

  it('refuses a saved length that is neither', () => {
    const state = createGameState(1);
    for (const devShift of [3, 0, '1', undefined]) {
      expect(readSnapshot(JSON.parse(JSON.stringify(createSnapshot({ ...state, devShift } as GameState, 1)))).ok).toBe(false);
    }
  });
});
