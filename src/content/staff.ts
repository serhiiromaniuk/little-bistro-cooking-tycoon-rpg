// Hired staff (TR §3.3 «T23 helper»). Wages are TUNE.
// Node may run content files directly, so keep this one free of runtime imports.
import type { Cell } from './layout.ts';

export type WorkerJob = 'clear' | 'wash';

export interface Worker {
  id: string;
  name: string;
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
  { id: 'helper-1', name: 'Тарас', wageMinor: 12_000, requires: 'D11', jobs: ['clear', 'wash'], startCell: { x: 3, y: 6 } },
];

export const findWorker = (id: string) => staff.find(worker => worker.id === id);
