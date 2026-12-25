import { describe, expect, it } from 'vitest';
import { cameraTransition, frameCamera } from '../../src/scene/camera';

const insets = { top: 90, bottom: 90, left: 10, right: 10 };
describe('camera framing', () => {
  it.each([[960, 540], [1280, 720]])('fits each projected view at %ix%i', (width, height) => {
    const scaled = Object.fromEntries(Object.entries(insets).map(([key, value]) => [key, value * width / 960])) as typeof insets;
    const kitchen = frameCamera('kitchen', width, height, scaled);
    const dining = frameCamera('dining', width, height, scaled);
    const overview = frameCamera('overview', width, height, scaled);
    expect(kitchen.x).toBeLessThan(dining.x);
    expect(kitchen.y).toBeLessThan(dining.y);
    expect(kitchen.zoom).toBeGreaterThan(overview.zoom);
    expect(dining.zoom).toBeCloseTo(kitchen.zoom);
    expect(overview.zoom).toBeGreaterThan(0);
  });
  it('retargets an interrupted transition from its current transform and snaps', () => {
    const motion = cameraTransition({ x: 0, y: 0, zoom: 1 });
    motion.retarget({ x: 100, y: 50, zoom: 2 });
    expect(motion.step(100)).toEqual({ x: 50, y: 25, zoom: 1.5 });
    motion.retarget({ x: 10, y: 5, zoom: 1 });
    expect(motion.step(100)).toEqual({ x: 30, y: 15, zoom: 1.25 });
    motion.retarget({ x: 4, y: 3, zoom: 2 }, true);
    expect(motion.step(0)).toEqual({ x: 4, y: 3, zoom: 2 });
  });
});
