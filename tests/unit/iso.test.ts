import { describe, expect, it } from 'vitest';
import { compareDepth, depthKey, project, unproject, type IsoView } from '../../src/scene/iso';

const plain: IsoView = { tileW: 64, tileH: 32, offsetX: 0, offsetY: 0, zoom: 1 };
const camera: IsoView = { tileW: 80, tileH: 40, offsetX: 400, offsetY: -30, zoom: 1.5 };

describe('isometric projection', () => {
  it('follows the TR §3.3 formulas', () => {
    expect(project({ x: 3, y: 1 }, plain)).toEqual({ x: 64, y: 64 });
  });

  it('applies zoom before the camera offset', () => {
    expect(project({ x: 3, y: 1 }, camera)).toEqual({ x: 520, y: 90 });
  });

  it('round trips both ways, including fractions and negatives', () => {
    for (const view of [plain, camera, { ...camera, zoom: 0.7 }]) {
      for (const point of [{ x: 0, y: 0 }, { x: 11, y: 7 }, { x: 2.25, y: 6.75 }, { x: -3, y: 4.5 }]) {
        for (const result of [unproject(project(point, view), view), project(unproject(point, view), view)]) {
          expect(result.x).toBeCloseTo(point.x, 9);
          expect(result.y).toBeCloseTo(point.y, 9);
        }
      }
    }
  });
});

describe('depth order', () => {
  it('draws the larger x + y in front, whatever the ID', () => {
    expect(compareDepth(depthKey({ x: 1, y: 1 }, 'z'), depthKey({ x: 3, y: 0 }, 'a'))).toBeLessThan(0);
  });

  it('breaks ties by ID independently of input order', () => {
    const keys = [depthKey({ x: 2, y: 1 }, 'npc-2'), depthKey({ x: 0, y: 3 }, 'hero'), depthKey({ x: 1.5, y: 1.5 }, 'npc-1')];
    const order = (input: typeof keys) => [...input].sort(compareDepth).map((key) => key.id);

    expect(order(keys)).toEqual(['hero', 'npc-1', 'npc-2']);
    expect(order([...keys].reverse())).toEqual(['hero', 'npc-1', 'npc-2']);
    expect(compareDepth(keys[0], keys[0])).toBe(0);
  });
});
