import { describe, expect, it } from 'vitest';
import { roomOf } from '../../src/core/room';
import { startLayout } from '../../src/content/layout';
import { cameraTransition, clampRoom, roomZoomLimits, resizeFreeView, zoomRoom, clearShift, inSight, frameSilhouettes, overlap, viewClear, type Box, type CameraTransform, type Framing, freeShift } from '../../src/scene/camera';
import { project, view as iso } from '../../src/scene/iso';
import { guestNotices, heatNotices } from '../../src/ui/notices';

/** Boxes about as large as the models, in place of the outlines of the pictures. */
const outlines = (layout = startLayout) => new Map(layout.entries.map(({ id, position, footprint }) => {
  const { x, y } = project({ x: position.x + footprint.w, y: position.y + footprint.h }, iso);
  return [id, { left: x - 32, right: x + 32, top: y - 64, bottom: y }];
}));
const frame = (framing: Framing, width: number, height: number, hud: Box[], layout = startLayout, others: Box[] = []) => frameSilhouettes(framing, width, height, hud, layout, outlines(layout), others);
const clear = (view: CameraTransform, framing: Framing, width: number, height: number, hud: Box[], layout = startLayout) => viewClear(view, framing, width, height, hud, layout, outlines(layout));

describe('camera framing', () => {
  it.each([[960, 540], [1280, 720]])('fits each projected view at %ix%i', (width, height) => {
    const kitchen = frame('kitchen', width, height, []);
    const dining = frame('dining', width, height, []);
    const overview = frame('overview', width, height, []);
    expect(kitchen.x).toBeLessThan(dining.x);
    expect(kitchen.y).toBeLessThan(dining.y);
    expect(kitchen.zoom).toBeGreaterThan(overview.zoom);
    // The hall has nothing along its back wall.
    expect(dining.zoom).toBeGreaterThanOrEqual(kitchen.zoom);
    expect(overview.zoom).toBeGreaterThan(0);
  });
  it('shifts around the clock and the portraits at full height', () => {
    const hud = [{ left: 0, top: 0, right: 390, bottom: 140 }, { left: 0, top: 285, right: 390, bottom: 390 }];
    const centered = frame('kitchen', 844, 390, []);
    const shifted = frame('kitchen', 844, 390, hud);
    expect(shifted.zoom).toBe(centered.zoom);
    expect(shifted.zoom).toBeGreaterThanOrEqual(1.08);
    expect(shifted.x).toBeLessThan(centered.x);
    expect(clear(centered, 'kitchen', 844, 390, hud)).toBe(false);
    expect(clear(shifted, 'kitchen', 844, 390, hud)).toBe(true);
  });

  it('can request compact controls before shrinking the view', () => {
    const hud = [{ left: 0, top: 0, right: 844, bottom: 390 }];
    expect(frameSilhouettes('kitchen', 844, 390, hud, startLayout, outlines(), [], 1)).toBeNull();
    expect(frame('kitchen', 844, 390, hud).zoom).toBeCloseTo(1.08);
  });

  it('keeps the 390 px zoom limit when the canvas rounds down to a fractional height', () => {
    const hud = [{ left: 0, top: 0, right: 844, bottom: 390 }];
    expect(frame('dining', 844, 389.9375, hud).zoom).toBeCloseTo(1.08);
  });

  it('shrinks around a panel, and at the limit covers the least', () => {
    const column = { left: 230, top: 60, right: 300, bottom: 200 };
    const shrunk = frame('kitchen', 667, 320, [column]);
    expect(shrunk.zoom).toBeLessThan(frame('kitchen', 667, 320, []).zoom);
    expect(clear(shrunk, 'kitchen', 667, 320, [column])).toBe(true);
    // Too wide to pass on either side: the room still moves away from it.
    const wall = { left: 0, top: 60, right: 400, bottom: 260 };
    const least = frame('kitchen', 667, 320, [wall]);
    expect(least.zoom).toBeCloseTo(0.78);
    expect(clear(least, 'kitchen', 667, 320, [wall])).toBe(false);
    expect(least.x).toBeLessThan(shrunk.x);
  });

  it('stops shrinking at the share it is given', () => {
    const column = [{ left: 230, top: 60, right: 300, bottom: 200 }];
    const full = frame('kitchen', 667, 320, []).zoom, shrunk = frame('kitchen', 667, 320, column).zoom;
    const least = (share: number) => frameSilhouettes('kitchen', 667, 320, column, startLayout, outlines(), [], share);
    expect(least(shrunk / full - 0.02)!.zoom).toBeCloseTo(shrunk);
    expect(least(shrunk / full + 0.02)).toBeNull();
  });

  it('lets bare floor leave the screen before it covers a table', () => {
    // The hall with its terrace on the smallest phone, while the heroes talk.
    const { layout } = roomOf({ built: ['terrace'] });
    const hud = [[8, 8, 224, 66], [422, 8, 659, 52], [8, 268, 218, 312], [217, 76, 475, 143]].map(([left, top, right, bottom]) => ({ left: left!, top: top!, right: right!, bottom: bottom! }));
    const seen = frame('dining', 667, 320, hud, layout);
    expect(clear(seen, 'dining', 667, 320, hud, layout)).toBe(true);
  });

  it('tells a view that still clears the HUD from one that does not', () => {
    const view = frame('kitchen', 844, 390, []);
    expect(clear(view, 'kitchen', 844, 390, [{ left: 0, top: 0, right: 100, bottom: 60 }])).toBe(true);
    expect(clear(view, 'kitchen', 844, 390, [{ left: 400, top: 60, right: 480, bottom: 120 }])).toBe(false);
    expect(clear({ ...view, x: view.x + 300 }, 'kitchen', 844, 390, [])).toBe(false);
  });

  it('makes room for the places of the guests too', () => {
    // Somebody in the far corner of the line, under the clock in a view that shows only the tables.
    const guest = { left: 716, right: 756, top: 190, bottom: 274 };
    const bare = frame('dining', 844, 390, []);
    const at = { x: 422 + (guest.left - bare.x) * bare.zoom, y: 195 + (guest.top - bare.y) * bare.zoom };
    const hud = [{ left: at.x, top: 0, right: at.x + 60, bottom: at.y + 30 }];
    const seen = frame('dining', 844, 390, hud, startLayout, [guest]);
    expect(viewClear(seen, 'dining', 844, 390, hud, startLayout, outlines(), [guest])).toBe(true);
    expect(viewClear(bare, 'dining', 844, 390, hud, startLayout, outlines(), [guest])).toBe(false);
  });

  it('moves a cut sign the shortest way onto the screen and off the HUD', () => {
    const button = { left: 500, top: 0, right: 580, bottom: 50 };
    expect(clearShift({ left: 100, top: 100, right: 160, bottom: 120 }, 667, 320, [button])).toEqual({ dx: 0, dy: 0 });
    expect(clearShift({ left: 640, top: 100, right: 690, bottom: 120 }, 667, 320, [button])).toEqual({ dx: -25, dy: 0 });
    expect(clearShift({ left: 510, top: 40, right: 570, bottom: 52 }, 667, 320, [button])).toEqual({ dx: 0, dy: 10 });
  });

  it.each([[667, 320], [844, 390]])('fits the closed terrace label between table 7 and the HUD at %ix%i', (width, height) => {
    const table = { left: width - 150, right: width - 100, top: height - 85, bottom: height - 35 };
    const control = { left: width - 55, right: width - 8, top: height - 52, bottom: height - 8 };
    const label = { left: width - 85, right: width + 3, top: height - 64, bottom: height - 20 };
    const { dx, dy } = clearShift(label, width, height, [table, control]);
    const moved = { left: label.left + dx, right: label.right + dx, top: label.top + dy, bottom: label.bottom + dy };
    expect(overlap(moved, table)).toBe(0);
    expect(overlap(moved, control)).toBe(0);
    expect(overlap(moved, { left: 0, right: width, top: 0, bottom: height })).toBe(88 * 44);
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

describe('a free place for a mark', () => {
  const mark = { left: 0, top: 0, right: 20, bottom: 10 }, reach = { side: 40, up: 40, down: 10 };

  it('goes up over what is in its way rather than as far to the side', () => {
    expect(freeShift(mark, [{ left: 5, top: 4, right: 45, bottom: 14 }], reach)).toEqual({ dx: 0, dy: -6 });
  });

  it('stays inside `within`, and there is none beyond the reach', () => {
    const wall = [{ left: -100, top: -100, right: 100, bottom: 5 }];
    expect(freeShift(mark, wall, reach)).toEqual({ dx: 0, dy: 5 });
    expect(freeShift(mark, wall, reach, { left: 0, top: 0, right: 20, bottom: 14 })).toBeNull();
  });

  it('keeps off a box whose edges are getters, as Phaser’s are', () => {
    const rectangle = new class { get left() { return 5; } get right() { return 45; } get top() { return 4; } get bottom() { return 14; } }();
    expect(freeShift(mark, [rectangle], reach)).toEqual({ dx: 0, dy: -6 });
  });
});

describe('free room bounds', () => {
  it('preserves a free view on resize and clamps it to the new viewport and zoom limits', () => {
    const layout = roomOf({ built: ['larger-hall', 'terrace'] }).layout;
    const places = outlines(layout), view = { x: 0, y: 0, zoom: 2 };
    const original = clampRoom(view, 667, 320, layout);
    const resized = resizeFreeView(original, 844, 390, layout, places);
    expect(resized).toEqual(clampRoom(original, 844, 390, layout));
    expect(resized.zoom).toBe(original.zoom);
    const limits = roomZoomLimits(844, 390, layout, places);
    expect(resizeFreeView({ ...view, zoom: 0.001 }, 844, 390, layout, places).zoom).toBe(limits.min);
    expect(resizeFreeView({ ...view, zoom: 100 }, 844, 390, layout, places).zoom).toBe(limits.max);
  });
  it.each([[667, 320], [844, 390]])('clamps every edge at %i by %i with built expansions', (width, height) => {
    for (const built of [[], ['larger-hall'], ['terrace'], ['larger-hall', 'terrace']]) {
      const layout = roomOf({ built }).layout;
      const areas = [layout.zones.kitchen, layout.zones.dining, ...(layout.terrace ? [layout.terrace] : [])];
      const points = areas.flatMap(({ x, y, w, h }) => [project({ x, y }, iso), project({ x: x + w, y }, iso), project({ x, y: y + h }, iso), project({ x: x + w, y: y + h }, iso)]);
      const zoom = 4;
      const left = Math.min(...points.map(p => p.x)), right = Math.max(...points.map(p => p.x));
      const top = Math.min(...points.map(p => p.y)), bottom = Math.max(...points.map(p => p.y));
      expect(clampRoom({ x: -1e5, y: -1e5, zoom }, width, height, layout)).toEqual({ x: left + width / 2 / zoom, y: top + height / 2 / zoom, zoom });
      expect(clampRoom({ x: 1e5, y: 1e5, zoom }, width, height, layout)).toEqual({ x: right - width / 2 / zoom, y: bottom - height / 2 / zoom, zoom });
    }
  });
});

describe('free zoom', () => {
  it('keeps the world point under a moving midpoint or wheel cursor until clamped', () => {
    const width = 667, height = 320, layout = roomOf({ built: ['larger-hall', 'terrace'] }).layout;
    const limits = roomZoomLimits(width, height, layout, outlines(layout));
    const current = clampRoom({ x: 0, y: 0, zoom: 2 }, width, height, layout);
    for (const to of [{ x: 340, y: 165 }, { x: 335, y: 160 }]) {
      const from = { x: 335, y: 160 }, next = zoomRoom(current, from, to, 1.1, width, height, layout, limits);
      expect(next.x + (to.x - width / 2) / next.zoom).toBeCloseTo(current.x + (from.x - width / 2) / current.zoom);
      expect(next.y + (to.y - height / 2) / next.zoom).toBeCloseTo(current.y + (from.y - height / 2) / current.zoom);
    }
  });
  it.each([[667, 320], [844, 390]])('fits the room at minimum and limits close zoom at %i by %i', (width, height) => {
    for (const built of [[], ['larger-hall'], ['terrace'], ['larger-hall', 'terrace']]) {
      const layout = roomOf({ built }).layout, places = outlines(layout), limits = roomZoomLimits(width, height, layout, places);
      const point = { x: width / 2, y: height / 2 };
      const min = zoomRoom({ x: 0, y: 0, zoom: 1 }, point, point, 0.001, width, height, layout, limits);
      expect(min.zoom).toBe(limits.min);
      for (const box of places.values()) {
        expect(Math.abs(box.left - min.x) * min.zoom).toBeLessThanOrEqual(width / 2);
        expect(Math.abs(box.right - min.x) * min.zoom).toBeLessThanOrEqual(width / 2);
        expect(Math.abs(box.top - min.y) * min.zoom).toBeLessThanOrEqual(height / 2);
        expect(Math.abs(box.bottom - min.y) * min.zoom).toBeLessThanOrEqual(height / 2);
      }
      expect(zoomRoom(min, point, point, 1e6, width, height, layout, limits).zoom).toBe(limits.max);
      expect(limits.max).toBeGreaterThan(limits.min);
    }
  });
});

describe('what the player sees', () => {
  const stove = outlines().get('stove')!;
  const middle = { x: (stove.left + stove.right) / 2, y: (stove.top + stove.bottom) / 2 };

  it('counts a model that is whole on the screen with its middle clear of the HUD', () => {
    // 128 CSS px square at this zoom.
    const view = { ...middle, zoom: 2 };
    expect(inSight(stove, view, 844, 390, [])).toBe(true);
    // Just inside the right edge and just past it, then cut by the head of the screen.
    expect(inSight(stove, { ...view, x: middle.x - 178 }, 844, 390, [])).toBe(true);
    expect(inSight(stove, { ...view, x: middle.x - 180 }, 844, 390, [])).toBe(false);
    expect(inSight(stove, { ...view, y: middle.y + 66 }, 844, 390, [])).toBe(false);
    expect(inSight(stove, view, 844, 390, [{ left: 400, top: 170, right: 440, bottom: 210 }])).toBe(false);
    expect(inSight(stove, view, 844, 390, [{ left: 0, top: 0, right: 370, bottom: 140 }])).toBe(true);
  });

  it('lets a notice follow a stove or a guest out of view and back', () => {
    const start = { ...middle, zoom: 2.5 };
    const limits = roomZoomLimits(844, 390, startLayout, outlines());
    const drag = (from: CameraTransform, dx: number, dy: number) => zoomRoom(from, { x: 422, y: 195 }, { x: 422 + dx, y: 195 + dy }, 1, 844, 390, startLayout, limits);
    const notices = (view: CameraTransform) => {
      const unseen = new Set(inSight(stove, view, 844, 390, []) ? [] : ['stove', 'guest']);
      return [...heatNotices('ready', 'fried-eggs', unseen), ...guestNotices([{ id: 'guest', phase: 'ordering', patience: 1 }], unseen)].map(({ id }) => id);
    };
    expect(notices(start)).toEqual([]);
    const away = drag(start, -2000, -2000);
    expect(notices(away)).toEqual(['stove', 'guest-order']);
    expect(notices(drag(away, (away.x - start.x) * start.zoom, (away.y - start.y) * start.zoom))).toEqual([]);
  });
});
