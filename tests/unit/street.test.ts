import { describe, expect, it } from 'vitest';
import { overlap, type Box } from '../../src/scene/camera';
import { laneBox } from '../../src/scene/art';
import { corners } from '../../src/scene/touch';
import { project, view } from '../../src/scene/iso';
import { startLayout } from '../../src/content/layout';
import { wholeRoom } from '../../src/core/room';
import { createRain, createStreet, DOOR, drawn, FADE, guestApproach, guestRoute, lights, MAX_STEP, poseOval, rainParts, streetParts, SWAY, touches, WAIT, type Cover, type Pose } from '../../src/scene/street';

const parts = streetParts(laneBox);
const cover = (box: Box): Cover => ({ points: corners(box), near: 0 });
/** The frame as it is drawn now, null while it cannot be seen. */
function poseBox({ frame, x, y, scale, alpha }: Pose) {
  if (!alpha) return null;
  const box = laneBox(frame), wide = (box.right - box.left) / 2 * scale, high = (box.bottom - box.top) / 2 * scale;
  return { left: x - wide, right: x + wide, top: y - high, bottom: y + high };
}
const part = (id: string) => parts.find(item => item.id === id)!;
const everywhere: Box = { left: -1e4, right: 1e4, top: -1e4, bottom: 1e4 };
/** Longer than the slowest part takes, in ticks. */
const LONG = 4000;
const ages = Array.from({ length: LONG }, (_, i) => i);
/** Runs a street for so many ticks and gives the age of each part. */
const run = (street: ReturnType<typeof createStreet>, from: number, ticks: number, seen = everywhere, covered: Cover[] = []) => {
  for (let i = 0; i <= ticks; i++) street.step(from + i, seen, covered);
  return Object.fromEntries(street.parts.map(({ id, age }) => [id, age]));
};

describe('the movement of the lane', () => {
  it('has every kind of it', () => {
    expect(new Set(parts.map(({ id }) => id.replace(/-\d+$/, '')))).toEqual(new Set(['glint', 'crown', 'laundry', 'smoke', 'cloud']));
  });

  it('is slow: in a tick nothing visible goes farther than a unit and a half or changes its strength much', () => {
    for (const { id, poses } of parts) for (const age of ages) {
      poses(age).forEach((pose, i) => {
        const next = poses(age + 1)[i]!;
        // A frame of the laundry has its own middle, and a puff or a cloud starts anew where it cannot be seen.
        if (id === 'laundry' || Math.min(pose.alpha, next.alpha) < 0.1) return;
        expect(Math.hypot(next.x - pose.x, next.y - pose.y), `${id} at ${age}`).toBeLessThan(1.5);
        expect(Math.abs(next.alpha - pose.alpha), `${id} at ${age}`).toBeLessThan(0.13);
      });
    }
  });

  it('sways a tree top by no more than its limit, so the crown under it never shows', () => {
    for (const { id, poses } of parts.filter(({ id }) => id.startsWith('crown'))) {
      const still = laneBox(id), xs = ages.map(age => poses(age)[0]!.x - (still.left + still.right) / 2);
      expect(Math.max(...xs)).toBeGreaterThan(SWAY * 0.7);
      expect(Math.min(...xs)).toBeLessThan(-SWAY * 0.7);
      for (const age of ages) {
        const box = poseBox(poses(age)[0]!)!;
        expect(box.left).toBeLessThan(still.left + 0.5);
        expect(box.right).toBeGreaterThan(still.right - 0.5);
      }
    }
  });

  it('keeps every part inside its area', () => {
    for (const { id, area, poses } of parts) for (const age of ages) for (const pose of poses(age)) {
      const box = poseBox(pose);
      if (!box) continue;
      expect(box.left, id).toBeGreaterThanOrEqual(area.left);
      expect(box.right, id).toBeLessThanOrEqual(area.right);
      expect(box.top, id).toBeGreaterThanOrEqual(area.top);
      expect(box.bottom, id).toBeLessThanOrEqual(area.bottom);
    }
  });

  it('leads the cloud past the room and the terrace, with a pause between two of them', () => {
    const corner = project({ x: 0, y: 0 }, view), terrace = wholeRoom.terrace!;
    // The walls stand 66 units over the floor. The larger hall and the terrace lie farther down the screen.
    const wallTop = (x: number) => corner.y - 66 + Math.abs(x - corner.x) / 2;
    const deck = project({ x: terrace.x, y: terrace.y }, view).y - 30;
    let shown = 0;
    for (const age of ages) {
      const box = poseBox(part('cloud').poses(age)[0]!);
      if (!box) continue;
      shown++;
      for (const x of [box.left, Math.min(box.right, Math.max(box.left, corner.x)), box.right]) expect(box.bottom, `at ${age}`).toBeLessThanOrEqual(wallTop(x));
      expect(box.bottom).toBeLessThan(deck);
    }
    expect(shown).toBeGreaterThan(LONG * 0.4);
    expect(shown).toBeLessThan(LONG * 0.7);
  });
});

