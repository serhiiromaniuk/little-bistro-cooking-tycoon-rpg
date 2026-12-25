// Start layout (GDD §4) on a square grid: x grows to screen right-down, y to left-down.
// Node runs this file directly for validate:content, so keep it free of runtime imports.

export type ZoneId = 'kitchen' | 'dining';

export interface Cell {
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

export interface LayoutEntry {
  id: string;
  zone: ZoneId;
  /** Cell of the footprint with the lowest x and y. */
  position: Cell;
  footprint: Size;
  /** Free cells where an actor stands to use the entry. */
  anchors: readonly Cell[];
}

export interface Layout {
  size: Size;
  zones: Record<ZoneId, Cell & Size>;
  entries: readonly LayoutEntry[];
  guestCells: { door: Cell; queue: readonly Cell[]; seats: Readonly<Record<string, Cell>>; desk: Cell };
}

const one: Size = { w: 1, h: 1 };

export const startLayout: Layout = {
  size: { w: 12, h: 8 },
  zones: {
    kitchen: { x: 0, y: 0, w: 6, h: 8 },
    dining: { x: 6, y: 0, w: 6, h: 8 },
  },
  guestCells: { door: { x: 10, y: 3 }, queue: [{ x: 10, y: 2 }, { x: 10, y: 1 }, { x: 11, y: 1 }], seats: { 'table-1': { x: 9, y: 2 }, 'table-2': { x: 9, y: 5 } }, desk: { x: 9, y: 6 } },
  entries: [
    { id: 'fridge', zone: 'kitchen', position: { x: 1, y: 0 }, footprint: one, anchors: [{ x: 1, y: 1 }] },
    { id: 'cutting-board', zone: 'kitchen', position: { x: 2, y: 0 }, footprint: one, anchors: [{ x: 2, y: 1 }] },
    { id: 'stove', zone: 'kitchen', position: { x: 3, y: 0 }, footprint: one, anchors: [{ x: 3, y: 1 }] },
    { id: 'sink', zone: 'kitchen', position: { x: 0, y: 2 }, footprint: one, anchors: [{ x: 1, y: 2 }] },
    { id: 'counter', zone: 'kitchen', position: { x: 0, y: 4 }, footprint: { w: 1, h: 2 }, anchors: [{ x: 1, y: 4 }] },
    // The pass is the shared border: the first anchor is the kitchen side, the second the dining side.
    { id: 'pass', zone: 'kitchen', position: { x: 5, y: 2 }, footprint: { w: 1, h: 2 }, anchors: [{ x: 4, y: 2 }, { x: 6, y: 2 }] },
    { id: 'table-1', zone: 'dining', position: { x: 8, y: 2 }, footprint: one, anchors: [{ x: 7, y: 2 }] },
    { id: 'table-2', zone: 'dining', position: { x: 8, y: 5 }, footprint: one, anchors: [{ x: 8, y: 4 }] },
    { id: 'entrance', zone: 'dining', position: { x: 11, y: 3 }, footprint: one, anchors: [{ x: 10, y: 3 }] },
    { id: 'cash-desk', zone: 'dining', position: { x: 10, y: 6 }, footprint: one, anchors: [{ x: 10, y: 5 }] },
    { id: 'dish-return', zone: 'dining', position: { x: 6, y: 4 }, footprint: one, anchors: [{ x: 7, y: 4 }] },
  ],
};
