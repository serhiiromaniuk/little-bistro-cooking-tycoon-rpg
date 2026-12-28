// What can break in the kitchen (TR §3.3 «T36 district rules»). Numbers are TUNE.
// Node may run content files directly, so keep this one free of runtime imports.

/** A layout entry, or the dishwasher, which stands at the sink. */
export type FaultId = 'stove' | 'stove2' | 'cutting-board' | 'counter' | 'sink' | 'dishwasher';

export interface Fault {
  id: FaultId;
  /** The equipment that has to be owned for it to break. */
  needs?: string;
  headline: string;
  /** What is said the evening before. */
  forecast: string;
  /** What the repair costs, somewhere between these, in whole tens of hryvnias. */
  repairMinor: { from: number; to: number };
  /**
   * What does the whole work instead: then the broken thing cannot be used at all. It counts only
   * with its `item` owned, or always without one.
   */
  standIn?: { item?: string; text: string };
  /** Without a stand-in the broken thing still works, only slower. */
  slowText?: string;
}

export const faults: readonly Fault[] = [
  { id: 'stove', headline: 'Барахлить плита', forecast: 'Плита іскрить: завтра з нею буде клопіт.', repairMinor: { from: 20_000, to: 40_000 },
    standIn: { item: 'second-burner', text: 'Нове на плиту не поставити, але друга конфорка працює.' }, slowText: 'Плита гріє слабко: усе на ній готується довше.' },
  { id: 'stove2', needs: 'second-burner', headline: 'Не розпалюється друга конфорка', forecast: 'Друга конфорка блимає: завтра може не розпалитися.', repairMinor: { from: 15_000, to: 30_000 },
    standIn: { text: 'Перша плита гріє як завжди.' } },
  { id: 'cutting-board', headline: 'Затупився ніж і хитається дошка', forecast: 'Ніж уже ледве ріже: завтра нарізати буде важко.', repairMinor: { from: 8_000, to: 15_000 },
    slowText: 'Нарізати можна, тільки повільніше.' },
  { id: 'counter', headline: 'Розхиталася стільниця', forecast: 'Стільниця скрипить: завтра доведеться працювати обережно.', repairMinor: { from: 10_000, to: 20_000 },
    slowText: 'Збирати й викладати страви можна, тільки повільніше.' },
  { id: 'sink', headline: 'Засмітилася мийка', forecast: 'Вода в мийці ледве сходить: завтра вона засмітиться.', repairMinor: { from: 10_000, to: 25_000 },
    slowText: 'Мити посуд можна, тільки повільніше.' },
  { id: 'dishwasher', needs: 'dishwasher', headline: 'Не запускається посудомийка', forecast: 'Посудомийка гуркоче: завтра може не запуститися.', repairMinor: { from: 25_000, to: 50_000 },
    standIn: { text: 'Посуд можна мити руками в мийці.' } },
];