describe('the clocks of the lane', () => {
  it('follow the time of the game, and stand when it stands', () => {
    const street = createStreet(laneBox), before = street.parts.map(({ age }) => age);
    street.step(500, everywhere, []);
    expect(street.parts.map(({ age }) => age)).toEqual(before);
    street.step(502.5, everywhere, []);
    expect(street.parts.map(({ age }) => age)).toEqual(before.map(age => age + 2.5));
    street.step(502.5, everywhere, []);
    expect(street.parts.map(({ age }) => age)).toEqual(before.map(age => age + 2.5));
  });

  it('do not play back a jump, and go on after the clock starts again', () => {
    const street = createStreet(laneBox), start = part('smoke') && street.parts[0]!.age;
    street.step(100, everywhere, []);
    street.step(9000, everywhere, []);
    expect(street.parts[0]!.age).toBe(start + MAX_STEP);
    street.step(0, everywhere, []);
    expect(street.parts[0]!.age).toBe(start + MAX_STEP);
    street.step(1, everywhere, []);
    expect(street.parts[0]!.age).toBe(start + MAX_STEP + 1);
  });

  it('stand for what is off the screen and go on from there', () => {
    const street = createStreet(laneBox), start = street.parts.find(({ id }) => id === 'crown-1')!.age;
    const seen = part('laundry').area;
    const held = run(street, 0, 50, seen);
    for (const { id, area } of parts) {
      if (overlap(area, seen)) expect(held[id], id).toBeGreaterThan(start);
      else expect(held[id], id).toBe(id === 'cloud' || id === 'cat' ? 0 : start);
    }
    expect(run(street, 50, 10)['crown-1']).toBe(start + 10 + (overlap(part('crown-1').area, seen) ? 50 : 0));
  });

  it('stand under a mark until it is gone, while the rest moves', () => {
    const street = createStreet(laneBox), mark = laneBox('crown-2'), start = street.parts.find(({ id }) => id === 'crown-2')!.age;
    const held = run(street, 0, 30, everywhere, [cover({ left: mark.left + 10, right: mark.left + 40, top: mark.top + 10, bottom: mark.top + 30 })]);
    expect(held['crown-2']).toBe(start);
    expect(held['laundry']).toBe(start + 30);
    expect(run(street, 30, 5)['crown-2']).toBe(start + 5);
  });

  it('mind the shape and not its corners, and the margin round a place', () => {
    const oval = { x: 0, y: 0, rx: 20, ry: 10 }, at = (left: number, top: number) => corners({ left, top, right: left + 30, bottom: top + 30 });
    expect(touches(oval, { points: at(12, 5), near: 0 })).toBe(true);
    expect(touches(oval, { points: at(16, 8), near: 0 })).toBe(false);
    expect(touches(oval, { points: at(16, 8), near: 4 })).toBe(true);
    // Wholly inside, either way round.
    expect(touches(oval, { points: at(-15, -15), near: 0 })).toBe(true);
    expect(touches({ ...oval, rx: 2, ry: 2 }, { points: at(-15, -15), near: 0 })).toBe(true);
  });

  it('wait while the camera has taken a part off the screen, and go on when it looks again', () => {
    const street = createStreet(laneBox), cloud = street.parts.find(({ id }) => id === 'cloud')!;
    run(street, 0, 240);
    const age = cloud.age, shown = poseBox(cloud.poses(age)[0]!)!;
    // The view still touches the cloud's way, but not the cloud.
    const away = { ...everywhere, right: shown.left - 40 };
    expect(overlap(cloud.area, away)).toBeGreaterThan(0);
    run(street, 240, WAIT * 2, away);
    expect(cloud.age).toBe(age);
    run(street, 240 + WAIT * 2, 10);
    expect(cloud.age).toBe(age + 10);
  });

  it('let a visit that the camera has left wait only so long, so that others can come', () => {
    const street = createStreet(laneBox, () => 0), cat = street.parts.find(({ id }) => id === 'visitors')!;
    run(street, 0, 260);
    const age = cat.age, shown = poseBox(cat.poses(age)[0]!)!;
    const away = { ...everywhere, right: shown.left - 40 };
    expect(overlap(cat.area, away)).toBeGreaterThan(0);
    run(street, 260, WAIT, away);
    expect(cat.age).toBe(age);
    run(street, 260 + WAIT, 30, away);
    expect(cat.age).toBeGreaterThan(age + 20);
  });

  it('let what leaves the screen by itself go on', () => {
    const street = createStreet(laneBox, () => 0.4), cyclist = street.parts.find(({ id }) => id === 'visitors')!;
    // A view that the way of the cyclist only starts in.
    run(street, 0, 1);
    const start = 200 + 400 * 0.4, first = poseBox(cyclist.poses(start + 10)[0]!)!;
    const seen = { ...everywhere, left: first.left };
    run(street, 1, Math.ceil(start) + 200, seen);
    expect(cyclist.age).toBeGreaterThan(start + 160);
  });

  it('thin a walker out before a mark and bring it back after', () => {
    const street = createStreet(laneBox, () => 0.4), cyclist = street.parts.find(({ id }) => id === 'visitors')!;
    const start = 200 + 400 * 0.4, at = poseBox(cyclist.poses(start + 80)[0]!)!;
    const x = (at.left + at.right) / 2, y = (at.top + at.bottom) / 2;
    const mark = cover({ left: x - 2, right: x + 2, top: y - 2, bottom: y + 2 }), dims: number[] = [];
    for (let now = 0; now <= start + 159; now++) {
      street.step(now, everywhere, [mark]);
      if (cyclist.age <= start) continue;
      dims.push(cyclist.dim);
      const oval = poseOval(drawn(cyclist)[0]!, laneBox);
      if (oval) expect(touches(oval, mark)).toBe(false);
    }
    expect(dims).toContain(0);
    expect([dims[0], dims.at(-1)]).toEqual([1, 1]);
    for (const [i, dim] of dims.slice(1).entries()) if (dim) expect(Math.abs(dim - dims[i]!)).toBeLessThanOrEqual(1 / FADE + 1e-9);
  });

  it('hold a glint under a mark and leave it out of the picture', () => {
    const street = createStreet(laneBox), glint = street.parts.find(({ id }) => id === 'glint-1')!, age = glint.age;
    run(street, 0, 10, everywhere, [cover(glint.area)]);
    expect([glint.age, glint.dim]).toEqual([age, 0]);
    run(street, 10, 10);
    expect([glint.age, glint.dim]).toEqual([age + 10, 1]);
  });

  it('stop a cloud before a mark in its way', () => {
    const street = createStreet(laneBox), { area } = part('cloud');
    const mark = cover({ left: area.right - 200, right: area.right - 150, top: area.top, bottom: area.bottom });
    for (let now = 0; now < 1000; now++) {
      street.step(now, everywhere, [mark]);
      const cloud = street.parts.find(({ id }) => id === 'cloud')!, oval = poseOval(cloud.poses(cloud.age)[0]!, laneBox);
      if (oval) expect(touches(oval, mark)).toBe(false);
    }
    expect(street.parts.find(({ id }) => id === 'cloud')!.age).toBeGreaterThan(100);
  });
});


