import { describe, expect, it } from 'vitest';
import { validateProjects } from '../../scripts/validate-content';
import { startLayout, type Cell, type LayoutEntry } from '../../src/content/layout';
import { layoutWith, projects, type Project } from '../../src/content/projects';
import { createPaths } from '../../src/core/paths';
import { heroStartCells } from '../../src/core/state';

const hall = projects.find(({ id }) => id === 'larger-hall')!;
const before = structuredClone(startLayout);
const grown = layoutWith([hall]);
const paths = createPaths(grown);

const cellsOf = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }): Cell[] =>
  Array.from({ length: w * h }, (_, i) => ({ x: x + i % w, y: y + Math.floor(i / w) }));
const newTables = ['table-3', 'table-4', 'table-5', 'table-6'];

describe('the larger hall', () => {
  it('has the GDD §3 price and times', () => {
    expect(hall).toMatchObject({ priceMinor: 350_000, days: 5, shiftCutPercent: 25, upkeepMinor: 8_000 });
  });

  it('adds four tables with their seats and floor, and no queue place', () => {
    expect(grown.entries.slice(startLayout.entries.length).map(({ id }) => id)).toEqual(newTables);
    expect(Object.keys(grown.guestCells.seats)).toEqual(['table-1', 'table-2', ...newTables]);
    expect(grown.guestCells.queue).toEqual(startLayout.guestCells.queue);
    expect(grown.zones.dining).toEqual({ x: 6, y: 0, w: 6, h: 11 });
    expect(grown.size).toEqual({ w: 12, h: 11 });
  });

  it('moves no old cell or entry and leaves the start layout as it was', () => {
    expect(startLayout).toEqual(before);
    expect(layoutWith([])).toEqual(startLayout);
    expect(grown.entries.slice(0, startLayout.entries.length)).toEqual(startLayout.entries);
    expect(grown.guestCells).toMatchObject({ door: startLayout.guestCells.door, desk: startLayout.guestCells.desk, seats: startLayout.guestCells.seats });
    expect(grown.zones.kitchen).toEqual(startLayout.zones.kitchen);

    const old = createPaths(startLayout);
    const wereFree = cellsOf({ x: 0, y: 0, ...startLayout.size }).filter(old.isFree);
    // Only the chair of table 3 stands on floor that was there. Everybody starts a morning on their start cell.
    expect(wereFree.filter(cell => !paths.isFree(cell))).toEqual([hall.adds.seats['table-3']]);
  });

  it('adds no floor behind the kitchen', () => {
    expect(paths.isFree({ x: 2, y: 9 })).toBe(false);
    expect(paths.isFree({ x: 8, y: 9 })).toBe(true);
  });

  it('lets guests reach every seat, the desk and the dish return inside the hall', () => {
    const { door, queue, seats, desk } = grown.guestCells;
    const hatch = grown.entries.find(({ id }) => id === 'rack')!.anchors[1]!;
    for (const cell of [...queue, ...Object.values(seats), desk, hatch]) expect(paths.findPath(door, cell, 'dining')).not.toBeNull();
    for (const seat of Object.values(seats)) {
      expect(paths.findPath(seat, hatch, 'dining')).not.toBeNull();
      expect(paths.findPath(seat, desk, 'dining')).not.toBeNull();
    }
  });

  it('lets Mira reach every table without leaving the hall', () => {
    for (const id of Object.keys(grown.guestCells.seats)) {
      const route = paths.pathToEntry(heroStartCells['hero-2'], id, 'dining');
      expect(route, id).not.toBeNull();
      expect(route!.every(({ x }) => x >= grown.zones.dining.x), id).toBe(true);
    }
  });
});

describe('project validator', () => {
  const variant = (adds: Partial<Project['adds']>): Project => ({ ...hall, adds: { ...hall.adds, ...adds } });
  const wall = (position: Cell, w: number): LayoutEntry =>
    ({ id: 'wall', name: 'Стіна', zone: 'dining', position, footprint: { w, h: 1 }, anchors: [{ x: 6, y: 7 }] });

  it('passes the content', () => {
    expect(validateProjects(projects)).toEqual([]);
  });

  it('refuses a variant that blocks the new tables off', () => {
    const errors = validateProjects([variant({ entries: [...hall.adds.entries, wall({ x: 6, y: 9 }, 6)] })]);
    expect(errors).toContain('larger-hall: guest cell 7,9: blocked or unreachable');
    expect(errors).toContain('larger-hall: table-5: not reached inside the dining zone');
  });

  it('refuses a new entry on the old floor', () => {
    expect(validateProjects([variant({ entries: [...hall.adds.entries, wall({ x: 6, y: 6 }, 1)] })]))
      .toContain('larger-hall: wall does not stand on the new floor');
  });

  it('refuses floor that leaves a gap or lies on the old floor', () => {
    for (const floor of [{ ...hall.adds.floor, y: 9 }, { ...hall.adds.floor, y: 7 }, { ...hall.adds.floor, x: 7, w: 5 }]) {
      expect(validateProjects([variant({ floor })])).toContain('larger-hall: floor must extend the dining zone to a larger rectangle');
    }
  });

  it('refuses two guests in one place', () => {
    expect(validateProjects([variant({ seats: { ...hall.adds.seats, 'table-3': startLayout.guestCells.desk } })])).toContain('larger-hall: two guest cells in one place');
  });

  it('checks every combination', () => {
    const second = { ...hall, id: 'second-hall' };
    const errors = validateProjects([hall, second]);
    expect(errors).toContain('larger-hall+second-hall: table-3: duplicate ID');
    expect(errors.some(error => error.startsWith('larger-hall:') || error.startsWith('second-hall:'))).toBe(false);
  });

  it('rejects overlapping floor even when both extensions pass alone', () => {
    const second: Project = { ...hall, id: 'second-hall', adds: { ...hall.adds, entries: [], seats: {} } };
    expect(validateProjects([second])).toEqual([]);
    expect(validateProjects([hall, second])).toContain('larger-hall+second-hall: dining: floor 6,8 is overlapping');
    expect(validateProjects([second, hall])).toContain('second-hall+larger-hall: dining: floor 6,8 is overlapping');
  });

  it('rejects an unbuilt corner in either project order', () => {
    const side: Project = { ...hall, id: 'side', adds: { floor: { zone: 'dining', x: 12, y: 0, w: 3, h: 8 }, entries: [], seats: {}, chairSides: {} } };
    expect(validateProjects([side])).toEqual([]);
    expect(validateProjects([hall, side])).toContain('larger-hall+side: dining: floor 12,8 is missing');
    expect(validateProjects([side, hall])).toContain('side+larger-hall: dining: floor 12,8 is missing');
  });
});
