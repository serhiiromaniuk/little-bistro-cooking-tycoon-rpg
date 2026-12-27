// Where the guest of each table sits and the chair stands (RL (c) «Playing»). The core only knows a cell beside the table.
import type { Cell } from '../content/layout';
import type { Guest } from '../core/guests';
import { wholeRoom } from '../core/room';

/** How far a chair stands from the middle of its table, in cells. art/game.py cuts the table out of a seated guest at the same distance. */
const SEAT = 0.78;

export interface Seat {
  /** The cell the core sends the guest to. */
  cell: Cell;
  /** On the left of the table on the screen. The art sits on the right, so it is mirrored. */
  left: boolean;
  /** The foot of the chair and of whoever sits on it. */
  chair: Cell;
  /** On the floor beside the chair, for a guest who has no picture of sitting. */
  stand: Cell;
}

/** Behind their table, facing it, on the side their cell is on. */
export const seats: ReadonlyMap<string, Seat> = new Map(Object.entries(wholeRoom.guestCells.seats).map(([tableId, cell]) => {
  const { position, footprint } = wholeRoom.entries.find(({ id }) => id === tableId)!;
  const x = position.x + footprint.w / 2, y = position.y + footprint.h / 2;
  const left = cell.x - x < cell.y - y;
  return [tableId, left
    ? { cell, left, chair: { x: x - SEAT, y }, stand: { x: x - 0.5, y: y + 0.5 } }
    : { cell, left, chair: { x, y: y - SEAT }, stand: { x: x + 0.5, y: y - 0.5 } }];
}));

export const atTable = (phase: Guest['phase']) => phase === 'ordering' || phase === 'waiting-food' || phase === 'eating';

/**
 * Where a guest is drawn. The last step to the table ends on their spot instead of the cell, and the first
 * one away starts there. `spot` belongs to the table they have or have just left.
 */
export function guestFoot({ phase, cell, foot, step, lastStep }: {
  phase: Guest['phase']; cell: Cell; foot: Cell; step: { dx: number; dy: number; distance: number } | null; lastStep: boolean;
}, seat: Seat | null, spot: Cell | null): Cell {
  if (!seat || !spot) return foot;
  if (atTable(phase)) return spot;
  const between = (from: Cell, to: Cell, share: number) => ({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
  if (phase === 'to-table') return !step ? (cell.x === seat.cell.x && cell.y === seat.cell.y ? spot : foot) : lastStep ? between(cell, spot, step.distance) : foot;
  if (step && cell.x === seat.cell.x && cell.y === seat.cell.y) return between(spot, { x: cell.x + step.dx, y: cell.y + step.dy }, step.distance);
  return foot;
}
