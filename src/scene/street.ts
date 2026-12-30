// What moves on the lane behind the room (T61): when and how far. Pure numbers; art.ts draws them. No Phaser import.
import { startLayout, type Cell } from '../content/layout';
import type { Box } from './camera';
import { overlap } from './camera';
import { project, view, type Point } from './iso';
import { bounds, distanceSquared } from './touch';

/** Of a frame of the `street` sheet: its middle in the world, turn in radians, size and strength. */
export type Pose = { frame: string; x: number; y: number; angle: number; scale: number; alpha: number };
export type Part = { id: string; /** All it ever covers. */ area: Box; poses: (age: number) => Pose[] };
/** Where a frame was rendered, in units of the world. */
type FrameBox = (frame: string) => Box;

/** Units of the world for one cell of height (art/lane.py `UP`). */
const UP = 32 * Math.SQRT2 * Math.cos(Math.PI / 6);
const spot = (x: number, y: number, z: number) => { const at = project({ x, y }, view); return { x: at.x, y: at.y - z * UP }; };
/**
 * The middle of the threshold of the door to the lane, on the hall's open side. It is straight down the screen
 * from the guests' door cell and below the line, so that a door high enough for them covers nobody who waits.
 * art/rooms.py `doorway` lays the step and the low walls here.
 */
export const DOOR: Cell = { x: startLayout.size.w, y: 5 };
/**
 * From the far end of the lane up to the door. With the terrace built the way keeps outside the deck, comes in at
 * the gap in its rail, passes before the far rail and turns to the door beyond the reach of its open leaf
 * (art/rooms.py `terrace`).
 */
const WAY = {
  lane: [{ x: 14, y: 10 }, { x: 14, y: 6 }, { x: 12.9, y: 5 }],
  terrace: [{ x: 15.7, y: 10 }, { x: 15.7, y: 3.8 }, { x: 13.2, y: 3.8 }, { x: 13.1, y: 4.85 }],
};
/** Through the door to the cell the core lets guests in and out by. */
export const guestRoute = (terrace: boolean): readonly Cell[] => [...WAY[terrace ? 'terrace' : 'lane'], DOOR, startLayout.guestCells.door];
/** Who is overdue keeps this many cells of the way behind the one before, or they would stand as one. */
export const QUEUE_GAP = 1.4;
/**
 * A guest this `share` of the way in from the far end, with so many others ahead of them who are still outside.
 * `step.distance` is the part of the cell under way, as a walk has it, and `halted` says they have got as far as they can.
 */
export function guestApproach(share: number, terrace: boolean, ahead = 0) {
  const path = guestRoute(terrace);
  const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i]!.x, p.y - path[i]!.y));
  const whole = lengths.reduce((a, b) => a + b, 0), end = Math.max(0, whole - ahead * QUEUE_GAP);
  const walked = Math.max(0, Math.min(end, share * whole));
  let distance = walked, i = 0;
  while (i < lengths.length - 1 && distance > lengths[i]!) distance -= lengths[i++]!;
  const from = path[i]!, to = path[i + 1]!, part = distance / lengths[i]!;
  const dx = to.x - from.x, dy = to.y - from.y;
  return { foot: { x: from.x + dx * part, y: from.y + dy * part }, step: { dx, dy, distance: walked % 1 }, halted: walked >= end };
}
const wave = (turns: number) => Math.sin(turns * 2 * Math.PI);
const middle = ({ left, right, top, bottom }: Box) => ({ x: (left + right) / 2, y: (top + bottom) / 2 });
const grown = ({ left, right, top, bottom }: Box, by: number): Box => ({ left: left - by, right: right + by, top: top - by, bottom: bottom + by });
/** In at the start of a way and out at its end, each over this share of it. */
const fade = (share: number, over: number) => Math.min(1, share / over, (1 - share) / over);

/** How far a tree top moves to either side, in units: about one CSS px. */
export const SWAY = 0.9;
/** A crown is drawn this much larger than the still one under it, whose edge would else show beside it. */
const CROWN_SIZE = 1.03;
const CROWNS = 7;

