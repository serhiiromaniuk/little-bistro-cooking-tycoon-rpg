// What the district brings on a day (TR §3.3 «T36 district rules»): a pure function of the run's seed and the day.
import { districtEvents, QUIET_WEATHER, weathers, type DistrictEvent, type Weather } from '../content/district.ts';
import type { GuestTypeId } from '../content/guests.ts';
import { drawInt } from './rng.ts';

/** The first day with weather and news; the week before it is the story's. */
export const DISTRICT_FROM_DAY = 8;
/** Days without a major event that separate two of them. */
export const MAJOR_CLEAR_DAYS = 3;
/** Chances of a day's news in percent; the rest is a quiet day. */
const MAJOR_CHANCE = 20;
const MINOR_CHANCE = 45;

export interface District {
  weather: Weather;
  event: DistrictEvent | null;
}

const quiet = weathers.find(({ id }) => id === QUIET_WEATHER)!;
const majors = districtEvents.filter(({ major }) => major);
const minors = districtEvents.filter(({ major }) => !major);
const weatherTotal = weathers.reduce((sum, { weight }) => sum + weight, 0);

const STREAM = 0x5b1c7a3d;

/** A random stream for one day and one purpose, apart from `state.rngState`. */
export function dayStream(seed: number, day: number, purpose: number): { rngState: number } {
  const stream = { rngState: (seed ^ purpose) >>> 0 };
  stream.rngState = (drawInt(stream, 2 ** 32) + Math.imul(day, 0x9e3779b1)) >>> 0;
  stream.rngState = drawInt(stream, 2 ** 32);
  return stream;
}

/** A day's weather alone. It depends on no other day, so it is cheap enough to ask every tick. */
export function weatherOf(seed: number, day: number): Weather {
  return day < DISTRICT_FROM_DAY ? quiet : drawWeather(dayStream(seed, day, STREAM));
}

/** The first draw of a day's stream. */
function drawWeather(stream: { rngState: number }): Weather {
  let roll = drawInt(stream, weatherTotal);
  return weathers.find(({ weight }) => (roll -= weight) < 0)!;
}

/** Tomorrow's forecast is `districtOf(seed, day + 1)`. */
export function districtOf(seed: number, day: number): District {
  return districtDays(seed, day)[day - 1] ?? { weather: quiet, event: null };
}

/** Every day from the first to `lastDay`, in order. */
export function districtDays(seed: number, lastDay: number): District[] {
  const days: District[] = Array.from({ length: Math.min(lastDay, DISTRICT_FROM_DAY - 1) }, () => ({ weather: quiet, event: null }));
  let lastMajor = -Infinity;
  // Every earlier day is replayed, because what may happen depends on what already has.
  for (let current = DISTRICT_FROM_DAY; current <= lastDay; current++) {
    const stream = dayStream(seed, current, STREAM);
    const weather = drawWeather(stream);
    const news = drawInt(stream, 100);
    let event: DistrictEvent | null = null;
    if (news < MAJOR_CHANCE) {
      // A major event that comes too soon leaves the day quiet.
      if (current - lastMajor > MAJOR_CLEAR_DAYS) {
        event = majors[drawInt(stream, majors.length)]!;
        lastMajor = current;
      }
    } else if (news < MAJOR_CHANCE + MINOR_CHANCE) {
      // The paper does not print yesterday's news again.
      const fresh = minors.filter(({ id }) => id !== days.at(-1)!.event?.id);
      event = fresh[drawInt(stream, fresh.length)]!;
    }
    days.push({ weather, event });
  }
  return days;
}

/** Demand of a guest type at a minute of the day, in percent of an ordinary one. */
export function demandPercent({ weather, event }: District, minute: number, guest: GuestTypeId): number {
  const hour = Math.floor(minute / 60);
  return [...weather.effects, ...event?.effects ?? []]
    .filter(effect => (!effect.guest || effect.guest === guest) && (!effect.hours || (hour >= effect.hours.from && hour < effect.hours.to)))
    .reduce((percent, effect) => percent + effect.percent, 100);
}
