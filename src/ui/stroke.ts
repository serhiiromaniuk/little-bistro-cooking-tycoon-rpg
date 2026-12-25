/** Tracks one unfinished pad gesture. Distances are in CSS pixels. */
export function createStroke() {
  let owner: { id: number; x: number; y: number; distance: number } | null = null;
  return {
    start(id: number, x: number, y: number) {
      if (owner) return false;
      owner = { id, x, y, distance: 0 };
      return true;
    },
    move(id: number, x: number, y: number) {
      if (owner?.id === id) owner.distance = Math.max(owner.distance, Math.hypot(x - owner.x, y - owner.y));
    },
    /** A swipe of at least `swipe` px counts, and so does a short tap on the pad. */
    end(id: number, x: number, y: number, inside: boolean, swipe = 40) {
      if (!owner || owner.id !== id) return false;
      const distance = Math.max(owner.distance, Math.hypot(x - owner.x, y - owner.y));
      owner = null;
      return distance >= swipe || (distance < 10 && inside);
    },
    cancel(id?: number) {
      if (id === undefined || owner?.id === id) owner = null;
    },
  };
}
