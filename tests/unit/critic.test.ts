import { describe, expect, it } from 'vitest';
import { dispatch, type Command } from '../../src/core/commands';
import { CRITIC_PRAISE, CRITIC_WEIGHT, criticVisit, PRAISE_DAYS } from '../../src/core/critic';
import { beginEvening, eveningReport } from '../../src/core/day';
import { districtOf } from '../../src/core/district';
import { advanceGuests, dayForecast, demandPlan, planDay } from '../../src/core/guests';
import { refuseOrder, takeOrderAtTable, useTarget } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { reputationAfter, type Review } from '../../src/core/reviews';
import { serviceTicks } from '../../src/core/shift';
import { createGameState, type GameState } from '../../src/core/state';
import { explanationOf } from '../../src/core/story';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { plated, takeWares } from './waiting';

const run = (state: GameState, command: Command) => expect(dispatch(state, createPauseController(), command)).toMatchObject({ accepted: true });
const mira = (state: GameState) => state.characters[1]!;

/** A seed and a day from Day 8 with the critic's news. */
const [SEED, DAY] = (() => {
  for (let seed = 1; ; seed++) for (let day = 8; day < 30; day++) if (districtOf(seed, day).event?.id === 'critic') return [seed, day] as const;
})();

function service(seed: number = SEED, day: number = DAY): GameState {
  const state = createGameState(seed);
  Object.assign(state, { day, phase: 'service' });
  return state;
}

function until(state: GameState, done: () => boolean): void {
  for (let i = 0; i < 2000 && !done(); i++) { state.tick++; advanceGuests(state); }
  expect(done()).toBe(true);
}

const criticOf = (state: GameState) => state.guests.find(guest => guest.type === 'critic')!;

/** Opens the day with the critic alone and brings them to a table. */
function seatCritic(state: GameState): string {
  planDay(state);
  state.arrivals = state.arrivals.filter(arrival => arrival.type === 'critic');
  expect(state.arrivals).toHaveLength(1);
  state.tick = state.arrivals[0]!.tick - 1;
  until(state, () => criticOf(state)?.phase === 'ordering');
  return criticOf(state).tableId!;
}

/** Takes the order, serves it fresh, worked by hand or left to itself, and takes the money. */
function serve(state: GameState, byHand: boolean): Review {
  const tableId = seatCritic(state);
  useTarget(state, mira(state), tableId);
  const food = plated(100, state.orders[0]!.dishId);
  mira(state).carrying = { ...food, boosted: byHand ? food.worked : 0, platedTick: state.tick };
  takeWares(state);
  useTarget(state, mira(state), tableId);
  until(state, () => criticOf(state).phase === 'paying');
  useTarget(state, mira(state), 'cash-desk');
  // The house empties before the evening.
  state.guests = [];
  return state.reviews.find(review => review.type === 'critic')!;
}

/** A visit that earns praise: a mastered dish made by hand in a cosy room. */
function praise(state: GameState): Review {
  state.items.push('plant', 'lamp', 'record-player');
  state.mastery['fried-eggs'] = 20;
  return serve(state, true);
}

describe('the critic’s visit', () => {
  it('is one guest more on the day of the news, on the same seeded tick as the plan', () => {
    for (let seed = 1; seed < 40; seed++) {
      for (let day = 1; day < 20; day++) {
        const state = service(seed, day);
        const expected = districtOf(seed, day).event?.id === 'critic' ? 1 : 0;
        const visit = criticVisit(seed, day, serviceTicks(state));
        const planned = demandPlan(state, serviceTicks(state));
        planDay(state);
        const came = state.arrivals.filter(arrival => arrival.type === 'critic');
        expect(came, `seed ${seed}, day ${day}`).toHaveLength(expected);
        if (!visit) continue;
        expect(planned).toContain(visit.tick);
        expect(came[0]!.budgetMinor).toBeGreaterThanOrEqual(25_000);
        expect(new Set(state.arrivals.map(arrival => arrival.tick)).size).toBe(state.arrivals.length);
        expect(new Set(state.arrivals.map(arrival => arrival.id)).size).toBe(state.arrivals.length);
      }
    }
  });

  it('asks for the best mastered dish of the menu, and for the next one when that cannot be had', () => {
    const state = service();
    state.mastery = { toast: 9, 'fried-eggs': 3 };
    useTarget(state, mira(state), seatCritic(state));
    expect(state.orders[0]!.dishId).toBe('toast');

    const short = service();
    short.mastery = { toast: 9, 'fried-eggs': 3 };
    short.batches = short.batches.filter(batch => batch.ingredientId !== 'bread');
    takeOrderAtTable(short, seatCritic(short));
    expect(short.orders[0]!.dishId).toBe('fried-eggs');
    expect(criticOf(short).substituted).toBe(true);
  });

  it('is explained once, from the morning of the day', () => {
    const state = service();
    state.phase = 'morning';
    state.story.learned.push('open');
    expect(explanationOf(state)).toBe('critic');
    run(state, { type: 'SKIP_HINT', lessonId: 'critic' });
    expect(explanationOf(state)).not.toBe('critic');
  });
});

