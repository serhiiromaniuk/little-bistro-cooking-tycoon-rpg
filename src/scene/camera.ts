import { isShared } from '../content/heroes';
import { startLayout, type Layout } from '../content/layout';
import { project, view } from './iso';

export type Framing = 'kitchen' | 'dining' | 'overview';
export type CameraTransform = { x: number; y: number; zoom: number };
export type Box = { top: number; bottom: number; left: number; right: number };

/** A station's hit area includes six units beyond the sprite. */
export function hitBox(x: number, y: number, width: number, height: number): Box {
  return { left: x - width / 2 - 6, right: x + width / 2 + 6, top: y - height - 6, bottom: y + 6 };
}

/** The nearest horizontal shift outside the forbidden intervals at this height. */
function horizontal(blocked: Box[], y: number, min: number, max: number) {
  const spans = blocked.filter(b => b.top < y && y < b.bottom);
  let left = Math.min(0, max), right = Math.max(0, min);
  for (const span of spans.sort((a, b) => b.right - a.right)) {
    if (span.left < left && left < span.right) left = span.left;
  }
  for (const span of spans.reverse()) {
    if (span.left < right && right < span.right) right = span.right;
  }
  if (left < min) return right <= max ? right : undefined;
  if (right > max) return left;
  return -left <= right ? left : right;
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

type Range = { minX: number; maxX: number; minY: number; maxY: number };

/** The shortest move within `range` that brings all the objects off all the blocked boxes. */
function nearestShift(objects: Box[], blocked: Box[], { minX, maxX, minY, maxY }: Range) {
  // Each pair excludes a rectangle of translations. The closest free point is at
  // zero or on an edge, so there is no need to sample a grid of positions.
  const spans = objects.flatMap(obj => blocked.map(box => ({
    left: box.left - obj.right, right: box.right - obj.left,
    top: box.top - obj.bottom, bottom: box.bottom - obj.top,
  })));
  let best: { dx: number; dy: number } | undefined;
  for (const dy of [0, minY, maxY, ...spans.flatMap(b => [b.top, b.bottom])]) {
    if (dy < minY || dy > maxY || (best && Math.abs(dy) >= Math.hypot(best.dx, best.dy))) continue;
    const dx = horizontal(spans, dy, minX, maxX);
    if (dx !== undefined && (!best || Math.hypot(dx, dy) < Math.hypot(best.dx, best.dy))) best = { dx, dy };
  }
  return best;
}

/** How far to move a sign so that it is whole on the screen and off the boxes. Nowhere if there is no such place. */
export function clearShift(sign: Box, width: number, height: number, blocked: Box[]) {
  const edge = 2;
  return nearestShift([sign], blocked, { minX: edge - sign.left, maxX: width - edge - sign.right, minY: edge - sign.top, maxY: height - edge - sign.bottom }) ?? { dx: 0, dy: 0 };
}

/** What a view has to show, in world units: its floor and everything a tap can hit there. */
function contents(frame: Framing, layout: Layout, guests: Box[], silhouettes?: ReadonlyMap<string, Box>) {
  const { terrace, zones } = layout;
  const areas = frame === 'overview' ? [zones.kitchen, zones.dining] : [zones[frame]];
  if (frame !== 'kitchen' && terrace) areas.push(terrace);
  const points = areas.flatMap(({ x, y, w, h }) => [project({ x, y }, view), project({ x: x + w, y }, view), project({ x, y: y + h }, view), project({ x: x + w, y: y + h }, view)]);
  const floor = { left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)), top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)) };
  const objects = layout.entries.filter(entry => frame === 'overview' || entry.zone === frame || isShared(entry.id)).flatMap(({ id, position, footprint }) => {
    if (silhouettes) {
      const box = silhouettes.get(id);
      return box ? [box] : [];
    }
    const foot = project({ x: position.x + footprint.w, y: position.y + footprint.h }, view);
    return [hitBox(foot.x, foot.y, 96, 76)];
  });
  if (frame !== 'kitchen') objects.push(...guests);
  return { floor, objects };
}

