import { describe, expect, it } from 'vitest';
import { dayStream, districtOf } from '../../src/core/district';
import { drawArrivals, forecastFor } from '../../src/core/forecast';
import { dayForecast, demandPlan, planDay } from '../../src/core/guests';
import { createGameState } from '../../src/core/state';
import { serviceTicks } from '../../src/core/shift';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const fixture = (seed: number, day: number) => {
  const state = createGameState(seed);
  state.day = day;
  state.phase = 'service';
  return state;
};

describe('district service planning', () => {
  it('forecasts and draws extra demand only once the larger hall is finished', () => {
    const state = fixture(7, 8);
    const ticks = serviceTicks(state);
    const before = dayForecast(state, ticks).total;
    state.works = { projectId: 'larger-hall', daysLeft: 1 };
    expect(dayForecast(state, ticks).total).toBe(before);
    state.works.daysLeft = 0;
    const forecast = dayForecast(state, ticks);
    expect(forecast.total).toBeGreaterThan(before * 1.4);
    planDay(state);
    expect(Math.abs(state.arrivals.filter(a => a.type !== 'regular' && a.type !== 'critic').length - forecast.total)).toBeLessThan(1.01);
    state.works = null;
    state.built = ['larger-hall'];
    expect(dayForecast(state, ticks).total).toBe(forecast.total);
  });
  it('draws more guests only while Sofia or Olia is on the shift', () => {
    const state = fixture(7, 8);
    // Six tables, so that the ceiling of guests a table takes stays out of the way.
    state.built = ['larger-hall'];
    const ticks = serviceTicks(state);
    const alone = dayForecast(state, ticks).total;
    const worker = (id: string) => ({ id, works: true, xp: 0, level: 1, jobs: [], cell: { x: 0, y: 0 }, walk: null, task: null, carrying: null });
    state.staff = [worker('helper-1')];
    expect(dayForecast(state, ticks).total).toBe(alone);
    state.staff.push(worker('waiter-1'));
    const withSofia = dayForecast(state, ticks).total;
    expect(withSofia).toBeCloseTo(alone * 1.2);
    planDay(state);
    expect(Math.abs(state.arrivals.filter(a => a.type !== 'regular' && a.type !== 'critic').length - withSofia)).toBeLessThan(1.01);
    state.staff.push(worker('assistant-1'));
    expect(dayForecast(state, ticks).total).toBeCloseTo(alone * 1.2 * 1.15);
    state.staff[1]!.works = false;
    expect(dayForecast(state, ticks).total).toBeCloseTo(alone * 1.15);
  });
  it.each(['rain', 'fair'])('draws the type and hourly rates of a %s day', kind => {
    const seed = Array.from({ length: 1000 }, (_, i) => i + 1).find(i => {
      const d = districtOf(i, 8);
      return kind === 'rain' ? d.weather.id === 'rain' : d.event?.id === 'fair';
    })!;
    const state = fixture(seed, 8);
    const forecast = forecastFor(state.reputation / 100, state.menu.length, 2, serviceTicks(state), districtOf(seed, 8), 'lateWeight');
    const draw = drawArrivals(forecast, dayStream(seed, 8, 0x4272c0de).rngState);
    planDay(state);
    // The regular is one more, outside the district's draw.
    const drawn = state.arrivals.filter(arrival => arrival.type !== 'regular');
    expect(drawn.map(({ tick, type }) => ({ tick, type }))).toEqual(draw);
    expect(state.arrivals.map(a => a.tick)).toEqual(demandPlan(state, serviceTicks(state)));
    expect(Math.abs(drawn.length - forecast.total)).toBeLessThan(1);
    for (const hour of forecast.byHour) {
      const actual = drawn.filter(a => a.tick > hour.startTick && a.tick <= hour.startTick + hour.ticks);
      expect(Math.abs(actual.length - hour.total)).toBeLessThan(1.01);
    }
  });

  it('keeps the first week independent of district weather and preserves the scripted guest', () => {
    const first = fixture(1, 1); planDay(first);
    expect(first.arrivals[0]).toMatchObject({ id: 'g1-1', tick: 20, type: 'grandma', returnsDishes: true });
    const seventh = fixture(2, 7);
    const offsets = demandPlan(seventh, serviceTicks(seventh));
    planDay(seventh);
    expect(seventh.arrivals).toHaveLength(offsets.length);
    expect(seventh.arrivals.every((a, i) => a.tick >= offsets[i]! && a.tick <= offsets[i]! + 199)).toBe(true);
  });

  it('replays the same arrivals after reloading a morning save', () => {
    const state = createGameState(87);
    state.day = 8;
    const result = readSnapshot(createSnapshot(state, 1));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const restored = result.snapshot.state;
    state.phase = restored.phase = 'service';
    planDay(state); planDay(restored);
    expect(restored.arrivals).toEqual(state.arrivals);
    expect(restored.rngState).toBe(state.rngState);
  });
});
