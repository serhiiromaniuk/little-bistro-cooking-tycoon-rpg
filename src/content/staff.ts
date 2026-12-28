// Hired staff (TR §3.3 «T23 helper», «T26 staff»). Wages are TUNE.
// Node may run content files directly, so keep this one free of runtime imports.
import type { Cell, ZoneId } from './layout.ts';

/** What a day's tally counts of them: tables cleared, wares carried to the sink or washed, dishes brought to the pass. */
export type WorkerJob = 'clear' | 'carry' | 'wash' | 'cook' | 'order' | 'deliver' | 'chop';
/** What a worker is at right now. A cook goes through the steps of a recipe and ends at the pass. */
export type WorkerOperation = 'clear' | 'shelve' | 'fetch' | 'drop' | 'wash' | 'stack' | 'take' | 'portion' | 'chop' | 'mix' | 'assemble' | 'heat' | 'pass' | 'order' | 'pickup' | 'deliver' | 'return';

export interface Worker {
  id: string;
  name: string;
  /** What he is called on the staff tab. */
  role: string;
  about: string;
  /** What one shift costs. */
  wageMinor: number;
  /** How many percent of the usual visitors come while he is on the shift; more than 100 is a gain. */
  demandPercent?: number;
  /** The skill that lets him be hired. */
  requires: string;
  /** The work he takes by himself, the first first. */
  jobs: readonly WorkerJob[];
  /** Where he stands in the morning. */
  startCell: Readonly<Cell>;
  /** The only zone he walks in; without it he crosses both. */
  zone?: ZoneId;
  /** The dishes a cook knows from the start. */
  dishes?: readonly string[];
  /** His picture in the atlas. */
  frame: string;
}

/** How long the cook leaves a new order to Lev while Lev is free to begin it: 20 s (TUNE). */
export const COOK_WAIT_TICKS = 200;
export const WAITER_TIP_MINOR = 2000;

/** What it costs to teach the cook one more dish (TUNE). */
export const LESSON_MINOR = 15_000;

export const staff: readonly Worker[] = [
  { id: 'helper-1', name: 'Тарас', role: 'прибиральник і носій посуду',
    about: 'Сам прибирає брудні столи, несе посуд на стійку, а зі стійки до мийки: ходить і залом, і кухнею. Не миє, не готує, не подає, не бере замовлень і грошей.',
    wageMinor: 12_000, requires: 'D11', jobs: ['clear', 'carry'], startCell: { x: 3, y: 6 }, frame: 'helper' },
  { id: 'waiter-1', name: 'Софія', role: 'офіціантка',
    about: 'Сама приймає замовлення і подає готові страви. За кожну її подачу гість залишає 20 ₴ чайових. Привітання та оплата залишаються за Мірою.',
    wageMinor: 22_000, demandPercent: 120, requires: 'D11', jobs: ['deliver', 'order'], zone: 'dining', startCell: { x: 7, y: 6 }, frame: 'waiter' },
  { id: 'cook-1', name: 'Остап', role: 'кухар',
    about: 'Готує знайомі страви й носить на видачу. Вільному Левові дає 20 с на замовлення. Поки Лев завершує страву, лишає йому перше замовлення на 20 с. З ним на зміні можна відкривати довгі дні. Не вітає, не подає, не бере грошей і не миє посуд.',
    wageMinor: 20_000, requires: 'F10', jobs: ['cook'], zone: 'kitchen', dishes: ['tea', 'toast', 'fried-eggs'], startCell: { x: 3, y: 4 }, frame: 'cook' },
  { id: 'assistant-1', name: 'Оля', role: 'помічниця кухаря',
    about: 'Нарізає заготовки в контейнери або миє посуд на кухні.',
    wageMinor: 18_000, demandPercent: 115, requires: 'F10', jobs: ['chop', 'wash'], zone: 'kitchen', startCell: { x: 3, y: 5 }, frame: 'assistant' },
];

/** What is said over a worker on the way to each job, and at it. */
export const errands: Readonly<Record<WorkerOperation, readonly [going: string, at: string]>> = {
  order: ['іде до гостя', 'приймає замовлення'],
  pickup: ['іде до видачі', 'бере страву'], deliver: ['несе гостю', 'подає страву'], return: ['повертає на видачу', 'ставить на видачу'],
  clear: ['іде прибирати', 'прибирає стіл'], shelve: ['несе посуд на стійку', 'ставить посуд'],
  fetch: ['іде по брудний посуд', 'бере посуд'], drop: ['несе посуд до мийки', 'ставить у мийку'], stack: ['іде до сушарки', 'складає посуд'], wash: ['іде мити', 'миє посуд'],
  take: ['іде по продукти', 'бере продукти'], portion: ['іде по заготовку', 'бере заготовку'],
  chop: ['іде різати', 'нарізає'], mix: ['іде замішувати', 'перемішує'], assemble: ['іде до стільниці', 'збирає'],
  heat: ['іде до плити', 'стежить за плитою'], pass: ['несе на видачу', 'ставить на видачу'],
};

export const findWorker = (id: string) => staff.find(worker => worker.id === id);

export const jobNames: Record<WorkerJob, string> = { clear: 'Прибирання столів', carry: 'Посуд зі стійки до мийки', wash: 'Миття посуду', cook: 'Приготування', order: 'Прийом замовлень', deliver: 'Подача страв', chop: 'Нарізання заготовок' };
