import { startLayout, type Cell, type Layout, type ZoneId } from '../content/layout.ts';

const key = ({ x, y }: Cell) => `${x},${y}`;
const copy = (path: readonly Cell[]) => path.map(({ x, y }) => ({ x, y }));

/** A graph and route cache for one layout snapshot. Recreate it when the layout changes. */
export function createPaths(layout: Layout = startLayout) {
  const { w, h } = layout.size;
  const zones = structuredClone(layout.zones);
  const entries = layout.entries.map((entry) => ({ ...entry, anchors: copy(entry.anchors) }));
  const blocked = new Set<string>();
  for (const { position, footprint } of layout.entries) {
    for (let y = position.y; y < position.y + footprint.h; y++) {
      for (let x = position.x; x < position.x + footprint.w; x++) blocked.add(key({ x, y }));
    }
  }
  const contains = (cell: Cell, zone: Cell & { w: number; h: number }) =>
    cell.x >= zone.x && cell.x < zone.x + zone.w && cell.y >= zone.y && cell.y < zone.y + zone.h;
  // The floor is what the zones cover: an enlarged room need not fill the whole grid.
  const free = ({ x, y }: Cell) => Number.isInteger(x) && Number.isInteger(y)
    && x >= 0 && y >= 0 && x < w && y < h && !blocked.has(key({ x, y }))
    && Object.values(zones).some((zone) => contains({ x, y }, zone));
  const cache = new Map<string, Cell[] | null>();

  /** Includes both endpoints; null means either endpoint is invalid or unreachable. `within` keeps the route in one zone. */
  function findPath(from: Cell, to: Cell, within?: ZoneId): Cell[] | null {
    const open = (cell: Cell) => free(cell) && (!within || contains(cell, zones[within]));
    if (!open(from) || !open(to)) return null;
    const routeKey = `${key(from)}:${key(to)}:${within ?? ''}`;
    if (cache.has(routeKey)) {
      const cached = cache.get(routeKey)!;
      return cached ? copy(cached) : null;
    }
    const queue: Cell[] = [{ ...from }];
    const previous = new Map<string, Cell | null>([[key(from), null]]);
    // Stable order: east, south, west, north.
    const directions = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
    for (let i = 0; i < queue.length && !previous.has(key(to)); i++) {
      const current = queue[i];
      for (const direction of directions) {
        const next = { x: current.x + direction.x, y: current.y + direction.y };
        if (open(next) && !previous.has(key(next))) {
          previous.set(key(next), current);
          queue.push(next);
        }
      }
    }
    let path: Cell[] | null = null;
    if (previous.has(key(to))) {
      path = [];
      for (let cell: Cell | null = { ...to }; cell; cell = previous.get(key(cell))!) path.push(cell);
      path.reverse();
    }
    cache.set(routeKey, path);
    return path ? copy(path) : null;
  }

  /** Pick the shortest reachable anchor; for the pass, stay on the side of `within`, or else of the actor's zone. */
  function pathToEntry(from: Cell, entryId: string, within?: ZoneId): Cell[] | null {
    const entry = entries.find((candidate) => candidate.id === entryId);
    if (!entry) return null;
    const side = within ? zones[within] : Object.values(zones).find((zone) => contains(from, zone));
    if (entryId === 'pass' && !side) return null;
    const anchors = entryId === 'pass' ? entry.anchors.filter((anchor) => contains(anchor, side!)) : entry.anchors;
    let best: Cell[] | null = null;
    for (const anchor of anchors) {
      const path = findPath(from, anchor, within);
      if (path && (!best || path.length < best.length)) best = path;
    }
    return best;
  }
  return { findPath, pathToEntry, isFree: free };
}