describe('the rain and the lamps', () => {
  it('keeps every drop and ring inside its area, and they fall and open without end', () => {
    for (const { id, area, poses } of rainParts()) for (let age = 0; age < 100; age++) for (const pose of poses(age)) {
      const box = poseBox(pose);
      if (!box) continue;
      expect(box.left, id).toBeGreaterThanOrEqual(area.left);
      expect(box.right, id).toBeLessThanOrEqual(area.right);
      expect(box.top, id).toBeGreaterThanOrEqual(area.top);
      expect(box.bottom, id).toBeLessThanOrEqual(area.bottom);
    }
  });

  it('lets a drop under a mark fall on unseen, so that none hangs in the air', () => {
    const rain = createRain(laneBox), drop = rain.parts.find(({ id }) => id === 'drop-1')!, age = drop.age;
    run(rain, 0, 20, everywhere, [cover(drop.area)]);
    expect([drop.age, drop.dim]).toEqual([age + 20, 0]);
    run(rain, 20, 5);
    expect([drop.age, drop.dim]).toEqual([age + 25, 1]);
  });

  it('draws no drop in a still picture of reduced motion, and keeps the rings that are clear', () => {
    const rain = createRain(laneBox), ring = rain.parts.find(({ id }) => id === 'ripple-1')!;
    const drops = rain.parts.filter(({ id }) => id.startsWith('drop'));
    rain.still([cover(ring.area)], false);
    expect(ring.dim).toBe(0);
    expect(drops.some(({ dim }) => dim === 1)).toBe(true);
    rain.still([], true);
    expect(ring.dim).toBe(1);
    expect(drops.every(({ dim }) => dim === 0)).toBe(true);
    // The pause over it ends: the drops are back with the first step.
    run(rain, 0, 1);
    expect(drops.every(({ dim }) => dim === 1)).toBe(true);
  });

  it('has a pane in the sheet for every lit window and lamp, the lamps lighting the ground below', () => {
    const lit = lights(laneBox);
    expect(lit.map(({ frame }) => frame.replace(/-\d+$/, ''))).toEqual([...Array(6).fill('lit'), ...Array(3).fill('lamp-lit')]);
    for (const { pool, frame } of lit) expect((pool ?? 0) > 20, frame).toBe(frame.startsWith('lamp'));
  });
});

