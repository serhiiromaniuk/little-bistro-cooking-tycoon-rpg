import { describe, expect, it } from 'vitest';
import { districtEvents, weathers } from '../../src/content/district';
import { guestTypes } from '../../src/content/guests';
import { demandOffsets, flow } from '../../src/core/demand';
import { demandPercent, type District } from '../../src/core/district';
import { drawArrivals, forecastFor } from '../../src/core/forecast';

const clear = weathers.find(weather => weather.id === 'clear')!;
const quiet: District = { weather: clear, event: null };

describe('district demand forecast', () => {
  it('matches the current quiet demand totals, including partial shifts', () => {
    for (const ticks of [1200, 3600, 7200, 9600, 12000, 7350]) {
      const forecast = forecastFor(65, 3, 2, ticks, quiet);
      expect(Math.round(forecast.total)).toBe(demandOffsets(65, 3, 2, ticks).length);
      expect(forecast.byHour.reduce((sum, hour) => sum + hour.total, 0)).toBeCloseTo(forecast.total);
      for (const guest of guestTypes) expect(forecast.byType[guest.id]).toBeCloseTo(forecast.total * guest.weight / 100);
    }
  });

  it('applies every weather and event effect to the named hours and types', () => {
    for (const news of [...weathers, ...districtEvents]) {
      const district: District = 'weight' in news ? { weather: news, event: null } : { weather: clear, event: news };
      const forecast = forecastFor(65, 3, 100, 15 * 1200, district);
      for (const hour of forecast.byHour) {
        for (const guest of guestTypes) {
          const expected = flow(65, 3, 100, hour.hour * 60) * guest.weight / 100 * demandPercent(district, hour.hour * 60, guest.id) / 100;
          expect(hour.byType[guest.id]).toBeCloseTo(expected);
        }
      }
    }
  });

  it('keeps capacity after effects and preserves the affected type proportions', () => {
    const district = { weather: weathers.find(w => w.id === 'sunny')!, event: districtEvents.find(e => e.id === 'fair')! };
    const forecast = forecastFor(100, 20, 1, 7200, district);
    for (const hour of forecast.byHour) expect(hour.total).toBeLessThanOrEqual(1.8 + 1e-10);
    expect(forecast.byHour[1]!.byType.couple / forecast.byHour[1]!.byType.student).toBeCloseTo(15 * 165 / (30 * 135));
    expect(forecastFor(100, 20, 0, 7200, district).total).toBe(0);
  });

  it('draws reproducible arrivals whose 200-day means follow the forecast', () => {
    const district = { weather: weathers.find(w => w.id === 'rain')!, event: districtEvents.find(e => e.id === 'exams')! };
    const forecast = forecastFor(65, 3, 2, 7200, district);
    expect(drawArrivals(forecast, 42)).toEqual(drawArrivals(forecast, 42));
    const days = Array.from({ length: 200 }, (_, seed) => drawArrivals(forecast, seed));
    const arrivals = days.flat();
    expect(Math.abs(arrivals.length / 200 - forecast.total)).toBeLessThan(forecast.total * 0.05);
    for (const hour of forecast.byHour) {
      const count = arrivals.filter(a => a.tick > hour.startTick && a.tick <= hour.startTick + hour.ticks).length;
      expect(Math.abs(count / 200 - hour.total)).toBeLessThan(hour.total * 0.05);
    }
    for (const guest of guestTypes) {
      const count = arrivals.filter(a => a.type === guest.id).length;
      expect(Math.abs(count / 200 - forecast.byType[guest.id])).toBeLessThanOrEqual(3 * Math.sqrt(forecast.byType[guest.id] / 200));
    }
    expect(arrivals.every(a => a.tick >= 1 && a.tick <= 7200)).toBe(true);
  });
});
