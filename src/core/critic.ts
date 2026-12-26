// The restaurant critic (GDD §11): one named guest on the day of the `critic` news. All numbers are TUNE.
import { guestTypes } from '../content/guests.ts';
import { dayStream, districtOf } from './district.ts';
import { drawInt } from './rng.ts';

/** How many ordinary reviews the critic's one weighs. */
export const CRITIC_WEIGHT = 5;
/** A review from this score up is praise. */
export const CRITIC_PRAISE = 85;
/** How long praise is remembered, and how many more gourmets it brings meanwhile, in percent. */
export const PRAISE_DAYS = 3;
export const PRAISE_GOURMET_PERCENT = 60;

const STREAM = 0x71c3a98f;

/** The critic's visit on `day`, with the tick from opening, or null on a day without the news. */
export function criticVisit(seed: number, day: number, duration: number) {
  if (districtOf(seed, day).event?.id !== 'critic') return null;
  const { budgetMin, budgetMax, returnChance } = guestTypes.find(type => type.id === 'critic')!;
  const stream = dayStream(seed, day, STREAM);
  return { tick: 1 + drawInt(stream, Math.floor(duration * 2 / 3)), budgetMinor: budgetMin + drawInt(stream, budgetMax - budgetMin + 1),
    returnsDishes: drawInt(stream, 100) < returnChance };
}

/** Whether `day` still has the gourmets that a praise printed on `praiseDay` brings. */
export const praiseHolds = (praiseDay: number | null, day: number): boolean =>
  praiseDay !== null && day > praiseDay && day <= praiseDay + PRAISE_DAYS;