describe('the rare visitors', () => {
  it('shares one schedule with 20–60 second gaps and shows every kind over an hour', () => {
    let seed = 17;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const street = createStreet(laneBox, random), visitor = street.parts.find(part => part.id === 'visitors')!;
    const starts: number[] = [], ends: number[] = [], frames = new Set<string>();
    let active = false;
    for (let tick = 0; tick <= 36000; tick++) {
      street.step(tick, everywhere, []);
      const poses = visitor.poses(visitor.age), visible = poses.filter(pose => pose.alpha > 0);
      expect(visible.length).toBeLessThanOrEqual(1);
      if (visible.length && !active) starts.push(tick);
      if (!visible.length && active) ends.push(tick);
      visible.forEach(pose => frames.add(pose.frame));
      active = visible.length > 0;
    }
    expect(starts.length).toBeGreaterThan(50);
    expect(frames).toEqual(new Set(['cat-walk', 'cat-sit', 'sparrows', 'cyclist', 'neighbour', 'shutter-closed', 'shutter-half']));
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i]! - ends[i - 1]!).toBeGreaterThanOrEqual(200);
      expect(starts[i]! - ends[i - 1]!).toBeLessThanOrEqual(601);
    }
  });

  it('opens and closes the shutter at the same window', () => {
    let draw = 0;
    const visitor = createStreet(laneBox, () => draw++ % 2 ? 0.8 : 0).parts.find(part => part.id === 'visitors')!;
    const closed = visitor.poses(220)[0]!, opened = visitor.poses(270)[0]!, closedAgain = visitor.poses(330)[0]!;
    expect([closed.frame, opened.frame, closedAgain.frame]).toEqual(['shutter-closed', 'shutter-half', 'shutter-closed']);
    expect(Math.hypot(closed.x - opened.x, closed.y - opened.y)).toBeLessThan(3);
    expect([closed.alpha, opened.alpha, closedAgain.alpha]).toEqual([1, 1, 1]);
  });

  it.each([
    ['cat', 0], ['sparrows', 0.2], ['cyclist', 0.4], ['neighbour', 0.6], ['shutter', 0.8],
  ])('keeps the %s in its area and holds it at a covered pose', (_kind, choice) => {
    let draw = 0;
    const street = createStreet(laneBox, () => draw++ % 2 ? choice : 0);
    const visitor = street.parts.find(part => part.id === 'visitors')!;
    run(street, 0, 220);
    const pose = visitor.poses(visitor.age)[0]!;
    expect(pose.alpha).toBeGreaterThan(0);
    for (let age = 201; age < 360; age++) {
      const box = poseBox(visitor.poses(age)[0]!);
      if (!box) continue;
      expect(box.left).toBeGreaterThanOrEqual(visitor.area.left);
      expect(box.right).toBeLessThanOrEqual(visitor.area.right);
      expect(box.top).toBeGreaterThanOrEqual(visitor.area.top);
      expect(box.bottom).toBeLessThanOrEqual(visitor.area.bottom);
    }
    // Under a mark it goes on unseen, or it would hang there and no other visitor would come.
    const mark = cover(visitor.area), age = visitor.age;
    run(street, 220, 10, everywhere, [mark]);
    expect([visitor.age, visitor.dim]).toEqual([age + 10, 0]);
    expect(drawn(visitor)[0]!.alpha).toBe(0);
    run(street, 230, FADE);
    expect(visitor.dim).toBe(1);
  });
});