/** How much of the stations, tables and guests this view leaves off the screen or under the HUD, in square CSS px. */
export function hiddenArea({ x, y, zoom }: CameraTransform, frame: Framing, width: number, height: number, hud: Box[], layout: Layout = startLayout, guests: Box[] = []) {
  return contents(frame, layout, guests).objects.reduce((sum, object) => {
    const box = { left: width / 2 + (object.left - x) * zoom, right: width / 2 + (object.right - x) * zoom, top: height / 2 + (object.top - y) * zoom, bottom: height / 2 + (object.bottom - y) * zoom };
    const off = (box.right - box.left) * (box.bottom - box.top) - overlap(box, { left: 0, top: 0, right: width, bottom: height });
    return sum + off + hud.reduce((part, panel) => part + overlap(box, panel), 0);
  }, 0);
}

/** Whether this view still shows every station, table and guest whole and clear of the HUD. */
export const viewClear = (...view: Parameters<typeof hiddenArea>) => hiddenArea(...view) < 0.01;

/**
 * Fits in CSS pixels, then moves the room around the single HUD boxes. With `shrink` it also tries
 * smaller sizes down to the acceptance limit, and there takes the view with the least covered.
 */
export function frameCamera(frame: Framing, width: number, height: number, hud: Box[], layout?: Layout, guests?: Box[], shrink?: true): CameraTransform;
export function frameCamera(frame: Framing, width: number, height: number, hud: Box[], layout: Layout | undefined, guests: Box[] | undefined, shrink: false): CameraTransform | null;
export function frameCamera(frame: Framing, width: number, height: number, hud: Box[], layout: Layout = startLayout, guests: Box[] = [], shrink = true) {
  return fit(frame, width, height, hud, contents(frame, layout, guests), shrink, true);
}

/** The sign-free touch scene fits the actual outlines, including the guests at their tables. */
export function frameSilhouettes(frame: Framing, width: number, height: number, hud: Box[], layout: Layout, silhouettes: ReadonlyMap<string, Box>, guests: Box[], shrink: boolean) {
  return fit(frame, width, height, hud, contents(frame, layout, guests, silhouettes), shrink, false);
}

function fit(frame: Framing, width: number, height: number, hud: Box[], { floor, objects }: ReturnType<typeof contents>, shrink: boolean, signs: boolean) {
  const { left, right, top, bottom } = floor;
  const back = signs ? top - 104 : Math.min(top, ...objects.map(b => b.top)) - 4;
  const cx = (left + right) / 2, cy = (back + bottom + 20) / 2;
  const full = Math.min(width / (right - left + (signs ? 96 : 0)), height / (bottom - back + 20));
  // The canvas follows the viewport aspect ratio to within a fraction of a CSS pixel.
  const minimum = frame === 'overview' ? full * 0.7 : Math.min(full, (Math.round(height) >= 390 ? 1.08 : 0.78) * (bottom - top > 224 ? 0.86 : 1));
  const limit = shrink ? minimum : full;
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
      if (!shrink) return null;
      // Nothing is free: here a grid is enough to find where the HUD covers the least.
      const { minX, maxX, minY, maxY } = range(objects);
      let least = Infinity;
      for (let dy = Math.min(minY, maxY); dy <= Math.max(minY, maxY); dy += 3) for (let dx = Math.min(minX, maxX); dx <= Math.max(minX, maxX); dx += 3) {
        const cost = Math.hypot(dx, dy) / 100 + objects.reduce((sum, obj) => sum + hud.reduce((part, panel) => part + overlap({ left: x(obj.left) + dx, right: x(obj.right) + dx, top: y(obj.top) + dy, bottom: y(obj.bottom) + dy }, panel), 0), 0);
        if (cost < least) { least = cost; best = { dx, dy }; }
      }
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
