import { describe, expect, it } from 'vitest';
import { wholeRoom } from '../../src/core/room';
import { guestFoot, seats } from '../../src/scene/seats';
import { project, view } from '../../src/scene/iso';

const middle = (id: string) => {
  const { position: { x, y }, footprint: { w, h } } = wholeRoom.entries.find(entry => entry.id === id)!;
  return { x: x + w / 2, y: y + h / 2 };
};

describe('seats', () => {
  it('stands a chair at every table, behind it and close, on the side the core seats its guest', () => {
    expect([...seats.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(n => `table-${n}`));
    expect([...seats].filter(([, { left }]) => left).map(([id]) => id).sort()).toEqual(['table-4', 'table-6', 'table-7', 'table-8']);
    expect(Object.keys(wholeRoom.guestCells.chairSides).sort()).toEqual([...seats.keys()].sort());
    for (const [id, { cell, left, chair, stand }] of seats) {
      expect(wholeRoom.guestCells.chairSides[id]).toBe(left ? 'left' : 'right');
      const table = middle(id), screen = (at: { x: number; y: number }) => project(at, view);
      expect(screen(cell).x < screen(table).x, id).toBe(left);
      for (const at of [chair, stand]) expect(screen(at).x < screen(table).x, id).toBe(left);
      expect(chair.x + chair.y, id).toBeLessThan(table.x + table.y);
      // Nearest of all the tables to its own, so nobody can be taken for a neighbour's guest.
      for (const at of [chair, stand]) {
        const far = (table: string) => Math.hypot(at.x - middle(table).x, at.y - middle(table).y);
        expect([...seats.keys()].sort((a, b) => far(a) - far(b))[0]).toBe(id);
      }
    }
  });

  it('keeps the guests of tables 3 to 6 half a figure apart on the screen', () => {
    const points = [3, 4, 5, 6].map(n => project(seats.get(`table-${n}`)!.chair, view));
    points.forEach((a, i) => points.slice(i + 1).forEach(b => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(50)));
  });

  it('ends the last step to the table on the chair and starts the first one away there', () => {
    const seat = seats.get('table-4')!, { cell, chair } = seat;
    const before = { x: cell.x - 1, y: cell.y };
    const at = (guest: Omit<Parameters<typeof guestFoot>[0], 'foot'>) => {
      const { step } = guest;
      return guestFoot({ ...guest, foot: { x: guest.cell.x + (step?.dx ?? 0) * (step?.distance ?? 0), y: guest.cell.y + (step?.dy ?? 0) * (step?.distance ?? 0) } }, seat, chair);
    };
    const step = (dx: number, distance: number) => ({ dx, dy: 0, distance });
    expect(at({ phase: 'to-table', cell: before, step: step(1, 0.5), lastStep: false })).toEqual({ x: before.x + 0.5, y: before.y });
    expect(at({ phase: 'to-table', cell: before, step: step(1, 0), lastStep: true })).toEqual(before);
    const arriving = at({ phase: 'to-table', cell: before, step: step(1, 1), lastStep: true });
    expect(arriving.x).toBeCloseTo(chair.x);
    expect(arriving.y).toBeCloseTo(chair.y);
    for (const phase of ['ordering', 'waiting-food', 'eating'] as const) expect(at({ phase, cell, step: null, lastStep: false })).toEqual(chair);
    for (const phase of ['to-desk', 'leaving'] as const) {
      expect(at({ phase, cell, step: step(-1, 0), lastStep: false })).toEqual(chair);
      const gone = at({ phase, cell, step: step(-1, 1), lastStep: false });
      expect(gone.x).toBeCloseTo(before.x);
      expect(gone.y).toBeCloseTo(before.y);
      expect(at({ phase, cell: before, step: step(-1, 0.5), lastStep: false })).toEqual({ x: before.x - 0.5, y: before.y });
    }
  });
});