describe('the way of a guest to the door', () => {
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const shares = Array.from({ length: 1001 }, (_, i) => i / 1000);

  it.each([false, true])('goes through the door to the core\'s cell, with the terrace %s', terrace => {
    const route = guestRoute(terrace);
    expect(route.slice(-2)).toEqual([DOOR, startLayout.guestCells.door]);
    // It crosses the wall's line only on the threshold.
    const feet = shares.map(share => guestApproach(share, terrace).foot);
    feet.forEach((foot, i) => {
      const before = feet[i - 1];
      if (before && before.x > DOOR.x && foot.x <= DOOR.x) expect(Math.abs(foot.y - DOOR.y)).toBeLessThan(0.1);
    });
    const last = guestApproach(1, terrace).foot;
    expect(last.x).toBeCloseTo(startLayout.guestCells.door.x);
    expect(last.y).toBeCloseTo(startLayout.guestCells.door.y);
  });

  it('keeps outside the deck except through the gap in its rail, and clear of the table and the open leaf', () => {
    const { x, y, w, h } = wholeRoom.terrace!;
    for (const share of shares) {
      const { foot } = guestApproach(share, true);
      if (foot.x <= x || foot.x >= x + w || foot.y <= y || foot.y >= y + h) continue;
      // Over the outer rail, art/rooms.py `gate`.
      if (foot.x > x + w - 0.2) expect(foot.y > 3.4 && foot.y < 4.25).toBe(true);
      expect(foot.y).toBeLessThanOrEqual(DOOR.y);
      // The leaf stands out from the far jamb, at 4.52 and 0.95 long.
      if (foot.x < DOOR.x + 0.95) expect(foot.y).toBeGreaterThan(4.52);
    }
  });

  it('walks by the cells covered and stops whoever is overdue one behind another', () => {
    const half = guestApproach(0.5, false);
    expect(half.halted).toBe(false);
    expect(half.step.distance).toBeGreaterThanOrEqual(0);
    expect(half.step.distance).toBeLessThan(1);
    for (const terrace of [false, true]) {
      const waiting = [0, 1, 2, 3].map(ahead => guestApproach(1, terrace, ahead));
      expect(waiting.every(({ halted }) => halted)).toBe(true);
      waiting.forEach((a, i) => waiting.slice(i + 1).forEach(b => expect(apart(a.foot, b.foot)).toBeGreaterThan(1)));
    }
    // Far more than the way has room for wait at its far end.
    expect(guestApproach(1, false, 99).foot).toEqual(guestRoute(false)[0]);
  });
});
