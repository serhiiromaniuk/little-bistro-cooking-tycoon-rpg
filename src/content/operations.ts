// Work done by hand or passively at a station (TR §3.3, T11). All numbers are TUNE.
// Node runs this file directly for validate:content, so keep it free of runtime imports.

export interface Operation {
  id: string;
  /** What the panel calls it, what a portrait says of the hero doing it, and what the pad asks for. */
  name: string;
  verb: string;
  prompt: string;
  /** Layout entry where it is done; the task holds it until it ends. */
  stationId: string;
  /** Progress units of one finished operation. */
  work: number;
  /** Units added by a tick nobody helps with. */
  passiveRate: number;
  /** Units added by a tick while a stroke's boost lasts. */
  boostRate: number;
  /** Ticks of boost one good stroke gives; strokes never stack. */
  boostTicks: number;
}

export const operations: readonly Operation[] = [
  { id: 'chop', name: 'Нарізання', verb: 'Нарізає', prompt: 'Торкайся, щоб різати', stationId: 'cutting-board', work: 240, passiveRate: 3, boostRate: 8, boostTicks: 6 },
  { id: 'wash', name: 'Миття посуду', verb: 'Миє посуд', prompt: 'Торкайся, щоб мити', stationId: 'sink', work: 180, passiveRate: 3, boostRate: 9, boostTicks: 5 },
  // Assembling a dish and plating it (TR §3.3, T14).
  { id: 'assemble', name: 'Збирання', verb: 'Збирає', prompt: 'Торкайся, щоб збирати', stationId: 'counter', work: 210, passiveRate: 3, boostRate: 7, boostTicks: 6 },
];

export function findOperation(id: string): Operation | undefined {
  return operations.find((operation) => operation.id === id);
}
