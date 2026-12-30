import { isShared } from '../content/heroes';
import type { Layout } from '../content/layout';
import { project, view } from './iso';

export type Framing = 'kitchen' | 'dining' | 'overview';
export type CameraTransform = { x: number; y: number; zoom: number };
export type Box = { top: number; bottom: number; left: number; right: number };

/** The nearest horizontal shift outside the forbidden intervals at this height. */
function horizontal(byRight: Box[], byLeft: Box[], y: number, min: number, max: number) {
  let left = Math.min(0, max), right = Math.max(0, min);
  for (const span of byRight) {
    if (span.top < y && y < span.bottom && span.left < left && left < span.right) left = span.left;
  }
  for (const span of byLeft) {
    if (span.top < y && y < span.bottom && span.left < right && right < span.right) right = span.right;
  }
  if (left < min) return right <= max ? right : undefined;
  if (right > max) return left;
  return -left <= right ? left : right;
}

/** How much two boxes lie on each other, in square units. */
export const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

type Range = { minX: number; maxX: number; minY: number; maxY: number };

/** The shortest move within `range` that brings all the objects off all the blocked boxes. */
function nearestShift(objects: readonly Box[], blocked: readonly Box[], { minX, maxX, minY, maxY }: Range) {
  // Each pair excludes a rectangle of translations. The closest free point is at
  // zero or on an edge, so there is no need to sample a grid of positions.
  const spans = objects.flatMap(obj => blocked.map(box => ({
    left: box.left - obj.right, right: box.right - obj.left,
    top: box.top - obj.bottom, bottom: box.bottom - obj.top,
  })));
  const byRight = [...spans].sort((a, b) => b.right - a.right), byLeft = [...spans].sort((a, b) => a.left - b.left);
  // The nearest heights first, so that nothing farther than the best is looked at.
  const heights = [...new Set([0, minY, maxY, ...spans.flatMap(b => [b.top, b.bottom])])].filter(dy => dy >= minY && dy <= maxY).sort((a, b) => Math.abs(a) - Math.abs(b));
  let best: { dx: number; dy: number } | undefined;
  for (const dy of heights) {
    if (best && Math.abs(dy) >= Math.hypot(best.dx, best.dy)) break;
    const dx = horizontal(byRight, byLeft, dy, minX, maxX);
    if (dx !== undefined && (!best || Math.hypot(dx, dy) < Math.hypot(best.dx, best.dy))) best = { dx, dy };
  }
  return best;
}

/** How far to move a sign so that it is whole on the screen and off the boxes. Nowhere if there is no such place. */
export function clearShift(sign: Box, width: number, height: number, blocked: Box[]) {
  const edge = 2;
  return nearestShift([sign], blocked, { minX: edge - sign.left, maxX: width - edge - sign.right, minY: edge - sign.top, maxY: height - edge - sign.bottom }) ?? { dx: 0, dy: 0 };
}

/** A move to the side costs this much more than one up or down, so that a mark stays with its owner. */
const SIDE_COST = 2;

/**
 * The nearest move within `reach` that leaves a mark on none of the `taken` boxes and, with `within`, inside
 * it. Null if there is no such place.
 */
export function freeShift(mark: Box, taken: readonly Box[], reach: { side: number; up: number; down: number }, within?: Box) {
  const range = { minX: -reach.side, maxX: reach.side, minY: -reach.up, maxY: reach.down };
  if (within) {
    range.minX = Math.max(range.minX, within.left - mark.left);
    range.maxX = Math.min(range.maxX, within.right - mark.right);
    range.minY = Math.max(range.minY, within.top - mark.top);
    range.maxY = Math.min(range.maxY, within.bottom - mark.bottom);
  }
  if (range.minX > range.maxX || range.minY > range.maxY) return null;
  // Side by side: a box from Phaser has its edges in getters, which a spread would drop.
  const wide = ({ left, right, top, bottom }: Box) => ({ left: left * SIDE_COST, right: right * SIDE_COST, top, bottom });
  const near = taken.filter(box => overlap(box, { left: mark.left - reach.side, right: mark.right + reach.side, top: mark.top - reach.up, bottom: mark.bottom + reach.down }) > 0);
  const best = nearestShift([wide(mark)], near.map(wide), { ...range, minX: range.minX * SIDE_COST, maxX: range.maxX * SIDE_COST });
  return best ? { dx: best.dx / SIDE_COST, dy: best.dy } : null;
}

