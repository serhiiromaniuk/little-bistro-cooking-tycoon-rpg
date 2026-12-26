// D05 (TR §3.3 «T26 shifts»): «Повна посадка» and «Зачинити раніше».
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { clockMinutes, step, type StepEvent } from '../../src/core/clock';
import { dispatch, type DomainEvent } from '../../src/core/commands';
import { eveningReport } from '../../src/core/day';
import { planDay } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { reputationAfter } from '../../src/core/reviews';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { DayReport } from '../../src/ui/DayReport';
import { awaitEggs, plated, takeWares } from './waiting';

const pause = createPauseController();

/** Day 2 in service with D05 learned and nobody in yet. */
function open(): GameState {
  const state = createGameState(1);
  Object.assign(state, { day: 2, phase: 'service', skills: ['D03', 'D04', 'D05'] });
  return state;
}

/** A save and a load; the loaded state must be the saved one. */
function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick} in ${state.phase}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

function run(state: GameState, until: (state: GameState) => boolean): StepEvent[] {
  const events: StepEvent[] = [];
  for (let i = 0; i < 9000 && !until(state); i++) expect(step(state, pause, events)).toBe(true);
  expect(until(state)).toBe(true);
  return events;
}

const lost = (events: readonly (StepEvent | DomainEvent)[]) => events.flatMap(event => event.type === 'GUEST_LEFT' ? [event.reason] : []);

describe('«Повна посадка»', () => {
  it('turns every new guest away with no review, and lets them in again once it is off', () => {
    const state = open();
    planDay(state);
    const planned = state.arrivals.length;
    expect(dispatch(state, pause, { type: 'SET_SEATING', stopped: true })).toMatchObject({ accepted: true, events: [{ type: 'SEATING_SET', stopped: true }] });
    expect(dispatch(state, pause, { type: 'SET_SEATING', stopped: true })).toMatchObject({ accepted: true, changed: false });
    const events = run(state, ({ arrivals }) => arrivals.length === planned - 3);
    expect(lost(events)).toEqual(['informed', 'informed', 'informed']);
    expect(state.guests).toEqual([]);
    expect(state.reviews).toEqual([]);
    expect(state.tally).toMatchObject({ arrived: 3, lost: { informed: 3 } });

    const loaded = reload(state);
    expect(loaded.seatingStopped).toBe(true);
    dispatch(loaded, pause, { type: 'SET_SEATING', stopped: false });
    run(loaded, ({ guests }) => guests.length === 1);
    expect(loaded.tally.lost.informed).toBe(3);
  });

  it('keeps who is already in, and comes down when service ends', () => {
    const state = open();
    awaitEggs(state);
    // The last stretch of the six hours, so the guest is still waiting when they run out.
    state.tick = 7100;
    dispatch(state, pause, { type: 'SET_SEATING', stopped: true });
    run(state, ({ phase }) => phase === 'closing');
    expect(state.seatingStopped).toBe(false);
    expect(state.guests).toHaveLength(1);
    reload(state);
  });
});

describe('«Зачинити раніше»', () => {
  it('sends home whoever has not ordered, with no review, and leaves the day one of reliability', () => {
    const state = open();
    planDay(state);
    run(state, ({ guests }) => guests.length === 2);
    const before = state.reputation;
    const result = dispatch(state, pause, { type: 'CLOSE_EARLY' });
    expect(result.accepted).toBe(true);
    expect(lost(result.events)).toEqual(['closed', 'closed']);
    expect(state).toMatchObject({ phase: 'closing', arrivals: [], reviews: [] });
    expect(dispatch(state, pause, { type: 'CLOSE_EARLY' })).toMatchObject({ accepted: false, reason: 'wrong-phase' });

    const loaded = reload(state);
    run(loaded, ({ phase }) => phase === 'evening');
    const evening = reload(loaded);
    expect(evening.reputation).toBe(reputationAfter(before, [{ score: 0 }]));
    const report = eveningReport(evening);
    expect(report).toMatchObject({ closedEarly: true, reviewCount: 1, groups: [] });
    expect(renderToStaticMarkup(createElement(DayReport, { name: 'Бістро', seed: 1, items: [], report, next: () => {} }))).toContain('Один відгук лише про надійність: 0 зі 100.');

    // Tomorrow starts clean, and keeps the count of the day that was closed early.
    dispatch(evening, pause, { type: 'GO_TO_NIGHT' });
    reload(evening);
    dispatch(evening, pause, { type: 'START_NEXT_DAY' });
    expect(evening).toMatchObject({ earlyCloseTicks: null, history: [{ reviewCount: 1 }] });
    reload(evening);
  });

  it('goes on from the time on the clock, not from the planned end', () => {
    const state = open();
    awaitEggs(state);
    run(state, ({ tick }) => tick === 1200);
    expect(clockMinutes(state)).toBe(10 * 60);
    dispatch(state, pause, { type: 'CLOSE_EARLY' });
    expect(clockMinutes(state)).toBe(10 * 60);
    run(state, ({ tick }) => tick === 1300);
    expect(clockMinutes(reload(state))).toBe(10 * 60 + 5);
  });

  it('lets an accepted order be served and paid', () => {
    const state = open();
    awaitEggs(state);
    dispatch(state, pause, { type: 'CLOSE_EARLY' });
    const mira = state.characters[1]!;
    mira.carrying = plated();
    takeWares(state);
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' }).accepted).toBe(true);
    const events = run(state, ({ phase }) => phase === 'evening');
    expect(events.filter(({ type }) => type === 'FOOD_SERVED' || type === 'ORDER_PAID').map(({ type }) => type)).toEqual(['FOOD_SERVED', 'ORDER_PAID']);
    expect(lost(events)).toEqual(['paid']);
    expect(eveningReport(reload(state))).toMatchObject({ reviewCount: 2, closedEarly: true });
  });

  it('judges an order dropped at the last call as always', () => {
    const state = open();
    awaitEggs(state);
    dispatch(state, pause, { type: 'CLOSE_EARLY' });
    run(state, ({ phase }) => phase === 'evening');
    expect(state.reviews).toMatchObject([{ scores: { reliability: 0 } }]);
    expect(eveningReport(state).reviewCount).toBe(2);
  });
});

it('asks for D05, a running service and no pause', () => {
  const state = open();
  state.skills = ['D03', 'D04'];
  for (const command of [{ type: 'CLOSE_EARLY' }, { type: 'SET_SEATING', stopped: true }] as const) {
    expect(dispatch(state, pause, command)).toMatchObject({ accepted: false, reason: 'skill-locked' });
    const paused = createPauseController();
    dispatch(state, paused, { type: 'PAUSE' });
    expect(dispatch(open(), paused, command)).toMatchObject({ accepted: false, reason: 'paused' });
    expect(dispatch({ ...open(), phase: 'morning' }, pause, command)).toMatchObject({ accepted: false, reason: 'wrong-phase' });
  }
});

it('refuses a save with a sign or an early close that could not be', () => {
  const read = (change: Partial<GameState>) => readSnapshot(JSON.parse(JSON.stringify(createSnapshot({ ...open(), ...change }, 1)))).ok;
  expect(read({ seatingStopped: true })).toBe(true);
  expect(read({ seatingStopped: true, skills: [] })).toBe(false);
  expect(read({ seatingStopped: true, phase: 'morning' })).toBe(false);
  expect(read({ earlyCloseTicks: 0 })).toBe(false);
  expect(read({ earlyCloseTicks: 100, phase: 'closing' })).toBe(true);
  expect(read({ earlyCloseTicks: 7200, phase: 'closing' })).toBe(false);
});
