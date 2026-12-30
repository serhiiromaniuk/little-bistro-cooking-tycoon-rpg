type Point = { x: number; y: number };
type Change = { from: Point; to: Point; scale: number };

/** A room gesture owns every pointer until all are lifted. Coordinates are CSS pixels. */
export function roomGesture<T>(slop = 8) {
  const pointers = new Map<number, Point>();
  let start: Point, target: T, consumed = false;
  const pair = () => [...pointers.values()].slice(0, 2);
  const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  return {
    down(id: number, x: number, y: number, value: T) {
      if (pointers.has(id)) return false;
      if (!pointers.size) { start = { x, y }; target = value; consumed = false; }
      else consumed = true;
      pointers.set(id, { x, y });
      return true;
    },
    move(id: number, x: number, y: number): Change | null {
      const old = pointers.get(id);
      if (!old) return null;
      const before = pair();
      pointers.set(id, { x, y });
      const after = pair();
      if (before.length > 1) {
        const from = midpoint(before[0]!, before[1]!), to = midpoint(after[0]!, after[1]!);
        const previous = distance(before[0]!, before[1]!), next = distance(after[0]!, after[1]!);
        // Coincident fingers cannot define a scale. Rebase at their new separation.
        return { from, to, scale: previous < 1 || next < 1 ? 1 : next / previous };
      }
      if (!consumed && Math.hypot(x - start.x, y - start.y) <= slop) return null;
      const from = consumed ? old : start;
      consumed = true;
      return { from, to: { x, y }, scale: 1 };
    },
    up(id: number, x: number, y: number) {
      if (!pointers.has(id)) return null;
      const tap = pointers.size === 1 && !consumed && Math.hypot(x - start.x, y - start.y) <= slop ? { target } : null;
      pointers.delete(id);
      return tap;
    },
    has(id: number) { return pointers.has(id); },
    cancel() { const ids = [...pointers.keys()]; pointers.clear(); return ids; },
  };
}