function crown(index: number, box: Box): Part {
  const { x, y } = middle(box), period = 54 + 5 * (index % 4), bend = box.bottom - y + 12;
  return {
    id: `crown-${index + 1}`, area: grown(box, 4),
    poses: age => {
      // The wind comes in long gusts, and no two trees keep time.
      const dx = SWAY * wave(age / period + index * 0.37) * (0.7 + 0.3 * wave(age / 310 + index * 0.21));
      return [{ frame: `crown-${index + 1}`, x: x + dx, y, angle: dx / bend, scale: CROWN_SIZE, alpha: 1 }];
    },
  };
}

const WAVES = 8, WAVE_TICKS = 6;
function laundry(boxOf: FrameBox): Part {
  const frames = Array.from({ length: WAVES }, (_, i) => `laundry-${i + 1}`), boxes = frames.map(boxOf);
  return {
    id: 'laundry',
    area: { left: Math.min(...boxes.map(b => b.left)), right: Math.max(...boxes.map(b => b.right)), top: Math.min(...boxes.map(b => b.top)), bottom: Math.max(...boxes.map(b => b.bottom)) },
    poses: age => {
      const i = Math.floor(age / WAVE_TICKS) % WAVES;
      return [{ frame: frames[i]!, ...middle(boxes[i]!), angle: 0, scale: 1, alpha: 1 }];
    },
  };
}

/** The mouths of the bakery's two pots (art/lane.py `roof`), and the way of a puff from there: along the ridge, clear of the buttons in the corner. */
const POTS = [spot(9.11, -3.9, 4.6), spot(9.47, -3.9, 4.6)] as const;
const PUFFS = 6, PUFF_TICKS = 110, RISE = 40, DRIFT = 96;
const smoke: Part = {
  id: 'smoke',
  area: { left: POTS[0].x - DRIFT - 28, right: POTS[1].x + 14, top: POTS[0].y - RISE - 26, bottom: POTS[1].y + 12 },
  poses: age => Array.from({ length: PUFFS }, (_, i) => {
    const share = (age / PUFF_TICKS + i / PUFFS) % 1, pot = POTS[i % 2]!;
    return {
      frame: `smoke-${i % 3 + 1}`, x: pot.x - DRIFT * share ** 1.2 + 1.5 * wave(share + i / 3), y: pot.y - RISE * share,
      angle: 0.5 * share, scale: 0.32 + 0.7 * share, alpha: Math.min(1, share * 9) * (1 - share),
    };
  }),
};

/** Open water, clear of the bridge, the trees and the roof, in cells: the stream runs along y, 0.4 below the lawn. */
const WATER = [[15.31, 1.25], [15.97, 1.28], [15.05, -2.35], [15.08, -2.9], [15.25, -3.87], [15.55, -4.92], [15.25, -5.4]] as const;
const GLINT_TICKS = 70;
const glints = WATER.map(([x, y], i): Part => {
  const from = spot(x, y, -0.38);
  return {
    id: `glint-${i + 1}`, area: { left: from.x - 16, right: from.x + 12, top: from.y - 7, bottom: from.y + 9 },
    poses: age => {
      // Lit for the first half of its time, and carried a little down the stream.
      const share = (age / (GLINT_TICKS + 9 * (i % 3)) + i * 0.29) % 1, lit = Math.min(1, share * 2);
      return [{ frame: 'glint', x: from.x - 5 * lit, y: from.y + 2.5 * lit, angle: 0, scale: 1, alpha: 0.85 * Math.sin(lit * Math.PI) }];
    },
  };
});

/**
 * The shadow of a cloud goes over the roofs behind the room and the far end of the lane, from left to right. Its way
 * stays above the walls, the marks that hang there and the menu board.
 */