/** The floor a view shows, in world units, and the outlines of the places there. `others` are more boxes it has to show. */
function contents(frame: Framing, layout: Layout, silhouettes: ReadonlyMap<string, Box>, others: readonly Box[]) {
  const { terrace, zones } = layout;
  const areas = frame === 'overview' ? [zones.kitchen, zones.dining] : [zones[frame]];
  if (frame !== 'kitchen' && terrace) areas.push(terrace);
  const points = areas.flatMap(({ x, y, w, h }) => [project({ x, y }, view), project({ x: x + w, y }, view), project({ x, y: y + h }, view), project({ x: x + w, y: y + h }, view)]);
  const floor = { left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)), top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)) };
  const places = layout.entries.filter(entry => frame === 'overview' || entry.zone === frame || isShared(entry.id)).flatMap(({ id }) => silhouettes.get(id) ?? []);
  return { floor, objects: [...places, ...others] };
}

/** Clamp the viewport to the projected bounds of all built floor. */
export function clampRoom(viewport: CameraTransform, width: number, height: number, layout: Layout): CameraTransform {
  const { floor } = contents('overview', layout, new Map(), []);
  const axis = (value: number, low: number, high: number, half: number) =>
    high - low <= half * 2 ? (low + high) / 2 : Math.max(low + half, Math.min(high - half, value));
  return { ...viewport, x: axis(viewport.x, floor.left, floor.right, width / (2 * viewport.zoom)), y: axis(viewport.y, floor.top, floor.bottom, height / (2 * viewport.zoom)) };
}

/**
 * Whether the player sees a model, with the signs over it: the whole of it is on the screen and its middle is under
 * none of the HUD. The model is in units of the world, the screen and the HUD in CSS px from the
 * canvas corner, and the view's zoom in CSS px for one unit.
 */
export function inSight(model: Box, { x, y, zoom }: CameraTransform, width: number, height: number, hud: readonly Box[]) {
  const left = width / 2 + (model.left - x) * zoom, right = width / 2 + (model.right - x) * zoom;
  const top = height / 2 + (model.top - y) * zoom, bottom = height / 2 + (model.bottom - y) * zoom;
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  return left >= 0 && right <= width && top >= 0 && bottom <= height
    && !hud.some(box => middle.x > box.left && middle.x < box.right && middle.y > box.top && middle.y < box.bottom);
}

/** Preserve a free view when the canvas or built floor changes, within the new limits. */
export function resizeFreeView(viewport: CameraTransform, width: number, height: number, layout: Layout, silhouettes: ReadonlyMap<string, Box>) {
  const { min, max } = roomZoomLimits(width, height, layout, silhouettes);
  return clampRoom({ ...viewport, zoom: Math.max(min, Math.min(max, viewport.zoom)) }, width, height, layout);
}

/** Limits in CSS pixels per world unit. At minimum, the floor and room silhouettes fit. */
export function roomZoomLimits(width: number, height: number, layout: Layout, silhouettes: ReadonlyMap<string, Box>) {
  const { floor, objects } = contents('overview', layout, silhouettes, []);
  const x = (floor.left + floor.right) / 2, y = (floor.top + floor.bottom) / 2;
  const boxes = [floor, ...objects];
  const halfWidth = Math.max(...boxes.flatMap(b => [Math.abs(b.left - x), Math.abs(b.right - x)]));
  const halfHeight = Math.max(...boxes.flatMap(b => [Math.abs(b.top - y), Math.abs(b.bottom - y)]));
  const min = Math.min(width / (2 * halfWidth), height / (2 * halfHeight));
  return { min, max: Math.max(min, 2.5) };
}

/** Move and scale around a screen anchor, then constrain the viewport to the room. */
export function zoomRoom(current: CameraTransform, from: { x: number; y: number }, to: { x: number; y: number }, scale: number, width: number, height: number, layout: Layout, limits: { min: number; max: number }) {
  const zoom = Math.max(limits.min, Math.min(limits.max, current.zoom * scale));
  const x = current.x + (from.x - width / 2) / current.zoom - (to.x - width / 2) / zoom;
  const y = current.y + (from.y - height / 2) / current.zoom - (to.y - height / 2) / zoom;
  return clampRoom({ x, y, zoom }, width, height, layout);
}

/** How much of the places and the other boxes this view leaves off the screen or under the HUD, in square CSS px. */
export function hiddenArea({ x, y, zoom }: CameraTransform, frame: Framing, width: number, height: number, hud: readonly Box[], layout: Layout, silhouettes: ReadonlyMap<string, Box>, others: readonly Box[] = []) {
  return contents(frame, layout, silhouettes, others).objects.reduce((sum, object) => {
    const box = { left: width / 2 + (object.left - x) * zoom, right: width / 2 + (object.right - x) * zoom, top: height / 2 + (object.top - y) * zoom, bottom: height / 2 + (object.bottom - y) * zoom };
    const off = (box.right - box.left) * (box.bottom - box.top) - overlap(box, { left: 0, top: 0, right: width, bottom: height });
    return sum + off + hud.reduce((part, panel) => part + overlap(box, panel), 0);
  }, 0);
}

/** Whether this view still shows every place and the other boxes whole and clear of the HUD. */
export const viewClear = (...view: Parameters<typeof hiddenArea>) => hiddenArea(...view) < 0.01;

