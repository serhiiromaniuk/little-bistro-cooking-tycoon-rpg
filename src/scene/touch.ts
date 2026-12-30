import type Phaser from 'phaser';
import type { Box } from './camera';
import type { Point } from './iso';

const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Trace the outside of the opaque rows. A straight edge bridges the gaps between legs and handles. */
export function outline(pixels: ImageData): Point[] {
  const { data, width, height } = pixels;
  const rows: Point[] = [];
  for (let y = 0; y < height; y++) {
    // Ignore the translucent floor shadow and antialiasing.
    const solid = (x: number) => data[(y * width + x) * 4 + 3] >= 160;
    let left = 0, right = width - 1;
    while (left < width && !solid(left)) left++;
    if (left === width) continue;
    while (!solid(right)) right--;
    rows.push({ x: left, y }, { x: right + 1, y }, { x: left, y: y + 1 }, { x: right + 1, y: y + 1 });
  }
  rows.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (points: Point[]) => {
    const edge: Point[] = [];
    for (const point of points) {
      while (edge.length >= 2 && turn(edge.at(-2)!, edge.at(-1)!, point) <= 0) edge.pop();
      edge.push(point);
    }
    return edge.slice(0, -1);
  };
  const polygon = [...half(rows), ...half(rows.reverse())];
  // Drop the smallest corner first, keeping the long slopes of the furniture.
  const extent = bounds(polygon);
  while (polygon.length > 12) {
    const areas = polygon.map((p, i) => {
      if (p.x === extent.left || p.x === extent.right || p.y === extent.top || p.y === extent.bottom) return Infinity;
      return turn(polygon.at(i - 1)!, p, polygon[(i + 1) % polygon.length]);
    });
    polygon.splice(areas.indexOf(Math.min(...areas)), 1);
  }
  return polygon;
}

const cache = new WeakMap<Phaser.Textures.Frame, Point[]>();

/** The frame is trimmed. Restore its offset from the foot before mirroring the picture. */
export function silhouette(image: Phaser.GameObjects.Image) {
  const frame = image.frame;
  let points = cache.get(frame);
  if (!points) {
    const canvas = document.createElement('canvas');
    canvas.width = frame.cutWidth;
    canvas.height = frame.cutHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(frame.source.image as HTMLImageElement, frame.cutX, frame.cutY, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    points = outline(context.getImageData(0, 0, canvas.width, canvas.height));
    cache.set(frame, points);
  }
  const polygon = points.map(({ x, y }) => ({
    x: image.x + (x + frame.x - image.displayOriginX) * image.scaleX * (image.flipX ? -1 : 1),
    y: image.y + (y + frame.y - image.displayOriginY) * image.scaleY,
  }));
  return image.flipX ? polygon.reverse() : polygon;
}

export const corners = ({ left, right, top, bottom }: Box): Point[] => [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];

export function bounds(points: Point[]): Box {
  return {
    left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
    top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)),
  };
}

/** Distance to a convex polygon, zero inside. The picker works in CSS pixels so that its margin never zooms. */
export function distanceSquared(points: Point[], x: number, y: number) {
  let inside = true, nearest = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b.x - a.x, dy = b.y - a.y, px = x - a.x, py = y - a.y;
    if (dx * py < dy * px) inside = false;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, (px - t * dx) ** 2 + (py - t * dy) ** 2);
  }
  return inside ? 0 : nearest;
}

/**
 * Which shape a tap means, all in CSS px. With a `screen`, a model that has left it is no target, or the margin
 * would reach for it from the edge.
 */
export function picker(shapes: { id: string; depth: number; points: Point[] }[], screen?: Box) {
  const frontFirst = shapes.sort((a, b) => b.depth - a.depth).map(shape => ({ ...shape, box: bounds(shape.points) }))
    .filter(({ box }) => !screen || (box.right > screen.left && box.left < screen.right && box.bottom > screen.top && box.top < screen.bottom));
  return (x: number, y: number) => {
    let winner: string | undefined, nearest = 8 ** 2;
    for (const { id, points, box } of frontFirst) {
      if (x < box.left - 8 || x > box.right + 8 || y < box.top - 8 || y > box.bottom + 8) continue;
      const distance = distanceSquared(points, x, y);
      if (distance === 0) return id;
      if (distance < nearest || (distance === nearest && !winner)) {
        nearest = distance;
        winner = id;
      }
    }
    return winner;
  };
}

/**
 * The side of the largest square of CSS pixels in `box` where every tap is `mine`, counted up to `enough`.
 * Each cell holds the largest square that ends there.
 */
export function ownSquare(mine: (x: number, y: number) => boolean, box: Box, enough: number) {
  const left = Math.floor(box.left), width = Math.ceil(box.right) - left;
  let above = new Array<number>(width + 1).fill(0), largest = 0;
  for (let y = Math.floor(box.top); y < box.bottom && largest < enough; y++) {
    const row = [0];
    for (let i = 1; i <= width; i++) {
      row[i] = mine(left + i - 0.5, y + 0.5) ? 1 + Math.min(row[i - 1]!, above[i]!, above[i - 1]!) : 0;
      largest = Math.max(largest, row[i]!);
    }
    above = row;
  }
  return Math.min(largest, enough);
}