const CLOUD = { from: { x: 330, y: -100 }, to: { x: 960, y: 60 }, scale: 1.1 };
const CLOUD_TICKS = 480, CLOUD_GAP = 420;
function cloud(boxOf: FrameBox): Part {
  const box = boxOf('cloud'), wide = (box.right - box.left) / 2 * CLOUD.scale, high = (box.bottom - box.top) / 2 * CLOUD.scale;
  const { from, to } = CLOUD;
  return {
    id: 'cloud', area: { left: from.x - wide, right: to.x + wide, top: from.y - high, bottom: to.y + high },
    poses: age => {
      const share = Math.min(1, age % (CLOUD_TICKS + CLOUD_GAP) / CLOUD_TICKS);
      return [{ frame: 'cloud', x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, angle: 0, scale: CLOUD.scale, alpha: Math.max(0, fade(share, 0.18)) }];
    },
  };
}

/** All that moves, far things first. `boxOf` tells where a frame lies in the world. */
export const streetParts = (boxOf: FrameBox): Part[] => [
  ...glints, ...Array.from({ length: CROWNS }, (_, i) => crown(i, boxOf(`crown-${i + 1}`))), laundry(boxOf), smoke, cloud(boxOf),
];

/** One visitor at a time, with 20–60 seconds between visits on the street clock. */
function visitors(boxOf: FrameBox, random: () => number): Part {
  const from = spot(14.6, -1.5, 0.05), to = spot(14.6, 2.5, 0.05);
  const origin = middle(boxOf('cat-walk'));
  const dx = origin.x - spot(14.6, 2, 0.05).x, dy = origin.y - spot(14.6, 2, 0.05).y;
  const birds = middle(boxOf('sparrows'));
  const laneFrom = spot(13.2, -5, -0.18), laneTo = spot(13.2, 1, -0.18);
  const laneOrigin = spot(13.2, 0, -0.18);
  const passers = Object.fromEntries(['cyclist', 'neighbour'].map(frame => {
    const centre = middle(boxOf(frame));
    return [frame, { x: centre.x - laneOrigin.x, y: centre.y - laneOrigin.y }];
  }));
  const radius = Math.max(...['cat-walk', 'cat-sit', 'sparrows', 'cyclist', 'neighbour', 'shutter-closed', 'shutter-half'].map(frame => {
    const box = boxOf(frame); return Math.max(box.right - box.left, box.bottom - box.top);
  }));
  const shutter = middle(boxOf('shutter-closed'));
  const visits: { start: number; kind: 'cat' | 'sparrows' | 'cyclist' | 'neighbour' | 'shutter' }[] = [];
  const duration = 160;
  const extend = (age: number) => {
    while (!visits.length || visits[visits.length - 1]!.start + duration < age) {
      const start = (visits.length ? visits[visits.length - 1]!.start + duration : 0) + 200 + 400 * random();
      visits.push({ start, kind: (['cat', 'sparrows', 'cyclist', 'neighbour', 'shutter'] as const)[Math.min(4, Math.floor(random() * 5))]! });
    }
  };
  return {
    id: 'visitors',
    area: { left: Math.min(from.x + dx, to.x + dx, birds.x - 40, laneFrom.x, laneTo.x, shutter.x) - radius, right: Math.max(from.x + dx, to.x + dx, birds.x + 40, laneFrom.x, laneTo.x, shutter.x) + radius,
      top: Math.min(from.y + dy, to.y + dy, birds.y - 35, laneFrom.y, laneTo.y, shutter.y) - radius, bottom: Math.max(from.y + dy, to.y + dy, birds.y, laneFrom.y, laneTo.y, shutter.y) + radius },
    poses: age => {
      extend(age);
      const visit = visits.find(v => age >= v.start && age < v.start + duration);
      const elapsed = visit ? age - visit.start : 0;
      const share = elapsed < 50 ? elapsed / 50 : elapsed < 110 ? 1 : (160 - elapsed) / 50;
      const alpha = visit ? Math.max(0, fade(elapsed / duration, 0.05)) : 0;
      if (visit?.kind === 'cyclist' || visit?.kind === 'neighbour') {
        const offset = passers[visit.kind]!;
        const progress = elapsed / duration;
        return [{ frame: visit.kind, x: laneFrom.x + (laneTo.x - laneFrom.x) * progress + offset.x,
          y: laneFrom.y + (laneTo.y - laneFrom.y) * progress + offset.y, angle: 0, scale: 1, alpha }];
      }
      if (visit?.kind === 'shutter') {
        const frame = elapsed < 45 || elapsed >= 115 ? 'shutter-closed' : 'shutter-half';
        return [{ frame, ...middle(boxOf(frame)), angle: 0, scale: 1, alpha }];
      }
      if (visit?.kind === 'sparrows') return [{ frame: 'sparrows', x: birds.x - 30 * (1 - share), y: birds.y - 25 * (1 - share), angle: 0, scale: 1, alpha }];
      return [{ frame: elapsed >= 50 && elapsed < 110 ? 'cat-sit' : 'cat-walk',
        x: from.x + dx + (to.x - from.x) * share, y: from.y + dy + (to.y - from.y) * share,
        angle: 0, scale: 1, alpha }];
    },
  };
}

