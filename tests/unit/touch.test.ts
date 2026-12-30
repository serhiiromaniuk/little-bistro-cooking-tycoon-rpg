import { expect, it } from 'vitest';
import { bounds, outline, ownSquare, picker } from '../../src/scene/touch';

it('uses opaque pixels and keeps the outline within twelve corners', () => {
  const data = new Uint8ClampedArray(64 * 64 * 4);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    data[(y * 64 + x) * 4 + 3] = (x - 32) ** 2 + (y - 32) ** 2 <= 20 ** 2 ? 255 : 70;
  }
  const shape = outline({ data, width: 64, height: 64, colorSpace: 'srgb' });
  expect(shape.length).toBeGreaterThan(4);
  expect(shape.length).toBeLessThanOrEqual(12);
  expect(bounds(shape)).toEqual({ left: 12, top: 12, right: 53, bottom: 53 });
});

it('takes the front silhouette, then the nearest edge within eight CSS pixels', () => {
  const box = (x: number) => [{ x, y: 0 }, { x: x + 20, y: 0 }, { x: x + 20, y: 20 }, { x, y: 20 }];
  const pick = picker([
    { id: 'back', depth: 1, points: box(0) },
    { id: 'front', depth: 2, points: box(15) },
  ]);
  expect(pick(18, 10)).toBe('front');
  expect(pick(14, 10)).toBe('back');
  expect(pick(10, 25)).toBe('back');
  expect(pick(25, 28)).toBe('front');
  expect(pick(41, 26)).toBeUndefined();
});

it('measures the largest square of a place that nothing else takes', () => {
  // 30 px wide and 40 high, with a neighbour over its right third and a button across its foot.
  const mine = (x: number, y: number) => x > 10 && x < 40 && y > 5 && y < 45 && !(x > 30 && y < 25);
  const box = { left: 0.4, right: 60, top: 0.4, bottom: 60 };
  expect(ownSquare(mine, box, 100)).toBe(20);
  expect(ownSquare((x, y) => mine(x, y) && y < 35, box, 100)).toBe(20);
  expect(ownSquare((x, y) => mine(x, y) && y < 20, box, 100)).toBe(15);
  expect(ownSquare(mine, box, 12)).toBe(12);
  expect(ownSquare(() => false, box, 28)).toBe(0);
});

it('picks the same visible model at the same point of the room at every scale', () => {
  // In units of the world: a stove, a table with a guest over its far side, and a model left of every screen.
  const box = (left: number, top: number, right: number, bottom: number) => [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
  const room = [
    { id: 'stove', depth: 1, points: box(-56, -10, -40, 10) },
    { id: 'table', depth: 2, points: box(20, 0, 70, 30) },
    // The guest means their table.
    { id: 'table', depth: 3, points: box(30, -40, 60, 10) },
    { id: 'counter', depth: 4, points: box(-700, -30, -650, 30) },
  ];
  const screen = { left: 0, top: 0, right: 844, bottom: 390 };
  for (const zoom of [0.8, 1.4, 2.5]) {
    const at = ({ x, y }: { x: number; y: number }) => ({ x: 422 + x * zoom, y: 195 + y * zoom });
    const pick = picker(room.map(shape => ({ ...shape, points: shape.points.map(at) })), screen);
    const tap = (x: number, y: number, dx = 0) => pick(at({ x, y }).x + dx, at({ x, y }).y);
    expect([tap(-48, 0), tap(45, -30), tap(25, 20)]).toEqual(['stove', 'table', 'table']);
    // The margin is 8 CSS px of the screen, whatever the scale.
    expect([tap(-40, 0, 7), tap(-40, 0, 9)]).toEqual(['stove', undefined]);
    // The small-place fallback measures what the screen gives the place: under 28 px only when zoomed far out.
    const { x, y } = at({ x: -56, y: -10 });
    const own = ownSquare((px, py) => pick(px, py) === 'stove', { left: x - 8, top: y - 8, right: x + 16 * zoom + 8, bottom: y + 20 * zoom + 8 }, 28);
    expect(own < 28).toBe(zoom === 0.8);
  }
});

it('takes no model that has left the screen, not even by the margin at its edge', () => {
  const points = [{ x: -40, y: 0 }, { x: -3, y: 0 }, { x: -3, y: 20 }, { x: -40, y: 20 }];
  const screen = { left: 0, top: 0, right: 844, bottom: 390 };
  expect(picker([{ id: 'gone', depth: 1, points }])(1, 10)).toBe('gone');
  expect(picker([{ id: 'gone', depth: 1, points }], screen)(1, 10)).toBeUndefined();
  const partly = points.map(p => ({ ...p, x: p.x + 8 }));
  expect(picker([{ id: 'partly', depth: 1, points: partly }], screen)(1, 10)).toBe('partly');
});
