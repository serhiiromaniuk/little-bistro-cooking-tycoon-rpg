// What breaks on a day (TR §3.3 «T36 district rules»): a pure function of the run's seed, the day and
// the equipment owned. A breakdown is a major negative event and keeps its distance from the district's.
import { faults, type Fault } from '../content/breakdowns.ts';
import { dayStream, DISTRICT_FROM_DAY, districtDays, MAJOR_CLEAR_DAYS } from './district.ts';
import { drawInt } from './rng.ts';

const STREAM = 0x2e9a41c7;
/** Chance in percent of a day that may have a breakdown. TUNE. */
const BREAKDOWN_CHANCE = 30;
/** How long work takes on a thing that still works, in percent. TUNE. */
export const SLOW_PERCENT = 150;
const REPAIR_STEP_MINOR = 1_000;

export interface Breakdown {
  fault: Fault;
  repairMinor: number;
  /** `out` cannot be used and something else does its work; `slow` takes `SLOW_PERCENT` of the time. */
  mode: 'out' | 'slow';
  /** What still works, for the player. */
  stillWorks: string;
}

/** Tomorrow's warning is `breakdownOf(seed, day + 1, items)`. */
export function breakdownOf(seed: number, day: number, items: readonly string[]): Breakdown | null {
  // District news comes first: a breakdown only fits where no major event is near, before or after.
  const district = districtDays(seed, day + MAJOR_CLEAR_DAYS);
  let last = -Infinity;
  for (let current = DISTRICT_FROM_DAY; current <= day; current++) {
    if (current - last <= MAJOR_CLEAR_DAYS) continue;
    if (district.slice(current - 1 - MAJOR_CLEAR_DAYS, current + MAJOR_CLEAR_DAYS).some(({ event }) => event?.major)) continue;
    const stream = dayStream(seed, current, STREAM);
    if (drawInt(stream, 100) >= BREAKDOWN_CHANCE) continue;
    last = current;
    if (current < day) continue;
    // The draw does not look at what is owned, so selling something never brings a new fault.
    const fault = faults[drawInt(stream, faults.length)]!;
    if (fault.needs && !items.includes(fault.needs)) return null;
    const { from, to } = fault.repairMinor;
    const repairMinor = from + drawInt(stream, (to - from) / REPAIR_STEP_MINOR + 1) * REPAIR_STEP_MINOR;
    const { standIn } = fault;
    return standIn && (!standIn.item || items.includes(standIn.item))
      ? { fault, repairMinor, mode: 'out', stillWorks: standIn.text }
      : { fault, repairMinor, mode: 'slow', stillWorks: fault.slowText! };
  }
  return null;
}

let cachedSeed = -1;
let cachedDay = -1;
let cachedHandFault: Breakdown | null = null;

/** Hand-work faults currently in play; stove and dishwasher faults await the rest of T36. */
export function handWorkBreakdown(seed: number, day: number): Breakdown | null {
  if (seed !== cachedSeed || day !== cachedDay) {
    cachedSeed = seed; cachedDay = day;
    const fault = breakdownOf(seed, day, []);
    cachedHandFault = fault && ['cutting-board', 'counter', 'sink'].includes(fault.fault.id) ? fault : null;
  }
  return cachedHandFault;
}

/** Whole progress gained this tick, preserving fractional speed over time without saving it. */
export function handWorkRate(seed: number, day: number, targetId: string, tick: number, rate: number): number {
  const slow = handWorkBreakdown(seed, day)?.fault.id === targetId;
  const effective = rate * (slow ? 100 / SLOW_PERCENT : 1);
  return Math.floor((tick + 1) * effective) - Math.floor(tick * effective);
}
