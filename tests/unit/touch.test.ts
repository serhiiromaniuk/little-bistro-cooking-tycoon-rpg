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