describe('the critic’s review', () => {
  it('weighs like several ordinary ones', () => {
    const ordinary = Array.from({ length: CRITIC_WEIGHT }, () => ({ score: 100 }));
    expect(reputationAfter(6500, [{ score: 100, type: 'critic' }, { score: 40 }])).toBe(reputationAfter(6500, [...ordinary, { score: 40 }]));
  });

  it('judges mostly quality and prints what pleased and what did not', () => {
    const passive = plain(), skilled = service();
    const review = praise(skilled);
    expect(review.dishId).toBe('fried-eggs');
    expect(review.score).toBeGreaterThanOrEqual(CRITIC_PRAISE);
    expect(review.score - passive.score).toBeGreaterThan(10);
    skilled.phase = 'closing';
    beginEvening(skilled, []);
    expect(eveningReport(skilled).critic).toMatchObject({ praised: true, dishId: 'fried-eggs', displeased: [] });
    expect(skilled.criticPraiseDay).toBe(DAY);
  });

  it('when bad costs no more than a day of equally bad guests, and brings nobody', () => {
    const state = service();
    refuseOrderOf(state);
    const review = state.reviews[0]!;
    state.phase = 'closing';
    beginEvening(state, []);
    expect(eveningReport(state).critic).toMatchObject({ praised: false, dishId: null });
    expect(state.criticPraiseDay).toBeNull();
    expect(state.reputation).toBe(reputationAfter(6500, [{ score: review.score }]));
  });

  it('brings more gourmets for the three days after praise, and no longer', () => {
    const state = service();
    praise(state);
    state.phase = 'closing';
    beginEvening(state, []);
    const gourmets = (day: number, praiseDay: number | null) => {
      const later = { ...state, day, criticPraiseDay: praiseDay };
      return dayForecast(later, serviceTicks(later)).byType.gourmet;
    };
    for (let day = DAY + 1; day <= DAY + PRAISE_DAYS + 1; day++) {
      const more = gourmets(day, DAY) / gourmets(day, null);
      if (day <= DAY + PRAISE_DAYS) expect(more, `day ${day}`).toBeGreaterThan(1.4);
      else expect(more, `day ${day}`).toBe(1);
    }
  });

  it('and the praise survive a save', () => {
    const state = service();
    praise(state);
    const restore = (from: GameState) => {
      const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(from, 1, '2026-12-26T12:00:00.000Z'))));
      expect(read.ok).toBe(true);
      return read.ok ? read.snapshot.state : from;
    };
    const during = restore(state);
    expect(during.reviews).toEqual(state.reviews);
    state.phase = 'closing';
    beginEvening(state, []);
    during.phase = 'closing';
    beginEvening(during, []);
    const evening = restore(during);
    expect(evening.criticPraiseDay).toBe(DAY);
    expect(eveningReport(evening).critic).toEqual(eveningReport(state).critic);
    run(evening, { type: 'GO_TO_NIGHT' });
    run(evening, { type: 'START_NEXT_DAY' });
    expect(restore(evening).criticPraiseDay).toBe(DAY);
  });
});

/** The same dish as the praised one, left to cook itself in a bare room. */
function plain(): Review {
  return serve(service(), false);
}

function refuseOrderOf(state: GameState): void {
  useTarget(state, mira(state), seatCritic(state));
  refuseOrder(state, state.orders[0]!.id);
}
