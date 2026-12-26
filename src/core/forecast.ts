// Demand and arrivals share the same hourly, type-specific rates.
import { guestTypes, type GuestTypeId } from '../content/guests.ts';
import { flow } from './demand.ts';
import { demandPercent, type District } from './district.ts';
import { drawInt } from './rng.ts';
import { TICKS_PER_GAME_HOUR } from './shift.ts';

export type TypeCounts = Record<GuestTypeId, number>;
export interface ForecastHour { hour: number; startTick: number; ticks: number; total: number; byType: TypeCounts }
export interface Forecast { total: number; byType: TypeCounts; byHour: ForecastHour[] }
export interface ForecastArrival { tick: number; type: GuestTypeId }

const emptyCounts = (): TypeCounts => Object.fromEntries(guestTypes.map(({ id }) => [id, 0])) as TypeCounts;

/** Which share of the guest types holds: `lateWeight` from Day 8. */
export type Share = 'weight' | 'lateWeight';

/**
 * Expected guests from 09:00, without the regular and the critic. Reputation uses the same 0–100 scale as flow.
 * `praise` is how many more gourmets the critic's praise brings, in percent.
 */
export function forecastFor(reputation: number, menuSize: number, tables: number, serviceTicks: number, district: District, share: Share = 'weight', praise = 0, demandScale = 1, attraction = 1): Forecast {
  const byType = emptyCounts();
  const byHour: ForecastHour[] = [];
  let total = 0;
  for (let startTick = 0; startTick < serviceTicks; startTick += TICKS_PER_GAME_HOUR) {
    const ticks = Math.min(TICKS_PER_GAME_HOUR, serviceTicks - startTick);
    const hour = 9 + startTick / TICKS_PER_GAME_HOUR;
    const base = flow(reputation, menuSize, tables, hour * 60, attraction);
    const raw = guestTypes.map(guest => base * guest[share] / 100 * demandPercent(district, hour * 60, guest.id) / 100 * (guest.id === 'gourmet' ? 1 + praise / 100 : 1));
    const rawTotal = raw.reduce((sum, value) => sum + value, 0);
    const scale = rawTotal > 0 ? Math.min(1, 1.8 * tables / rawTotal) * ticks / TICKS_PER_GAME_HOUR * demandScale : 0;
    const hourlyTypes = emptyCounts();
    guestTypes.forEach((guest, i) => { hourlyTypes[guest.id] = raw[i]! * scale; byType[guest.id] += hourlyTypes[guest.id]; });
    const hourlyTotal = rawTotal * scale;
    total += hourlyTotal;
    byHour.push({ hour, startTick, ticks, total: hourlyTotal, byType: hourlyTypes });
  }
  return { total, byType, byHour };
}

/** Seeded systematic sampling gives each tick and type the expectation in the forecast. */
export function drawArrivals(forecast: Forecast, seed: number): ForecastArrival[] {
  const rng = { rngState: seed >>> 0 };
  const random = () => drawInt(rng, 2 ** 32) / 2 ** 32;
  let threshold = random();
  let cumulative = 0;
  const arrivals: ForecastArrival[] = [];
  for (const hour of forecast.byHour) {
    const end = cumulative + hour.total;
    while (threshold < end) {
      const fraction = (threshold - cumulative) / hour.total;
      const tick = hour.startTick + Math.min(hour.ticks, Math.floor(fraction * hour.ticks) + 1);
      let roll = random() * hour.total;
      const type = guestTypes.find(guest => (roll -= hour.byType[guest.id]) < 0)!.id;
      arrivals.push({ tick, type });
      threshold += 1;
    }
    cumulative = end;
  }
  return arrivals;
}