/** Something nothing may move under: a convex shape, and how near it still counts, in units of the world. */
export type Cover = { points: Point[]; near: number };
/** An oval round all that is drawn of a frame, beside half its sides, as measured on the sheet. The laundry has corners. */
const OVAL = 1.13, WASHING_OVAL = 1.31;

/** What a pose covers now; nothing while it cannot be seen. */
export function poseOval({ frame, x, y, scale, alpha }: Pose, boxOf: FrameBox) {
  if (!alpha) return null;
  const { left, right, top, bottom } = boxOf(frame), size = scale / 2 * (frame.startsWith('laundry') ? WASHING_OVAL : OVAL);
  return { x, y, rx: (right - left) * size, ry: (bottom - top) * size };
}
export type Oval = NonNullable<ReturnType<typeof poseOval>>;

/** Measured where the oval is a circle of one unit. */
export const touches = ({ x, y, rx, ry }: Oval, { points, near }: Cover) =>
  distanceSquared(points.map(p => ({ x: (p.x - x) / (rx + near), y: (p.y - y) / (ry + near) })), 0, 0) < 1;

/** The most a part advances in one draw, in ticks: a jump of the clock is not played back. */
export const MAX_STEP = 5;
/** Every part starts somewhere in the middle of its movement, but the first cloud is still to come. */
const START = 40;

/** What shines after 17:00: its frame of the `street` sheet, where, how wide its glow is, and how far below the ground is lit. */
export type Lit = { frame: string; x: number; y: number; glow: number; pool: number | null };
const LIT_WINDOWS = 6, LAMPS = 3;
/** From the middle of a lantern's glass down to its foot (art/lane.py `lamps`). */
const LANTERN_UP = 1.475 * UP;
export const lights = (boxOf: FrameBox): Lit[] => [
  ...Array.from({ length: LIT_WINDOWS }, (_, i) => ({ frame: `lit-${i + 1}`, ...middle(boxOf(`lit-${i + 1}`)), glow: 0.75, pool: null })),
  ...Array.from({ length: LAMPS }, (_, i) => ({ frame: `lamp-lit-${i + 1}`, ...middle(boxOf(`lamp-lit-${i + 1}`)), glow: 0.8, pool: LANTERN_UP })),
];

