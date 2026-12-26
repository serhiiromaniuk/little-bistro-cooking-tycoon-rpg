import { describe, expect, it } from 'vitest';
import { dispatch, type Command } from '../../src/core/commands';
import { dayStream, districtOf } from '../../src/core/district';
import { drawArrivals } from '../../src/core/forecast';
import { dayForecast } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { serviceTicks } from '../../src/core/shift';
import { createGameState, type GameState } from '../../src/core/state';

const run = (state: GameState, command: Command) => expect(dispatch(state, createPauseController(), command)).toMatchObject({ accepted: true });

/** A night with the hall being built: what D08 forecasts then, and what the core plans in the morning. */
function nightThenDay(seed: number, day: number, daysLeft: number) {
  const state = createGameState(seed);
  Object.assign(state, { day, phase: 'night', works: { projectId: 'larger-hall', daysLeft } });
  const tomorrow = { ...state, day: day + 1 };
  const forecast = dayForecast(tomorrow, serviceTicks(tomorrow));
  run(state, { type: 'START_NEXT_DAY' });
  run(state, { type: 'OPEN_BISTRO' });
  return { state, forecast, // The regular is one more, outside the district's draw.
    arrivals: state.arrivals.filter(arrival => arrival.type !== 'regular').map(arrival => ({ tick: arrival.tick - state.phaseStartTick, type: arrival.type })) };
}

describe('D08 forecast', () => {
  const rainy = Array.from({ length: 1000 }, (_, i) => i + 1).find(seed => districtOf(seed, 9).weather.id === 'rain')!;

  it('is what the core plans a shortened district day from', () => {
    const { state, forecast, arrivals } = nightThenDay(rainy, 8, 2);
    expect(serviceTicks(state)).toBe(5400);
    expect(forecast.byHour.map(hour => hour.ticks)).toEqual([1200, 1200, 1200, 1200, 600]);
    expect(arrivals).toEqual(drawArrivals(forecast, dayStream(rainy, 9, 0x4272c0de).rngState));
  });

  it('counts the new tables from the morning they open', () => {
    const building = nightThenDay(rainy, 8, 2), built = nightThenDay(rainy, 8, 0);
    expect(built.state.built).toEqual(['larger-hall']);
    expect(built.forecast.total).toBeGreaterThan(building.forecast.total);
    expect(built.arrivals).toEqual(drawArrivals(built.forecast, dayStream(rainy, 9, 0x4272c0de).rngState));
  });

  it('gives the number of guests of a shortened day in the quiet first week', () => {
    const { forecast, arrivals } = nightThenDay(1, 3, 2);
    expect(arrivals).toHaveLength(Math.round(forecast.total));
  });
});
