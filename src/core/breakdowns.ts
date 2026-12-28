// What breaks on a day (TR §3.3 «T36 district rules»): a pure function of the run's seed, the day and
// the equipment owned. A breakdown is a major negative event and keeps its distance from the district's.
import { faults, type Fault, type FaultId } from '../content/breakdowns.ts';
import { dayStream, DISTRICT_FROM_DAY, districtDays, MAJOR_CLEAR_DAYS } from './district.ts';
import { drawInt } from './rng.ts';
import { fixHolds, stationChange, statPercent } from './modifications.ts';
import { stationStats, type ModStation } from '../content/modifications.ts';
import { stoveSlots, type GameState } from './state.ts';
import type { StoveSlot } from '../content/layout.ts';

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

let cachedKey = '';
let cached: Breakdown | null = null;

/** `breakdownOf`, remembered: every tick and frame asks about the day being played. */
function faultOf({ seed, day, items }: Pick<GameState, 'seed' | 'day' | 'items'>): Breakdown | null {
  const key = `${seed}:${day}:${items.includes('second-burner')}:${items.includes('dishwasher')}`;
  if (key !== cachedKey) {
    cachedKey = key;
    cached = breakdownOf(seed, day, items);
  }
  return cached;
}

type Today = Pick<GameState, 'seed' | 'day' | 'items' | 'repairTick' | 'tick' | 'patchTicks'>;

/** What is broken now: the day's fault until it is repaired. */
export function activeBreakdown(state: Today): Breakdown | null {
  return state.repairTick === null ? faultOf(state) : null;
}

export function patchActive(state: Today): boolean {
  return fixHolds(state.patchTicks.at(-1) ?? null, state.tick);
}

/** The layout entry where a fault shows: the dishwasher stands at the sink. */
export const stationOf = (id: FaultId): string => id === 'dishwasher' ? 'sink' : id;

/** Whether this thing cannot be used at all today. */
export function isOut(state: Today, id: FaultId): boolean {
  const broken = activeBreakdown(state);
  return !patchActive(state) && broken?.mode === 'out' && broken.fault.id === id;
}

/** Whether work at this station is slowed now. */
export function isSlow(state: Today, targetId: string): boolean {
  const broken = activeBreakdown(state);
  return !patchActive(state) && broken?.mode === 'slow' && broken.fault.id === targetId;
}

/** The stoves that can be used. */
export function workingStoves(state: Today): StoveSlot[] {
  return stoveSlots(state.items).filter(slot => !isOut(state, slot));
}

/** The tick until which this stove heats weakly: its repair, `Infinity` without one, 0 for a sound stove. */
export function stoveSlowUntil(state: Today, slot: StoveSlot): number {
  const broken = faultOf(state);
  return broken?.fault.id === slot ? state.repairTick ?? Infinity : 0;
}

/**
 * What becomes of what is already on or in the broken thing, for the player: nothing is lost. Null
 * when there is nothing there, or the fault is repaired or patched.
 */
export function keptLoad(state: Today & Pick<GameState, 'stations' | 'dishwasher' | 'wares'>): string | null {
  const broken = activeBreakdown(state);
  if (!broken || patchActive(state)) return null;
  const { id } = broken.fault;
  if (id === 'stove' || id === 'stove2') return state.stations[id] ? 'Страва на ній не пропала: доготується, тільки повільніше. Зніми, коли буде готова.' : null;
  if (id === 'dishwasher') {
    if (!state.dishwasher) return null;
    return state.dishwasher.remaining ? 'Посуд у машині домиється. Коли буде готовий, вийми й склади його.' : 'Чистий посуд у машині не пропав: його можна вийняти й скласти.';
  }
  return id === 'sink' && state.wares.plate.dirty + state.wares.cup.dirty ? 'Посуд у мийці лишається: його можна мити, тільки довше.' : null;
}

/** What the player is told of a fault, with what still works. */
export const faultText = ({ fault, stillWorks }: Breakdown): string => `${fault.headline}. ${stillWorks}`;

/**
 * Whole progress gained this tick, preserving fractional speed over time without saving it. The
 * station's fitting (D09) depends on whether a stroke's boost lasts, and adds to a breakdown's slowing
 * and to what a skill hastens.
 */
export function handWorkRate(state: Today & Pick<GameState, 'tick' | 'fitted' | 'skills'>, targetId: string, rate: number, boosted = false): number {
  // A target that takes no fitting, like a table, has none.
  const change = (isSlow(state, targetId) ? SLOW_PERCENT - 100 : 0) + (targetId in stationStats ? stationChange(state.skills) : 0);
  const percent = statPercent(state.fitted, targetId as ModStation, boosted ? 'hand' : 'left', change);
  const effective = rate * (100 / percent);
  // The small margin keeps a whole total from falling short by the rounding of a fraction.
  return Math.floor((state.tick + 1) * effective + 1e-6) - Math.floor(state.tick * effective + 1e-6);
}