/** Where it rains, in units of the world: all that a screen can show round the room, which hides what falls behind it. */
const SKY = { left: -190, top: -90, width: 1330, height: 700 };
const DROPS = 110, FALL_TICKS = 8;
/** A drop falls this far and drifts this far to the left, leaning with its way. */
const FALL = 80, DRIFT_LEFT = 16;
/** Spreads any number of points evenly, without chance: every picture of the rain is the same. */
const spread = (i: number, step: number) => (i * step) % 1;
const drops = Array.from({ length: DROPS }, (_, i): Part => {
  const x = SKY.left + SKY.width * spread(i + 1, 0.7548776662), y = SKY.top + SKY.height * spread(i + 1, 0.5698402909);
  const late = spread(i + 1, 0.6180339887);
  return {
    id: `drop-${i + 1}`, area: { left: x - DRIFT_LEFT - 6, right: x + 6, top: y - 14, bottom: y + FALL + 14 },
    poses: age => {
      const share = (age / FALL_TICKS + late) % 1;
      return [{ frame: 'raindrop', x: x - DRIFT_LEFT * share, y: y + FALL * share, angle: Math.atan2(DRIFT_LEFT, FALL), scale: 1, alpha: 0.9 * fade(share, 0.2) }];
    },
  };
});

/** Where rings open in the rain, in cells with the height of the ground there: on the stream, the lane and the path. */
const PUDDLES = [
  [15.4, 1.2, -0.38], [16.1, 1.25, -0.38], [15.4, -2.05, -0.38], [15.15, -3.4, -0.38], [15.15, -4.4, -0.38], [15.8, -5.2, -0.38], [15.8, -5.7, -0.38],
  [13.4, -2.6, -0.05], [13.8, -1.6, -0.05], [12.7, 0.3, -0.05], [13.7, 1.6, -0.05], [15.1, 3.4, -0.05], [14.7, 5.2, -0.05], [15.25, 6.6, -0.05],
  [13.4, 7.9, -0.05], [14.8, 8.6, -0.05], [12.8, 9.4, -0.05], [14.1, 10.8, -0.05], [12.6, 11.9, -0.05], [13.9, 13.2, -0.05],
  [12.5, 8.2, -0.05], [12.4, 10.4, -0.05],
] as const;
const RIPPLE_TICKS = 16;
const ripples = PUDDLES.map(([cx, cy, cz], i): Part => {
  const { x, y } = spot(cx, cy, cz);
  return {
    id: `ripple-${i + 1}`, area: { left: x - 18, right: x + 18, top: y - 10, bottom: y + 10 },
    poses: age => {
      const share = (age / (RIPPLE_TICKS + i % 5) + spread(i + 1, 0.6180339887)) % 1;
      return [{ frame: 'ripple', x, y, angle: 0, scale: 0.25 + 0.95 * share, alpha: Math.min(1, share * 6) * (1 - share) }];
    },
  };
});

/** What falls on a rainy day, the rings under the drops. */
export const rainParts = (): Part[] => [...ripples, ...drops];

/**
 * How a part takes what lies over it, a place or a mark. What `stays` where it is stops before it gets under one and
 * goes on when the way is free. So does a `glint`, which is not drawn while one lies over it. What walks or falls
 * goes on unseen, or it would hang there and the next visitor would never come.
 */
type Manner = 'stays' | 'glint' | 'walker' | 'ring' | 'drop';
const mannerOf = (id: string): Manner => id === 'visitors' ? 'walker' : id.startsWith('glint') ? 'glint'
  : id.startsWith('ripple') ? 'ring' : id.startsWith('drop') ? 'drop' : 'stays';
/** A walker thins out over so many ticks before something over it, and comes back over as many. */
export const FADE = 8;
/** The longest a visit that the camera has left waits to be looked at again, or no other could come. */
export const WAIT = 200;

export type Clocked = Part & {
  age: number;
  /** How much of it is drawn: 0 unseen, 1 all. */
  dim: number;
  /** For how long it has waited off the screen for the camera to come back, null if it does not. */
  waited: number | null;
};
/** The poses of a part as they are to be drawn now. */
export const drawn = ({ poses, age, dim }: Clocked): Pose[] => poses(age).map(pose => dim === 1 ? pose : { ...pose, alpha: pose.alpha * dim });