/**
 * Fits the outlines of the places in CSS pixels, then moves the room around the single HUD boxes. If that is not
 * enough it tries smaller sizes, never below the acceptance limit. With `least` it stops at that share of the full
 * size and returns null; without, it takes the view with the least covered at the limit.
 */
export function frameSilhouettes(frame: Framing, width: number, height: number, hud: readonly Box[], layout: Layout, silhouettes: ReadonlyMap<string, Box>, others: readonly Box[]): CameraTransform;
export function frameSilhouettes(frame: Framing, width: number, height: number, hud: readonly Box[], layout: Layout, silhouettes: ReadonlyMap<string, Box>, others: readonly Box[], least: number): CameraTransform | null;
export function frameSilhouettes(frame: Framing, width: number, height: number, hud: readonly Box[], layout: Layout, silhouettes: ReadonlyMap<string, Box>, others: readonly Box[], least?: number) {
  const { floor, objects } = contents(frame, layout, silhouettes, others);
  const { left, right, top, bottom } = floor;
  const back = Math.min(top, ...objects.map(b => b.top)) - 4;
  const cx = (left + right) / 2, cy = (back + bottom + 20) / 2;
  const full = Math.min(width / (right - left), height / (bottom - back + 20));
  // The canvas follows the viewport aspect ratio to within a fraction of a CSS pixel.
  const minimum = frame === 'overview' ? full * 0.6 : Math.min(full, (Math.round(height) >= 390 ? 1.08 : 0.78) * (bottom - top > 224 ? 0.86 : 1));
  const limit = least === undefined ? minimum : Math.max(minimum, full * least);
  for (let zoom = full; ; zoom = Math.max(limit, zoom * 0.98)) {
    const x = (value: number) => width / 2 + (value - cx) * zoom;
    const y = (value: number) => height / 2 + (value - cy) * zoom;
    /** How far the room may move with these boxes still on the screen. */
    const range = (boxes: Box[]) => ({
      minX: 4 - x(Math.min(...boxes.map(b => b.left))), maxX: width - 4 - x(Math.max(...boxes.map(b => b.right))),
      minY: 4 - y(Math.min(...boxes.map(b => b.top))), maxY: height - 4 - y(Math.max(...boxes.map(b => b.bottom))),
    });
    let best: { dx: number; dy: number } | undefined;
    // Bare floor leaves the screen before the room shrinks; what can be tapped never does.
    for (const fits of [range([floor, ...objects]), range(objects)]) {
      best ??= nearestShift(objects.map(obj => ({ left: x(obj.left), right: x(obj.right), top: y(obj.top), bottom: y(obj.bottom) })), hud, fits);
    }
    if (!best && zoom === limit) {
      if (least !== undefined) return null;
      // Nothing is free: here a grid, looked at more closely around its best point, is enough to find where the HUD covers the least.
      const { minX, maxX, minY, maxY } = range(objects);
      const [left, right, top, bottom] = [Math.min(minX, maxX), Math.max(minX, maxX), Math.min(minY, maxY), Math.max(minY, maxY)];
      const shown = objects.map(obj => ({ left: x(obj.left), right: x(obj.right), top: y(obj.top), bottom: y(obj.bottom) }));
      let covered = Infinity;
      const look = (fromX: number, toX: number, fromY: number, toY: number, step: number) => {
        for (let dy = Math.max(top, fromY); dy <= Math.min(bottom, toY); dy += step) for (let dx = Math.max(left, fromX); dx <= Math.min(right, toX); dx += step) {
          let cost = Math.hypot(dx, dy) / 100;
          for (const { left, right, top, bottom } of shown) for (const panel of hud) cost += overlap({ left: left + dx, right: right + dx, top: top + dy, bottom: bottom + dy }, panel);
          if (cost < covered) { covered = cost; best = { dx, dy }; }
        }
      };
      look(left, right, top, bottom, 12);
      const { dx, dy } = best!;
      look(dx - 12, dx + 12, dy - 12, dy + 12, 3);
    }
    if (best) return { x: cx - best.dx / zoom, y: cy - best.dy / zoom, zoom };
  }
}

/** Retarget from the current transform, never from an obsolete starting point. */
export function cameraTransition(initial: CameraTransform) {
  let current = initial, from = initial, target = initial, elapsed = 200;
  return {
    retarget(next: CameraTransform, snap = false) { from = current; target = next; elapsed = snap ? 200 : 0; if (snap) current = next; },
    step(delta: number) {
      elapsed = Math.min(200, elapsed + Math.max(0, delta));
      const t = elapsed / 200;
      current = { x: from.x + (target.x - from.x) * t, y: from.y + (target.y - from.y) * t, zoom: from.zoom + (target.zoom - from.zoom) * t };
      return current;
    },
    current: () => current,
    settled: () => elapsed >= 200,
  };
}
