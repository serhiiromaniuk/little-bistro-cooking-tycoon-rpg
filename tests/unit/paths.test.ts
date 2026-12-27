import { describe, expect, it } from 'vitest';
import { startLayout, type Cell, type Layout } from '../../src/content/layout';
import { createPaths } from '../../src/core/paths';

describe('layout paths', () => {
  it('reaches every anchor from both zones without crossing a footprint', () => {
    const paths = createPaths();
    for (const from of [{ x: 1, y: 3 }, { x: 10, y: 4 }]) {
      for (const entry of startLayout.entries) for (const anchor of entry.anchors) {
        const path = paths.findPath(from, anchor);
        expect(path, `${entry.id} ${anchor.x},${anchor.y}`).not.toBeNull();
        expect(path![0]).toEqual(from);
        expect(path!.at(-1)).toEqual(anchor);
        path!.forEach((cell, index) => {
          for (const { position, footprint } of startLayout.entries) {
            expect(cell.x >= position.x && cell.x < position.x + footprint.w && cell.y >= position.y && cell.y < position.y + footprint.h).toBe(false);
          }
          if (index) expect(Math.abs(cell.x - path![index - 1].x) + Math.abs(cell.y - path![index - 1].y)).toBe(1);
        });
      }
    }
  });

  it('selects the reachable pass anchor on the actor side', () => {
    const paths = createPaths();
    expect(paths.pathToEntry({ x: 1, y: 3 }, 'pass')?.at(-1)).toEqual({ x: 4, y: 3 });
    expect(paths.pathToEntry({ x: 10, y: 4 }, 'pass')?.at(-1)).toEqual({ x: 6, y: 3 });
    expect(paths.pathToEntry({ x: 1, y: 3 }, 'missing')).toBeNull();
  });

  it('chooses stable shortest routes and protects cached paths from mutation', () => {
    const paths = createPaths();
    const from = { x: 1, y: 1 }, to = { x: 2, y: 2 };
    const expected = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }];
    const first = paths.findPath(from, to)!;
    expect(first).toEqual(expected);
    first[1].x = 99;
    expect(paths.findPath(from, to)).toEqual(expected);
    expect(paths.findPath(from, from)).toEqual([from]);
  });

  it('does not route to the other side of the pass when its own side is disconnected', () => {
    const pass = startLayout.entries.find((entry) => entry.id === 'pass')!;
    const layout: Layout = { ...startLayout, entries: [pass, { id: 'wall', name: 'Стіна', zone: 'kitchen', position: { x: 2, y: 0 }, footprint: { w: 1, h: 8 }, anchors: [] }] };
    expect(createPaths(layout).pathToEntry({ x: 1, y: 1 }, 'pass')).toBeNull();
  });

  it('fails cleanly for disconnected, blocked and invalid cells', () => {
    const wall: Layout = { ...startLayout, entries: [{ id: 'wall', name: 'Стіна', zone: 'kitchen', position: { x: 5, y: 0 }, footprint: { w: 1, h: 8 }, anchors: [] }] };
    const paths = createPaths(wall);
    const from: Cell = { x: 1, y: 1 }, to: Cell = { x: 6, y: 1 };
    expect(paths.findPath(from, to)).toBeNull();
    expect(paths.findPath(from, to)).toBeNull();
    expect(paths.findPath(from, { x: 5, y: 1 })).toBeNull();
    expect(paths.findPath(from, { x: -1, y: 0 })).toBeNull();
    expect(paths.findPath(from, { x: 1.5, y: 0 })).toBeNull();
  });
});
