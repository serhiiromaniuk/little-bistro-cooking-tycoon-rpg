// Work done by hand or passively at a station (TR §3.3, T11). All numbers are TUNE.
// Node runs this file directly for validate:content, so runtime imports keep their extensions.
import { layoutWith, projects } from './projects.ts';

/** Every table the room can have; one that is not there yet is never dirty and seats nobody. */
const tables: readonly string[] = Object.keys(layoutWith(projects).guestCells.seats);

export interface Operation {
  id: string;
  /** What the panel calls it, what a portrait says of the hero doing it, and what the pad asks for. */
  name: string;
  verb: string;
  prompt: string;
  /** Layout entries where it can be done; the task holds one of them until it ends. */
  stationIds: readonly string[];
  /** Progress units of one finished operation. */
  work: number;
  /** Average units per tick nobody helps with. */
  passiveRate: number;
  /** Average units per tick while a stroke's boost lasts. */
  boostRate: number;
  /** Ticks of boost one good stroke gives; strokes never stack. */
  boostTicks: number;
  /** The operation whose picture a hero's button shows for this one, when it has none of its own. */
  icon?: string;
}

export const operations: readonly Operation[] = [
  { id: 'take', name: 'Збір продуктів', verb: 'Бере продукти', prompt: 'Бере продукти', stationIds: ['fridge', 'dry-shelf', 'tea-corner'], work: 10, passiveRate: 1, boostRate: 1, boostTicks: 1, icon: 'carrying' },
  { id: 'chop', name: 'Нарізання', verb: 'Нарізає', prompt: 'Торкайся, щоб різати', stationIds: ['cutting-board'], work: 180, passiveRate: 3.6, boostRate: 7.2, boostTicks: 6 },
  { id: 'board', name: 'Дошка меню', verb: 'Пише меню', prompt: 'Торкайся, щоб писати', stationIds: ['entrance'], work: 240, passiveRate: 3, boostRate: 6, boostTicks: 6 },
  { id: 'wash', name: 'Миття посуду', verb: 'Миє посуд', prompt: 'Торкайся, щоб мити', stationIds: ['sink'], work: 180, passiveRate: 3, boostRate: 9, boostTicks: 5 },
  // The end of the washing (TR §3.3 «T55 ware»): always this long, and never worked by hand.
  { id: 'stack', name: 'Складання посуду', verb: 'Складає посуд', prompt: 'Складає посуд', stationIds: ['drainer'], work: 30, passiveRate: 3, boostRate: 3, boostTicks: 1, icon: 'wash' },
  { id: 'mix', name: 'Перемішування', verb: 'Перемішує', prompt: 'Торкайся, щоб перемішувати', stationIds: ['counter'], work: 180, passiveRate: 3.6, boostRate: 7.2, boostTicks: 6 },
  // Taking the dirty dish off a table (TR §3.3, T14).
  { id: 'clear', name: 'Прибирання столу', verb: 'Прибирає стіл', prompt: 'Торкайся, щоб прибрати', stationIds: tables, work: 300, passiveRate: 6, boostRate: 15, boostTicks: 5 },
  // Assembling a dish and plating it (TR §3.3, T14).
  { id: 'assemble', name: 'Збирання', verb: 'Збирає', prompt: 'Торкайся, щоб збирати', stationIds: ['counter'], work: 180, passiveRate: 3.6, boostRate: 7.2, boostTicks: 6 },
  // D04: always this long, and never worked by hand. After `clear`, which is what a tap on a table picks.
  { id: 'warn', name: 'Попередження', verb: 'Попереджає', prompt: 'Пояснює затримку', stationIds: tables, work: 20, passiveRate: 1, boostRate: 1, boostTicks: 1 },
];

export function findOperation(id: string): Operation | undefined {
  return operations.find((operation) => operation.id === id);
}
