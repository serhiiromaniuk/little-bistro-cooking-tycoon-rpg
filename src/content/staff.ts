// Hired staff (TR §3.3 «T23 helper»). Wages are TUNE.
// Node may run content files directly, so keep this one free of runtime imports.
import type { Cell } from './layout.ts';

export type WorkerJob = 'clear' | 'wash';

export interface Worker {
  id: string;
  name: string;
  /** What he is called on the staff tab. */
  role: string;
  about: string;
  /** What one shift costs. */
  wageMinor: number;
  /** The skill that lets him be hired. */
  requires: string;
  /** The work he takes by himself, the first first. */
  jobs: readonly WorkerJob[];
  /** Where he stands in the morning. */
  startCell: Readonly<Cell>;
}

export const staff: readonly Worker[] = [
  { id: 'helper-1', name: 'Тарас', role: 'прибиральник і мийник',
    about: 'Сам прибирає брудні столи й миє посуд, у залі та на кухні. Не готує, не подає, не бере замовлень і грошей.',
    wageMinor: 12_000, requires: 'D11', jobs: ['clear', 'wash'], startCell: { x: 3, y: 6 } },
];

/** What is said over him on the way to a job; at it, the operation's own verb. */
export const errands: Readonly<Record<WorkerJob, string>> = { clear: 'іде прибирати', wash: 'іде мити' };

export const findWorker = (id: string) => staff.find(worker => worker.id === id);
