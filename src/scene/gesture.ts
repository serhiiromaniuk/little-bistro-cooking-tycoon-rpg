/** One pointer owns a room gesture. Coordinates are CSS pixels. */
export function roomGesture<T>(slop = 8) {
  let active: { id: number; x: number; y: number; lastX: number; lastY: number; target: T; dragged: boolean } | undefined;
  return {
    down(id: number, x: number, y: number, target: T) {
      if (active) return false;
      active = { id, x, y, lastX: x, lastY: y, target, dragged: false };
      return true;
    },
    move(id: number, x: number, y: number) {
      if (!active || active.id !== id) return null;
      if (!active.dragged && Math.hypot(x - active.x, y - active.y) > slop) active.dragged = true;
      const delta = active.dragged ? { x: x - active.lastX, y: y - active.lastY } : null;
      // Include the initial movement when the slop is crossed.
      if (!active.dragged) return null;
      if (active.lastX === active.x && active.lastY === active.y) { delta!.x = x - active.x; delta!.y = y - active.y; }
      active.lastX = x; active.lastY = y;
      return delta;
    },
    up(id: number, x: number, y: number) {
      if (!active || active.id !== id) return null;
      const tap = !active.dragged && Math.hypot(x - active.x, y - active.y) <= slop ? { target: active.target } : null;
      active = undefined;
      return tap;
    },
    cancel() { active = undefined; },
  };
}
