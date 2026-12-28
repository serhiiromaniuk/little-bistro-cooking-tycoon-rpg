import { describe, expect, it } from 'vitest';
import { projects } from '../../src/content/projects';
import { step } from '../../src/core/clock';
import { cellKey } from '../../src/core/paths';
import { createPauseController } from '../../src/core/pause';
import { roomOf, wholeRoom } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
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

  it('draws every chair inside its seat cell, with free floor beside it to step from', () => {
    const { paths } = roomOf({ built: projects.map(({ id }) => id) });
    for (const [id, { cell, chair }] of seats) {
      expect({ x: Math.floor(chair.x), y: Math.floor(chair.y) }, id).toEqual(cell);
      expect(paths.isFree(cell), id).toBe(false);
      const beside = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => ({ x: cell.x + dx!, y: cell.y + dy! }));
      expect(beside.some(next => paths.isFree(next) && paths.findPath(wholeRoom.guestCells.door, next, 'dining')), id).toBeTruthy();
    }
  });

  it('lets no route cross a chair, whoever walks it, and ends a guest’s on their own', () => {
    const { paths } = roomOf({ built: projects.map(({ id }) => id) });
    const { door, queue, desk, deskNext } = wholeRoom.guestCells;
    const chairs = [...seats.values()].map(({ cell }) => cellKey(cell));
    const floor = [door, ...queue, desk, ...deskNext, ...wholeRoom.entries.flatMap(({ anchors }) => anchors)];
    const ends = [...floor, ...[...seats.values()].map(({ cell }) => cell)];
    // Somebody standing everywhere else sends a route round them, which must not lead over a chair either.
    for (const round of [undefined, new Set(floor.map(cellKey))]) for (const from of ends) for (const to of ends) {
      const way = paths.findPath(from, to, undefined, round);
      if (way) expect(way.slice(1, -1).map(cellKey).filter(cell => chairs.includes(cell)), `${cellKey(from)} to ${cellKey(to)}`).toEqual([]);
    }
    for (const [id, { cell }] of seats) for (const from of [door, ...queue]) expect(paths.findPath(from, cell, 'dining')?.at(-1), id).toEqual(cell);
    // Nor does stepping aside end on one.
    for (const cell of floor) expect(paths.pathToNearest(cell, next => chairs.includes(cellKey(next)))).toBeNull();
  });

  it('saves a guest at every tick onto the chair and off it, and on nobody else’s', () => {
    const pause = createPauseController();
    let state = createGameState(1);
    Object.assign(state, { phase: 'service', arrivals: [{ id: 'g1-1', tick: 1, type: 'student', budgetMinor: 7000, returnsDishes: false, patience: 100 }] });
    const chair = seats.get('table-1')!.cell;
    const read = () => readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    const run = () => {
      step(state, pause);
      const result = read();
      expect(result.ok, `tick ${state.tick}`).toBe(true);
      if (result.ok) state = result.snapshot.state;
      return state.guests[0];
    };
    while (run()!.phase !== 'ordering') expect(state.tick).toBeLessThan(100);
    expect(state.guests[0]).toMatchObject({ cell: chair, path: [] });

    state.guests[0]!.cell = { ...seats.get('table-2')!.cell };
    expect(read().ok).toBe(false);
    state.guests[0]!.cell = { ...chair };

    while (run()) expect(state.tick).toBeLessThan(300);
    expect(state.tally.lost.service).toBe(1);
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
