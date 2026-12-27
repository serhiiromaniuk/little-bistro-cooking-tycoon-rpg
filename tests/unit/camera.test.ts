import { describe, expect, it } from 'vitest';
import { roomOf } from '../../src/core/room';
import { cameraTransition, clearShift, frameCamera, viewClear } from '../../src/scene/camera';

describe('camera framing', () => {
  it.each([[960, 540], [1280, 720]])('fits each projected view at %ix%i', (width, height) => {
    const kitchen = frameCamera('kitchen', width, height, [])!;
    const dining = frameCamera('dining', width, height, [])!;
    const overview = frameCamera('overview', width, height, [])!;
    expect(kitchen.x).toBeLessThan(dining.x);
    expect(kitchen.y).toBeLessThan(dining.y);
    expect(kitchen.zoom).toBeGreaterThan(overview.zoom);
    expect(dining.zoom).toBeCloseTo(kitchen.zoom);
    expect(overview.zoom).toBeGreaterThan(0);
  });
  it('shifts around the clock and the portraits at full height', () => {
    const hud = [{ left: 0, top: 0, right: 390, bottom: 140 }, { left: 0, top: 285, right: 390, bottom: 390 }];
    const centered = frameCamera('kitchen', 844, 390, [])!;
    const shifted = frameCamera('kitchen', 844, 390, hud)!;
    expect(shifted.zoom).toBe(centered.zoom);
    expect(shifted.zoom).toBeGreaterThanOrEqual(1.08);
    expect(shifted.x).toBeLessThan(centered.x);
    // Fridge bounds, including the hit padding.
    expect(422 + (400 - 54 - shifted.x) * shifted.zoom).toBeGreaterThanOrEqual(390);
  });

  it('can request compact controls before shrinking the view', () => {
    const hud = [{ left: 0, top: 0, right: 844, bottom: 390 }];
    expect(frameCamera('kitchen', 844, 390, hud, undefined, [], false)).toBeNull();
    expect(frameCamera('kitchen', 844, 390, hud).zoom).toBeCloseTo(1.08);
  });

  it('keeps the 390 px zoom limit when the canvas rounds down to a fractional height', () => {
    const hud = [{ left: 0, top: 0, right: 844, bottom: 390 }];
    expect(frameCamera('dining', 844, 389.9375, hud).zoom).toBeCloseTo(1.08);
  });

  it('shrinks around a panel, and at the limit covers the least', () => {
    const column = { left: 230, top: 60, right: 330, bottom: 260 };
    const shrunk = frameCamera('kitchen', 667, 320, [column]);
    expect(shrunk.zoom).toBeLessThan(frameCamera('kitchen', 667, 320, []).zoom);
    expect(viewClear(shrunk, 'kitchen', 667, 320, [column])).toBe(true);
    // Too wide to pass on either side: the room still moves away from it.
    const wall = { left: 0, top: 60, right: 400, bottom: 260 };
    const least = frameCamera('kitchen', 667, 320, [wall]);
    expect(least.zoom).toBeCloseTo(0.78);
    expect(viewClear(least, 'kitchen', 667, 320, [wall])).toBe(false);
    expect(least.x).toBeLessThan(shrunk.x);
  });

  it('lets bare floor leave the screen before it covers a table', () => {
    // The hall with its terrace on the smallest phone, while the heroes talk.
    const { layout } = roomOf({ built: ['terrace'] });
    const hud = [[8, 8, 224, 66], [422, 8, 659, 52], [8, 268, 218, 312], [217, 76, 475, 143]].map(([left, top, right, bottom]) => ({ left: left!, top: top!, right: right!, bottom: bottom! }));
    const seen = frameCamera('dining', 667, 320, hud, layout);
    expect(viewClear(seen, 'dining', 667, 320, hud, layout)).toBe(true);
  });

  it('tells a view that still clears the HUD from one that does not', () => {
    const view = frameCamera('kitchen', 844, 390, []);
    expect(viewClear(view, 'kitchen', 844, 390, [{ left: 0, top: 0, right: 100, bottom: 60 }])).toBe(true);
    expect(viewClear(view, 'kitchen', 844, 390, [{ left: 380, top: 150, right: 460, bottom: 200 }])).toBe(false);
    expect(viewClear({ ...view, x: view.x + 300 }, 'kitchen', 844, 390, [])).toBe(false);
  });

  it('moves a cut sign the shortest way onto the screen and off the HUD', () => {
    const button = { left: 500, top: 0, right: 580, bottom: 50 };
    expect(clearShift({ left: 100, top: 100, right: 160, bottom: 120 }, 667, 320, [button])).toEqual({ dx: 0, dy: 0 });
    expect(clearShift({ left: 640, top: 100, right: 690, bottom: 120 }, 667, 320, [button])).toEqual({ dx: -25, dy: 0 });
    expect(clearShift({ left: 510, top: 40, right: 570, bottom: 52 }, 667, 320, [button])).toEqual({ dx: 0, dy: 10 });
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
