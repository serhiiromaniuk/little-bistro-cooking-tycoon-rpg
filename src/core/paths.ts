import { isShared } from '../content/heroes.ts';
import { inArea, startLayout, type Cell, type Layout, type ZoneId } from '../content/layout.ts';

export const cellKey = ({ x, y }: Cell) => `${x},${y}`;
const key = cellKey;
const copy = (path: readonly Cell[]) => path.map(({ x, y }) => ({ x, y }));

/** A graph and route cache for one layout snapshot. Recreate it when the layout changes. */
export function createPaths(layout: Layout = startLayout) {
  const { w, h } = layout.size;
  const floor = structuredClone({ zones: layout.zones, terrace: layout.terrace });
  const zoneIds = Object.keys(floor.zones) as ZoneId[];
  const entries = layout.entries.map((entry) => ({ ...entry, anchors: copy(entry.anchors) }));
  const blocked = new Set<string>(layout.props.map(key));
  for (const { position, footprint } of layout.entries) {
    for (let y = position.y; y < position.y + footprint.h; y++) {
      for (let x = position.x; x < position.x + footprint.w; x++) blocked.add(key({ x, y }));
    }
  }
  // Chairs are furniture too, but the one a guest comes to or gets up from: a route may only begin or end there.
  const chairs = new Set(Object.values(layout.guestCells.seats).map(key));
  // The floor is what the zones cover: an enlarged room need not fill the whole grid.
  const unbuilt = ({ x, y }: Cell) => Number.isInteger(x) && Number.isInteger(y)
    && x >= 0 && y >= 0 && x < w && y < h && !blocked.has(key({ x, y }))
    && zoneIds.some((zone) => inArea(floor, zone, { x, y }));
  const free = (cell: Cell) => !chairs.has(key(cell)) && unbuilt(cell);
  const cache = new Map<string, Cell[] | null>();

  /** The shortest route from a cell to the first one that is accepted, both included. */
  function search(from: Cell, accept: (cell: Cell) => boolean, open: (cell: Cell) => boolean): Cell[] | null {
    const queue: Cell[] = [{ ...from }];
    const previous = new Map<string, Cell | null>([[key(from), null]]);
    // Stable order: east, south, west, north.
    const directions = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i]!;
      if (accept(current)) {
        const path: Cell[] = [];
        for (let cell: Cell | null = current; cell; cell = previous.get(key(cell))!) path.push(cell);
        return path.reverse();
      }
      for (const direction of directions) {
        const next = { x: current.x + direction.x, y: current.y + direction.y };
        if (open(next) && !previous.has(key(next))) {
          previous.set(key(next), current);
          queue.push(next);
        }
      }
    }
    return null;
  }

  /**
   * Includes both endpoints; null means either endpoint is invalid or unreachable. `within` keeps the
   * route in one zone, and `round` keeps it off these cells between its endpoints. A chair is passable
   * only as an endpoint.
   */
  function findPath(from: Cell, to: Cell, within?: ZoneId, round?: ReadonlySet<string>): Cell[] | null {
    const start = key(from), goal = key(to), isGoal = (cell: Cell) => key(cell) === goal;
    const open = (cell: Cell) => unbuilt(cell) && (!chairs.has(key(cell)) || key(cell) === start || isGoal(cell))
      && (!within || inArea(floor, within, cell));
    if (!open(from) || !open(to)) return null;
    // Who stands where changes all the time, so only the empty room is remembered.
    if (round) return search(from, isGoal, cell => open(cell) && (isGoal(cell) || !round.has(key(cell))));
    const routeKey = `${start}:${goal}:${within ?? ''}`;
    if (!cache.has(routeKey)) cache.set(routeKey, search(from, isGoal, open));
    const path = cache.get(routeKey)!;
    return path && copy(path);
  }

  /** The shortest route from a cell to another over these cells alone, both ends included. */
  function pathOver(from: Cell, to: Cell, cells: ReadonlySet<string>): Cell[] | null {
    const goal = key(to);
    return search(from, cell => key(cell) === goal, cell => free(cell) && cells.has(key(cell)));
  }

  /** The way to the nearest accepted cell, `from` included. */
  function pathToNearest(from: Cell, accept: (cell: Cell) => boolean, within?: ZoneId): Cell[] | null {
    return search(from, accept, cell => free(cell) && (!within || inArea(floor, within, cell)));
  }

  /** Where the entry is used from; for the pass and the rack, on the side of `within`, or else of the zone of `from`. */
  function anchorsOf(entryId: string, from: Cell, within?: ZoneId): readonly Cell[] {
    const entry = entries.find((candidate) => candidate.id === entryId);
    if (!entry) return [];
    if (!isShared(entryId)) return entry.anchors;
    const side = within ?? zoneIds.find((zone) => inArea(floor, zone, from));
    return side ? entry.anchors.filter((anchor) => inArea(floor, side, anchor)) : [];
  }

  /** Pick the shortest reachable anchor; for the pass and the rack, stay on the side of `within`, or else of the actor's zone. */
  function pathToEntry(from: Cell, entryId: string, within?: ZoneId): Cell[] | null {
    let best: Cell[] | null = null;
    for (const anchor of anchorsOf(entryId, from, within)) {
      const path = findPath(from, anchor, within);
      if (path && (!best || path.length < best.length)) best = path;
    }
    return best;
  }
  return { findPath, pathOver, pathToNearest, anchorsOf, pathToEntry, isFree: free };
}
