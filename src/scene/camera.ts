import { startLayout, type Layout } from '../content/layout';
import { project } from './iso';
import { view } from './grayboxAtlas';

export type Framing = 'kitchen' | 'dining' | 'overview';
export type CameraTransform = { x: number; y: number; zoom: number };
export type Insets = { top: number; bottom: number; left: number; right: number };

/** Fit projected zone corners, with room for the tallest station and its hit area. */
export function frameCamera(frame: Framing, width: number, height: number, inset: Insets, layout: Layout = startLayout): CameraTransform {
  const { terrace, zones } = layout;
  // The terrace is seen with the hall. With it the floor is no rectangle, so the overview fits the floors themselves.
  const areas = frame === 'overview' ? (terrace ? [zones.kitchen, zones.dining, terrace] : [{ x: 0, y: 0, ...layout.size }])
    : frame === 'dining' && terrace ? [zones.dining, terrace] : [zones[frame]];
  const points = areas.flatMap(({ x, y, w, h }) => [project({ x, y }, view), project({ x: x + w, y }, view), project({ x, y: y + h }, view), project({ x: x + w, y: y + h }, view)]);
  const left = Math.min(...points.map(p => p.x)) - 48, right = Math.max(...points.map(p => p.x)) + 48;
  const top = Math.min(...points.map(p => p.y)) - 82, bottom = Math.max(...points.map(p => p.y)) + 12;
  const availableWidth = Math.max(1, width - inset.left - inset.right);
  const availableHeight = Math.max(1, height - inset.top - inset.bottom);
  const zoom = Math.min(availableWidth / (right - left), availableHeight / (bottom - top));
  return { x: (left + right) / 2 + (inset.right - inset.left) / (2 * zoom), y: (top + bottom) / 2 + (inset.bottom - inset.top) / (2 * zoom), zoom };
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