/**
 * Each part has a clock of its own, in ticks of the game. It stands while the camera has taken what it shows off the
 * screen, and while something lies over what stays in place, and goes on from there, so nothing ever jumps. What
 * leaves the screen or comes onto it by itself goes on. A caller who does not `step` holds the whole street still.
 */
export const createStreet = (boxOf: FrameBox, random: () => number = Math.random) =>
  clocks([...streetParts(boxOf), visitors(boxOf, random)], boxOf);

/** The rain, which only a rainy day moves. */
export const createRain = (boxOf: FrameBox) => clocks(rainParts(), boxOf);

function clocks(all: Part[], boxOf: FrameBox) {
  const parts: Clocked[] = all.map(part => ({ ...part, age: part.id === 'cloud' || part.id === 'visitors' ? 0 : START, dim: 1, waited: null }));
  let last: number | undefined, looked: Box | undefined;
  const ovals = ({ poses }: Part, age: number) => poses(age).flatMap(pose => poseOval(pose, boxOf) ?? []);
  const inBox = (shown: Oval[], box: Box) => shown.some(({ x, y, rx, ry }) => overlap({ left: x - rx, right: x + rx, top: y - ry, bottom: y + ry }, box) > 0);
  type Reach = Cover & { box: Box };
  const boxed = (covered: readonly Cover[]) => covered.map((cover): Reach => ({ ...cover, box: bounds(cover.points) }));
  // Nearly every cover is far from nearly every drop, and only an oval whose box meets a cover's can touch it.
  const under = (shown: Oval[], covered: readonly Reach[]) => shown.some(oval => covered.some(cover => {
    const { box, near } = cover, rx = oval.rx + near, ry = oval.ry + near;
    return oval.x + rx >= box.left && oval.x - rx <= box.right && oval.y + ry >= box.top && oval.y - ry <= box.bottom && touches(oval, cover);
  }));
  return {
    parts,
    /** `now` is the game's time in ticks, `seen` the part of the world on the screen and `covered` what nothing may move under. */
    step(now: number, seen: Box, covers: readonly Cover[]) {
      const passed = Math.min(MAX_STEP, Math.max(0, now - (last ?? now)));
      last = now;
      if (!passed) return;
      const before = looked;
      looked = { ...seen };
      const covered = boxed(covers);
      for (const part of parts) {
        if (!overlap(part.area, seen)) continue;
        const manner = mannerOf(part.id);
        // Rain falls in from above the screen, so it goes by all it covers and not by where it is.
        if (manner !== 'drop') {
          const shown = ovals(part, part.age);
          if (!shown.length || inBox(shown, seen)) part.waited = null;
          // It was in sight where the camera looked before: the camera has gone, not the part.
          else if (part.waited === null && before && inBox(shown, before)) part.waited = 0;
          if (part.waited !== null) {
            part.waited += passed;
            if (manner !== 'walker' || part.waited <= WAIT) continue;
          }
        }
        const next = ovals(part, part.age + passed), hidden = under(next, covered);
        if (manner === 'stays') {
          if (!hidden) part.age += passed;
          continue;
        }
        if (manner === 'glint') {
          if (!hidden) part.age += passed;
          part.dim = under(ovals(part, part.age), covered) ? 0 : 1;
          continue;
        }
        part.age += passed;
        if (hidden) part.dim = 0;
        else if (manner !== 'walker') part.dim = 1;
        else part.dim = Math.max(0, Math.min(1, part.dim + (under(ovals(part, part.age + FADE), covered) ? -passed : passed) / FADE));
      }
    },
    /**
     * The still picture of a pause or of reduced motion: no clock moves, and what lies under something is not drawn.
     * With reduced motion no drop hangs in the air either.
     */
    still(covers: readonly Cover[], calm: boolean) {
      const covered = boxed(covers);
      for (const part of parts) {
        const manner = mannerOf(part.id);
        if (manner !== 'stays') part.dim = manner === 'drop' && calm || under(ovals(part, part.age), covered) ? 0 : 1;
      }
    },
  };
}
export type Street = ReturnType<typeof createStreet>;
