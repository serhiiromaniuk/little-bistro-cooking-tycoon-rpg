// D09 «А якщо прикрутити ось це?» and D10 «Це не баг, це особливість» (TR §3.3 «T29 modifications»).
// Numbers are TUNE. Node runs this file directly for validate:content, so keep it free of runtime imports.
import type { FaultId } from './breakdowns.ts';

/** The things that can break are the ones that can be tinkered with. */
export type ModStation = FaultId;

/**
 * `hand` and `left` are the time of station work while a stroke's boost lasts and without it,
 * `heating` the time on the stove until ready, `window` how long a dish then takes to spoil,
 * `cycle` and `load` the time and size of a dishwasher batch. All are percentages of the base.
 */
export type ModStat = 'hand' | 'left' | 'heating' | 'window' | 'cycle' | 'load';

/** GDD §9: nothing goes below half or above double of its base. */
export const MIN_PERCENT = 50;
export const MAX_PERCENT = 200;

/** For these more is better; for the others, all times, less is. */
export const MORE_IS_BETTER: readonly ModStat[] = ['window', 'load'];

/** What can be changed at each station. */
export const stationStats: Readonly<Record<ModStation, readonly ModStat[]>> = {
  stove: ['heating', 'window'],
  stove2: ['heating', 'window'],
  'cutting-board': ['hand', 'left'],
  counter: ['hand', 'left'],
  sink: ['hand', 'left'],
  dishwasher: ['cycle', 'load'],
};

export interface ModEffect {
  stat: ModStat;
  percent: number;
  /** What the player feels. */
  text: string;
}

export interface Modification {
  id: string;
  name: string;
  /** Where it fits; each of these stations takes its own. */
  stations: readonly ModStation[];
  priceMinor: number;
  gain: ModEffect;
  cost: ModEffect;
}

export const modifications: readonly Modification[] = [
  { id: 'turbo-burner', name: 'Турбопальник', stations: ['stove', 'stove2'], priceMinor: 45_000,
    gain: { stat: 'heating', percent: 70, text: 'Усе на плиті готується помітно швидше.' },
    cost: { stat: 'window', percent: 60, text: 'Готова страва згорає набагато швидше.' } },
  { id: 'flame-spreader', name: 'Розсікач полум’я', stations: ['stove', 'stove2'], priceMinor: 35_000,
    gain: { stat: 'window', percent: 160, text: 'Готова страва довго чекає і не псується.' },
    cost: { stat: 'heating', percent: 130, text: 'Усе на плиті готується довше.' } },
  { id: 'pendulum-knife', name: 'Ніж-маятник', stations: ['cutting-board'], priceMinor: 30_000,
    gain: { stat: 'hand', percent: 70, text: 'Під дотиками час нарізання скорочується з 2,5 до 1,8 с.' },
    cost: { stat: 'left', percent: 150, text: 'Без дотиків маятник заважає, і нарізання тягнеться.' } },
  { id: 'pedal-belt', name: 'Стрічка з педаллю', stations: ['counter'], priceMinor: 35_000,
    gain: { stat: 'left', percent: 70, text: 'Без дотиків збирати й перемішувати можна за 3,5 с замість 5 с.' },
    cost: { stat: 'hand', percent: 140, text: 'Під дотиками стрічка плутається, і збирати повільніше.' } },
  { id: 'drill-brush', name: 'Щітка на дрилі', stations: ['sink'], priceMinor: 25_000,
    gain: { stat: 'hand', percent: 60, text: 'Під дотиками миття займає 1,2 с замість 2 с.' },
    cost: { stat: 'left', percent: 140, text: 'Без дотиків дриль лише крутиться під ногами.' } },
  { id: 'double-rack', name: 'Другий поверх кошиків', stations: ['dishwasher'], priceMinor: 40_000,
    gain: { stat: 'load', percent: 150, text: 'За раз миється більше посуду.' },
    cost: { stat: 'cycle', percent: 140, text: 'Кожне миття триває довше.' } },
];

/** D10: a patch costs this share of the day's repair and holds so many game hours. */
export const temporaryFix = { costPercent: 25, holdHours: 2 } as const;
