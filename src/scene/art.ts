// The rendered art of docs/art/Style_Guide.md: 3× sheets from `art/game.py` and `art/pack.py`.
import type Phaser from 'phaser';
import { findDish, type WareKind } from '../content/dishes';
import type { Layout } from '../content/layout';
import { startLayout } from '../content/layout';
import { LOOK_LIMIT } from '../content/looks';
import { staff } from '../content/staff';
import type { StoveSign } from '../core/heat';
import { wholeRoom } from '../core/room';
import { overlap, type Box } from './camera';
import { project, unproject, view, type Point } from './iso';
import { FROST_EDGES, laneWash, type Light } from './sky';
import { createRain, createStreet, lights, type Cover, type Pose, drawn } from './street';
import { worldSize } from './profile';

/** Pixels of a sheet for one unit of the world. */
export const SCALE = 3;

type Rect = { x: number; y: number; w: number; h: number };
/** Points and `sourceSize` are in the pixels of the untrimmed picture. */
export type ArtFrame = { frame: Rect; spriteSourceSize: Rect; sourceSize: { w: number; h: number }; foot: [number, number]; chin?: [number, number]; crown?: [number, number]; hand?: [number, number] };
type Sheet = { frames: Record<string, ArtFrame> };
export type RoomId = 'room' | 'room-large';
/** Walls and floor each have two shades. */
export type Shades = readonly [string, string];

const nameOf = (path: string) => /([^/]+)\.\w+$/.exec(path)![1]!;
const byName = <T>(files: Record<string, T>) => new Map(Object.entries(files).map(([path, file]) => [nameOf(path), file]));

export const sheets = byName(import.meta.glob<Sheet>('./art/*.json', { eager: true, import: 'default' }));
// Files of their own whatever their size: Vite would put the small ones into the script.
const urls = byName(import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url&no-inline', import: 'default' }));

const essentials = ['lev', 'mira', 'stations', 'food', 'ware', 'decor', 'signals', 'standing'];
const sheetKey = (sheet: string) => `art-${sheet}`;
/** Opaque where the player's colours go, at half the size of the room. */
const maskOf = (room: RoomId) => `${room}-mask`;
const paintedKey = (room: RoomId) => `${room}-painted`;
const roomScale = (room: RoomId) => sheets.get(room)!.frames[room]!.sourceSize.w / worldSize.width;
const places = new Map([...sheets].flatMap(([sheet, { frames }]) => Object.keys(frames).map(id => [id, { sheet, frame: frames[id]! }] as const)));

/** Every table is the same piece of furniture. */
export const artFrame = (id: string) => id.startsWith('table-') ? 'table-1' : id;
export const artPlace = (id: string) => places.get(artFrame(id));

export const roomFor = (layout: Layout): RoomId => layout.size.h > startLayout.size.h ? 'room-large' : 'room';

function loadSheet(scene: Phaser.Scene, sheet: string) {
  if (!scene.textures.exists(sheetKey(sheet))) scene.load.atlas(sheetKey(sheet), urls.get(sheet)!, sheets.get(sheet)!);
}

/** Only what must be ready before the first draw, including the standing figures. */
export function loadArt(scene: Phaser.Scene, layout: Layout) {
  scene.load.maxParallelDownloads = 2;
  for (const sheet of essentials) loadSheet(scene, sheet);
  // A scene restart can inherit the previous scene's textures.
  dropPainting(scene);
  loadRoom(scene, roomFor(layout));
  if (layout.terrace) loadTerrace(scene);
}
export function loadRoom(scene: Phaser.Scene, room: RoomId) {
  for (const file of [room, maskOf(room)]) if (!scene.textures.exists(sheetKey(file))) scene.load.image(sheetKey(file), urls.get(file)!);
}
export const loadTerrace = (scene: Phaser.Scene) => loadSheet(scene, 'terrace');
export const terraceLoaded = (scene: Phaser.Scene) => scene.textures.exists(sheetKey('terrace'));
export const roomLoaded = (scene: Phaser.Scene, room: RoomId) =>
  scene.textures.exists(sheetKey(room)) && scene.textures.exists(sheetKey(maskOf(room)));
/** How long after a failed download of the other room, or of the lane, it is tried again. */
export const ROOM_RETRY = 5000;
/** The plain ground behind the room, near the lawn of the lane (art/lane.py): alone until the lane arrives, and past its edge. */
export const GROUND = '#a0a488';
/** Under the room and the terrace. */
const LANE_DEPTH = -1;
/** What the hour and the weather lay over the lane, still under the room: nothing inside changes its colours. */
const FROST_DEPTH = -0.6, VEIL_DEPTH = -0.52, TINT_DEPTH = -0.5, GLOW_DEPTH = -0.4, LIT_DEPTH = -0.39, RAIN_DEPTH = -0.3;
/** The rime of a frosty day and the pale wash over all of it. */
const RIME = 0xf2f8ff, FROST_WASH = 0xd8e6f4;
/** Past every edge a camera can show. */
const EVERYWHERE = [-3000, -3000, 7000, 7000] as const;

/** Fetches a picture past Phaser's loader, again and again until it arrives. Returns how to give up. */
function fetchLate(name: string, arrived: (file: HTMLImageElement) => void) {
  let file: HTMLImageElement | undefined, retry: number | undefined;
  const load = () => {
    const image = file = new Image();
    image.onload = () => { file = undefined; arrived(image); };
    image.onerror = () => { file = undefined; retry = window.setTimeout(load, ROOM_RETRY); };
    image.src = urls.get(name)!;
  };
  load();
  return () => {
    window.clearTimeout(retry);
    if (file) { file.onload = file.onerror = null; file.removeAttribute('src'); }
  };
}

/** Where a frame of the lane lies in the world. All of them are rendered in the frame of the whole picture. */
export function laneBox(id: string): Box {
  const { foot, spriteSourceSize: { x, y, w, h } } = artPlace(id)!.frame;
  const left = view.offsetX - foot[0] + x, top = view.offsetY - foot[1] + y;
  return { left, top, right: left + w, bottom: top + h };
}

/**
 * Phaser's canvas renderer asks for multiply and screen with pictures that have not loaded when the question is
 * put, and then paints plainly. Every browser the game runs in has both.
 */
function allowBlends(scene: Phaser.Scene) {
  const { blendModes } = scene.sys.renderer as unknown as { blendModes: unknown[] };
  // WebGL keeps something else under this name.
  if (typeof blendModes[0] !== 'string') return;
  blendModes[2] = 'multiply';
  blendModes[3] = 'screen';
}

/**
 * Whether the pictures of the lane lie in the page under a transparent canvas: on WebKit, so on any iPhone. Its
 * canvas took 4 ms of each frame to draw them, and laying a scaled picture under it takes nearly nothing. All between
 * the lane and the room is drawn with plain alpha there, so the colours stay the same.
 */
export const laneUnder = (canvas: boolean) => canvas && /AppleWebKit\//.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent);

type Wash = { color: number; alpha: number };
const NO_WASH: Wash = { color: 0, alpha: 0 };

/** All that a pose of the lane may cover, turned as it is, with a margin for its soft edge. */
function poseBox({ frame, x, y, angle, scale }: Pose): Box {
  const { left, right, top, bottom } = laneBox(frame), cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
  const wide = right - left, high = bottom - top;
  const w = (wide * cos + high * sin) * scale / 2 + 2, h = (wide * sin + high * cos) * scale / 2 + 2;
  return { left: x - w, right: x + w, top: y - h, bottom: y + h };
}

/** A box of the page as large as the canvas and behind it, whose pictures follow the camera. */
function underlay(canvas: HTMLCanvasElement) {
  const box = document.createElement('div'), placed = new Map<HTMLImageElement, Box>();
  box.className = 'lane-under';
  box.style.backgroundColor = GROUND;
  const sheets = [0, 1].map(() => box.appendChild(document.createElement('div')));
  canvas.before(box);
  let view: Box | undefined, sized = '';
  const lay = () => {
    if (!view) return;
    const scale = parseFloat(canvas.style.width) / (view.right - view.left);
    for (const [image, { left, top }] of placed) image.style.transform = `translate(${(left - view.left) * scale}px, ${(top - view.top) * scale}px) scale(${scale})`;
  };
  return {
    /** Pictures lie over those that came before them in `order`. */
    add(image: HTMLImageElement, at: Box, order: number) {
      image.alt = '';
      image.style.zIndex = String(order);
      placed.set(image, at);
      lay();
      box.append(image);
    },
    /** Lays these colours over all the pictures, the first one lowest. */
    wash(colours: readonly Wash[]) {
      sheets.forEach((sheet, i) => {
        const { color, alpha } = colours[i]!;
        sheet.style.backgroundColor = `rgba(${color >> 16 & 255}, ${color >> 8 & 255}, ${color & 255}, ${alpha})`;
      });
    },
    remove(image: HTMLImageElement) {
      placed.delete(image);
      image.remove();
    },
    cover(next: Box) {
      // Phaser fits the canvas into its parent with these.
      const { width, height, marginLeft, marginTop } = canvas.style, size = [width, height, marginLeft, marginTop].join();
      const still = view && next.left === view.left && next.top === view.top && next.right === view.right && next.bottom === view.bottom;
      if (still && size === sized) return;
      if (size !== sized) Object.assign(box.style, { width, height, marginLeft, marginTop });
      sized = size;
      view = next;
      lay();
    },
    destroy: () => box.remove(),
  };
}

/** For so many draws the camera has to rest before the lane is laid out at the size of the screen. */
const REST = 6;

/**
 * The lane and its patches drawn once, as large as they are on the screen, for a camera that rests: a canvas
 * would otherwise scale the whole picture up anew for every frame, most of it behind the room, and a 120 Hz
 * screen lost frames to that. It waits for a painted room, so it is never held while another is being loaded.
 */
function restingLane(scene: Phaser.Scene, layers: () => Phaser.GameObjects.Image[]) {
  const key = 'lane-at-rest';
  let image: Phaser.GameObjects.Image | undefined, canvas: HTMLCanvasElement;
  let rested = 0;
  const wake = () => {
    rested = 0;
    if (!image?.visible) return;
    image.setVisible(false);
    for (const layer of layers()) layer.setVisible(true);
  };
  const drop = () => {
    wake();
    image?.destroy();
    image = undefined;
    if (scene.textures.exists(key)) scene.textures.remove(key);
  };
  /** A new unseen picture of this size. */
  const make = (width: number, height: number) => {
    drop();
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    scene.textures.addImage(key, canvas as unknown as HTMLImageElement);
    image = scene.add.image(0, 0, key).setOrigin(0).setDepth(LANE_DEPTH).setVisible(false);
  };
  return {
    wake, drop,
    /** Gives the memory back. A dot stays in its place, so that the game holds as many textures as before. */
    release: () => make(1, 1),
    there: () => !!image?.visible,
    /** One more draw of the same view. */
    rest(view: Box) {
      const { width, height } = scene.scale;
      // A sharpness change keeps the view and resizes the canvas.
      const fits = canvas?.width === width && canvas.height === height;
      if (image?.visible && fits || ++rested < REST) return;
      const parts = layers();
      if (!parts.length || !rooms.some(room => scene.textures.exists(paintedKey(room)))) return;
      if (!fits) make(width, height);
      const ctx = canvas.getContext('2d')!, zoom = width / (view.right - view.left);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.setTransform(zoom, 0, 0, zoom, -view.left * zoom, -view.top * zoom);
      for (const layer of parts) ctx.drawImage(layer.texture.getSourceImage() as HTMLImageElement, layer.x, layer.y);
      image!.setPosition(view.left, view.top).setScale(1 / zoom).setVisible(true);
      for (const layer of parts) layer.setVisible(false);
    },
  };
}

/**
 * The lane is only scenery. It comes by itself after the first drawn frame, past Phaser's loader, so
 * nothing waits for it: the game plays on over the plain ground until it arrives, or without it.
 * `shown` tracks whether the lane, the current room’s patches and all that moves out there are ready.
 * The light and weather of `light` lie over the lane once it is there.
 */
export function addLane(scene: Phaser.Scene, shown: (ready: boolean) => void) {
  const { textures } = scene, { events } = scene.game;
  const canvas = !('gl' in scene.sys.renderer);
  const under = laneUnder(canvas) ? underlay(scene.game.canvas) : undefined;
  /** A picture that lies still, there while it is wanted, over those of a lower `order`. */
  const layer = (name: string, order: number) => {
    const key = sheetKey(name);
    let image: Phaser.GameObjects.Image | undefined, laid: HTMLImageElement | undefined, stop: (() => void) | undefined;
    const add = () => {
      const box = laneBox(name);
      if (under) under.add(laid = textures.get(key).getSourceImage() as HTMLImageElement, box, order);
      else image = scene.add.image(box.left, box.top, key).setOrigin(0).setDepth(LANE_DEPTH + 0.01 * order);
      ready();
    };
    const clear = () => {
      stop?.();
      image?.destroy();
      if (laid) under!.remove(laid);
      stop = image = laid = undefined;
      if (textures.exists(key)) textures.remove(key);
    };
    return {
      sync(wanted: boolean) {
        if (!wanted) { if (stop || image || laid) clear(); }
        else if (textures.exists(key)) { if (!image && !laid) add(); }
        else stop ??= fetchLate(name, file => { stop = undefined; textures.addImage(key, file); add(); });
      },
      ready: () => !!(image ?? laid),
      image: () => image,
      clear,
    };
  };
  const base = layer('lane', 0);
  const patches = (['lane-hall', 'lane-terrace'] as const).map((name, i) => ({ wanted: false, layer: layer(name, i + 1) }));

  const resting = restingLane(scene, () => [base, ...patches.map(({ layer }) => layer)].flatMap(layer => layer.image() ?? []));
  // Only Chromium's canvas gains by a second picture.
  const keeps = canvas && /Chrome\//.test(navigator.userAgent);
  const street = createStreet(laneBox, __HARNESS__ ? window.streetRandom : undefined), rain = createRain(laneBox), streetKey = sheetKey('street');
  let moving: Phaser.GameObjects.Image[][] | undefined, stopStreet: (() => void) | undefined;
  let falling: Phaser.GameObjects.Image[] = [];
  const dropBoxes = new WeakMap<Phaser.GameObjects.Image, Box>();
  /** The lit glass of the windows and lamps, and after it the glows, each with its own share of the light. */
  let panes: Phaser.GameObjects.Image[] = [], glows: { image: Phaser.GameObjects.Image; share: number }[] = [];
  const set = (image: Phaser.GameObjects.Image, { frame, x, y, angle, scale, alpha }: Pose) => {
    if (image.frame.name !== frame) setLaneFrame(image, frame);
    image.setPosition(x, y).setRotation(angle).setScale(scale).setAlpha(alpha);
  };
  const placeStreet = () => {
    const boxes: Box[] = [];
    street.parts.forEach((part, i) => drawn(part).forEach((pose, j) => {
      set(moving![i]![j]!, pose);
      if (under && pose.alpha) boxes.push(poseBox(pose));
    }));
    if (under) washMoving(boxes);
  };
  /** Whether the floor of the painted room, which nothing shows through, lies over all of this. */
  const underFloor = ({ left, right, top, bottom }: Box) => {
    const { kitchen, dining } = startLayout.zones, hall = patches[0]!.wanted ? wholeRoom.zones.dining.h : dining.h;
    const cells = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }].map(corner => unproject(corner, view));
    return [kitchen, { ...dining, h: hall }].some(zone => cells.every(({ x, y }) => x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h));
  };
  /** A drop that nobody can see is not drawn: most of them are off the screen or under the room, and each costs as much as one in sight. */
  const placeRain = () => {
    const painted = rooms.some(room => textures.exists(paintedKey(room)));
    rain.parts.forEach((part, i) => {
      const pose = drawn(part)[0]!, box = poseBox(pose), image = falling[i]!;
      set(image, painted && underFloor(box) ? { ...pose, alpha: 0 } : pose);
      dropBoxes.set(image, box);
    });
  };

  let light: Light | undefined;
  /** What the camera showed on the last draw, in units of the world. */
  let seenLast: Box = { left: 0, top: 0, right: 0, bottom: 0 };
  allowBlends(scene);
  const veil = scene.add.graphics().setDepth(VEIL_DEPTH).setBlendMode(under ? 'SOURCE_ATOP' : 'NORMAL');
  const tint = scene.add.graphics().setDepth(TINT_DEPTH).setBlendMode(under ? 'SOURCE_ATOP' : 'MULTIPLY');
  const frost = scene.add.graphics().setDepth(FROST_DEPTH).setVisible(false);
  // A faint band and a softer edge keep rime behind the room's signals.
  for (const [width, alpha] of [[6, 0.15], [2, 0.3]] as const) {
    frost.lineStyle(width, RIME, alpha);
    for (const [x1, y1, x2, y2] of FROST_EDGES) frost.lineBetween(x1, y1, x2, y2);
  }
  /** The frost and the hour over the lane, as they are now. */
  let washes: readonly [Wash, Wash] = [NO_WASH, NO_WASH];
  /**
   * Over a lane in the page the canvas washes only what is drawn on it so far, which gives the same colours: the
   * moving parts in these boxes, or on a frosty day the rime, which is all over. A whole screen of it took 3 ms.
   */
  function washMoving(boxes: readonly Box[]) {
    [veil, tint].forEach((sheet, i) => {
      const { color, alpha } = washes[i]!;
      sheet.clear();
      if (!alpha) return;
      sheet.fillStyle(color, alpha);
      if (frost.visible) { sheet.fillRect(...EVERYWHERE); return; }
      // One path, or two boxes that overlap would be washed twice there.
      sheet.beginPath();
      for (const { left, top, right, bottom } of [laneBox('laundry-line'), ...boxes]) {
        sheet.moveTo(left, top).lineTo(right, top).lineTo(right, bottom).lineTo(left, bottom).closePath();
      }
      sheet.fillPath();
    });
  }
  const applyLight = () => {
    const there = base.ready() && light;
    frost.setVisible(!!there && there.frost);
    const colour = !there || there.tint === 0xffffff ? NO_WASH : under ? laneWash(there.tint) : { color: there.tint, alpha: 1 };
    washes = [there ? { color: FROST_WASH, alpha: there.veil } : NO_WASH, colour];
    if (under) {
      under.wash(washes);
      if (moving) placeStreet();
      else washMoving([]);
    } else [veil, tint].forEach((sheet, i) => {
      const { color, alpha } = washes[i]!;
      sheet.clear();
      if (alpha) sheet.fillStyle(color, alpha).fillRect(...EVERYWHERE);
    });
    const glow = there ? there.glow : 0;
    for (const image of panes) image.setVisible(glow > 0);
    for (const { image, share } of glows) image.setVisible(glow > 0).setAlpha(glow * share);
    for (const image of falling) image.setVisible(!!there && there.rain);
    if (there && there.rain && falling.length) placeRain();
  };
  /** Turned and scaled round the middle of what is drawn, not of the lane. */
  const setLaneFrame = (image: Phaser.GameObjects.Image, frame: string) => {
    const { spriteSourceSize: { x, y, w, h }, sourceSize } = artPlace(frame)!.frame;
    return image.setFrame(frame).setOrigin((x + w / 2) / sourceSize.w, (y + h / 2) / sourceSize.h);
  };
  const addStreet = () => {
    const place = (frame: string, depth: number) => setLaneFrame(scene.add.image(0, 0, streetKey, frame), frame).setDepth(depth);
    const add = (frame: string, depth: number) => place(frame, LANE_DEPTH + 0.1 + depth);
    for (const { frame, x, y, glow, pool } of lights(laneBox)) {
      panes.push(place(frame, LIT_DEPTH).setPosition(x, y));
      const halo = (at: number, wide: number, high: number, share: number) => glows.push({ share,
        image: place('halo', GLOW_DEPTH).setPosition(x, at).setScale(wide, high).setBlendMode(under ? 'NORMAL' : 'SCREEN') });
      halo(y, glow, glow, 0.8);
      // A lamp lights the ground round its foot too.
      if (pool !== null) halo(y + pool, 1.4, 0.7, 1);
    }
    falling = rain.parts.map(({ poses, age }) => {
      const image = place(poses(age)[0]!.frame, RAIN_DEPTH);
      // Asked for each draw, so that a camera that moves over a held picture still finds every drop in place.
      const shows = image.willRender.bind(image);
      image.willRender = camera => shows(camera) && (!dropBoxes.has(image) || overlap(dropBoxes.get(image)!, camera.worldView) > 0);
      return image;
    });
    const line = laneBox('laundry-line');
    const images = street.parts.map(({ id, poses, age }, i) => {
      if (id === 'laundry') add('laundry-line', 0.001 * i - 0.0001).setPosition((line.left + line.right) / 2, (line.top + line.bottom) / 2);
      return poses(age).map(({ frame }) => add(frame, 0.001 * i));
    });
    moving = images;
    placeStreet();
    ready();
  };
  const loadStreet = () => {
    if (moving || stopStreet || !base.ready()) return;
    stopStreet = fetchLate('street', file => { textures.addAtlas(streetKey, file, sheets.get('street')!); addStreet(); });
  };

  const ready = () => {
    // A picture has come or gone.
    if (keeps) resting.release();
    loadStreet();
    applyLight();
    shown(base.ready() && !!moving && patches.every(({ wanted, layer }) => !wanted || layer.ready()));
  };
  const load = () => base.sync(true);
  events.once('postrender', load);
  return {
    sync(wantHall: boolean, wantTerrace: boolean) {
      const wants = [wantHall, wantTerrace];
      // Asked on every step; only a change is work.
      if (wants.every((wanted, i) => patches[i]!.wanted === wanted)) return;
      wants.forEach((wanted, i) => {
        // Woken before a picture goes, or it would stay hidden under the resting one.
        resting.wake();
        patches[i]!.wanted = wanted;
        patches[i]!.layer.sync(wanted);
      });
      ready();
    },
    /** Moves the street on to this time of the game. Without a call it stands still. */
    move(now: number, seen: Box, covered: readonly Cover[]) {
      if (!moving) return;
      street.step(now, seen, covered);
      placeStreet();
      if (!light?.rain) return;
      rain.step(now, seen, covered);
      placeRain();
    },
    /** Lays the picture that does not move, for a pause or with reduced motion (`calm`). */
    still(covered: readonly Cover[], calm: boolean) {
      if (!moving) return;
      street.still(covered, calm);
      rain.still(covered, calm);
      placeStreet();
      if (light?.rain) placeRain();
    },
    /** Called on every draw with what the camera shows, to lay the lane under it or keep that of one that rests. */
    cover(next: Box) {
      if (under) { under.cover(next); return; }
      if (next.left === seenLast.left && next.top === seenLast.top && next.right === seenLast.right && next.bottom === seenLast.bottom) {
        if (keeps) resting.rest(next);
        return;
      }
      seenLast = next;
      resting.wake();
    },
    /** Gives the memory of the resting lane back, while another room is being loaded. */
    release: () => { if (keeps) resting.release(); },
    /** Whether the lane is shown as it was laid out for a resting camera. */
    rests: resting.there,
    /** The light and weather to show. Also called while the game is paused; it moves nothing. */
    light(next: Light) {
      if (light && light.tint === next.tint && light.veil === next.veil && light.glow === next.glow && light.rain === next.rain && light.frost === next.frost) return;
      light = next;
      applyLight();
    },
    /** What of the light and weather is drawn now. */
    sky: () => ({
      tint: base.ready() && light ? light.tint : null,
      frost: frost.visible,
      lit: panes.filter(image => image.visible).length,
      drops: falling.filter(image => image.visible).length,
    }),
    /** A hidden part of the rain shows nothing now. */
    street: () => !moving ? [] : light?.rain ? [...street.parts, ...rain.parts] : street.parts,
    destroy() {
      events.off('postrender', load);
      stopStreet?.();
      moving?.flat().forEach(image => image.destroy());
      moving = undefined;
      for (const object of [...falling, ...panes, ...glows.map(({ image }) => image), veil, tint, frost]) object.destroy();
      falling = [];
      panes = [];
      glows = [];
      resting.drop();
      if (textures.exists(streetKey)) textures.remove(streetKey);
      for (const { clear } of [base, ...patches.map(({ layer }) => layer)]) clear();
      under?.destroy();
    },
  };
}

const rooms = ['room', 'room-large'] as const;
/** The harness counts each painted room and any source files still held. */
export const roomsHeld = (scene: Phaser.Scene) => rooms.flatMap(room => [
  ...(scene.textures.exists(paintedKey(room)) ? [room] : []),
  ...[room, maskOf(room)].filter(file => scene.textures.exists(sheetKey(file))).map(file => sheetKey(file)),
]);
export function dropPainting(scene: Phaser.Scene) {
  for (const room of rooms) if (scene.textures.exists(paintedKey(room))) scene.textures.remove(paintedKey(room));
}
export const artLoaded = (scene: Phaser.Scene, layout: Layout) =>
  roomLoaded(scene, roomFor(layout)) && (!layout.terrace || terraceLoaded(scene))
  && essentials.every(sheet => scene.textures.exists(sheetKey(sheet)));

/** A standing figure faces the same way as the walk it replaces. */
export function standing(person: string, back = false) {
  return `standing-${person.replace(/-[1-4]$/, '')}-${back ? 'back' : 'front'}`;
}

const staffSheets = new Set(staff.map(({ frame }) => frame));
const isLook = (person: string) => !staffSheets.has(person);

/** Optional sheets start independently of Phaser's loop, which may sleep after the first draw. */
export class PeopleArt {
  private readonly held = new Set<string>();
  private readonly pending = new Map<string, HTMLImageElement>();
  private readonly failed = new Map<string, number>();
  private wanted = new Set<string>();
  private guests = new Set<string>();

  constructor(private readonly textures: Phaser.Textures.TextureManager) {}

  /** In room order, then arrival order. A shared look costs one place, even while loading. */
  sync(workers: string[], guests: string[], arrivals: string[]) {
    for (const [name, time] of this.failed) if (performance.now() >= time) this.failed.delete(name);
    this.guests = new Set(guests);
    const looks = [...new Set([...guests, ...arrivals])].filter(name => !this.failed.has(name));
    this.wanted = new Set([...workers, ...looks.slice(0, LOOK_LIMIT)]);
    this.fill();
  }

  picture(person: string) {
    return this.held.has(person) ? person : standing(person);
  }

  private fill() {
    for (const person of this.wanted) {
      if (this.pending.size === 2) break;
      if (this.held.has(person) || this.pending.has(person) || this.failed.has(person)) continue;
      if (isLook(person) && !this.makeRoom()) continue;
      const image = new Image();
      this.pending.set(person, image);
      image.onload = () => this.finish(person, image);
      image.onerror = () => this.finish(person);
      image.src = urls.get(person)!;
    }
  }

  /** Reserve a place before starting the request. Never drop a sheet under a sprite. */
  private makeRoom() {
    const looks = [...this.held, ...this.pending.keys()].filter(isLook);
    if (looks.length < LOOK_LIMIT) return true;
    const spare = [...this.held].find(name => isLook(name) && !this.guests.has(name) && !this.wanted.has(name));
    if (!spare) return false;
    this.held.delete(spare);
    this.textures.remove(sheetKey(spare));
    return true;
  }

  private finish(person: string, image?: HTMLImageElement) {
    this.pending.delete(person);
    if (!image) this.failed.set(person, performance.now() + 5000);
    else if (this.wanted.has(person)) {
      this.textures.addAtlas(sheetKey(person), image, sheets.get(person)!);
      this.held.add(person);
    }
    this.fill();
  }

  destroy() {
    for (const image of this.pending.values()) {
      image.onload = image.onerror = null;
      image.removeAttribute('src');
    }
    this.pending.clear();
    for (const person of this.held) this.textures.remove(sheetKey(person));
    this.held.clear();
  }
}

/**
 * The frame of a dish: served, or as it is after `stepsDone` steps of its recipe (art/food.py). Just
 * taken it is raw on its tray, or for tea in the still kettle.
 */
export function foodFrame(dishId: string, stepsDone?: number) {
  const steps = findDish(dishId)!.steps.length;
  return stepsDone === undefined || stepsDone >= steps ? `food-${dishId}` : `food-${dishId}-${Math.max(0, stepsDone - 1)}`;
}

/**
 * The food on a burner, by its stage: not ready yet, as it will be taken off, or black once it is lost.
 * A kettle goes on as it was carried.
 */
export function panFrame(dishId: string, stepsDone: number, stage: StoveSign) {
  if (stage === 'burnt') return `food-${dishId}-burnt`;
  if (stage === 'ready' || stage === 'overcooking') return foodFrame(dishId, stepsDone + 1);
  if (dishId === 'tea') return foodFrame(dishId, stepsDone);
  return `food-${dishId}-heating`;
}

/** Whether food after so many steps is in its pan, pot or kettle, which is as large in hands as on the burner. */
export const inIron = (dishId: string, stepsDone: number) =>
  dishId === 'tea' ? stepsDone < 3 : findDish(dishId)!.steps[stepsDone - 1] === 'heat';

/** What runs out of the kettle or pot at the counter while this food is poured; null for all that is laid out. */
export function pourFrame(dishId: string, stepsDone: number) {
  const { steps, words } = findDish(dishId)!;
  return steps[stepsDone] === 'plate' && words?.plate ? `pour-${dishId}` : null;
}

/** A food picture, centred on this point of the world, this large beside its 36×27 frame. */
export function setFood(image: Phaser.GameObjects.Image, frame: string, size: number) {
  return image.setTexture(sheetKey('food'), frame).setOrigin(0.5).setScale(size / SCALE);
}

export type WareState = 'clean' | 'dirty';
/** The stack of this many plates or cups, or null when there are none (art/ware.py). */
export const stackFrame = (state: WareState, kind: WareKind, count: number) => count ? `${state}-${kind}s-${count}` : null;
/** The tub with what a hero carries in their hands. */
export const tubFrame = (load: readonly WareKind[]) => {
  const cups = load.filter(kind => kind === 'cup').length;
  return `tub-${load.length - cups}-${cups}`;
};

/** Turns an image into this picture, standing on the foot stored in its frame. */
export function setArt(image: Phaser.GameObjects.Image, id: string) {
  const { sheet, frame: { foot, sourceSize } } = artPlace(id)!;
  return image.setTexture(sheetKey(sheet), artFrame(id)).setOrigin(foot[0] / sourceSize.w, foot[1] / sourceSize.h).setScale(1 / SCALE);
}

/** A picture whose foot stands at this point of the world. */
export const addArt = (scene: Phaser.Scene, x: number, y: number, id: string) =>
  setArt(scene.add.image(x, y, sheetKey(artPlace(id)!.sheet), artFrame(id)), id);

/** How high above its foot a picture of a person reaches, hat and hair included, in units of the world. */
export function headroom(id: string) {
  const { frame: { foot, spriteSourceSize } } = artPlace(id)!;
  return (foot[1] - spriteSourceSize.y) / SCALE;
}

/** Below this share of patience the bar turns into a red saw with a warning mark, and below half it is amber. */
const LOW_PATIENCE = 0.25, HALF_PATIENCE = 0.5;
/** A bar over somebody on their feet is smaller, so that it stays clear of the face behind. */
const QUEUE_BAR = 0.7;

/**
 * The patience bar of a guest with this share left: its pictures, how far its middle is above their head in
 * units, and its size beside its frame. Null over somebody on their feet (in the line, on the way or at
 * the till) while they are calm, where bars would only crowd each other.
 */
export function patienceMark(share: number, afoot: boolean) {
  if (afoot && share >= HALF_PATIENCE) return null;
  const low = share < LOW_PATIENCE, size = afoot ? QUEUE_BAR : 1;
  return {
    track: low ? 'patience-track-low' : 'patience-track', fill: low ? 'patience-low' : share >= HALF_PATIENCE ? 'patience-good' : 'patience-fair',
    // The bottom of the track stays a little over the head.
    above: (low ? 10 : 7) * size, size,
  };
}

/** How wide a corner of the board and the name sign is, in units of the world (art/decor.py). */
export const SIGN_EDGE = 10;

/**
 * How a rendered panel is cut: its corners this wide and high keep their size, its edges and middle
 * stretch. One of a fixed height has none across.
 */
const TAG_CUT = { x: 10, y: 0 };
const panelCuts = {
  chalkboard: { x: SIGN_EDGE, y: SIGN_EDGE }, 'name-sign': { x: SIGN_EDGE, y: SIGN_EDGE },
  'tag-plain': TAG_CUT, 'tag-paid': TAG_CUT, 'tag-lost': TAG_CUT,
} as const;
export type PanelId = keyof typeof panelCuts;
export type PanelBox = { left: number; top: number; width: number; height: number };

/** The two corners and the middle of a side, as start and length. */
const thirds = (from: number, length: number, edge: number) =>
  edge ? [[from, edge], [from + edge, length - 2 * edge], [from + length - edge, edge]] as const : [[from, length]] as const;

/**
 * A panel of any size, made of up to nine pictures, as the canvas renderer has no nine-slice of its own.
 * Call the result to place it, with another picture cut the same way if need be, or with null to hide it.
 */
export function addPanel(scene: Phaser.Scene, first: PanelId, depth: number) {
  const { x: edgeX, y: edgeY } = panelCuts[first];
  const { sheet } = artPlace(first)!, texture = scene.textures.get(sheetKey(sheet));
  /** Makes the frames of this picture's parts once. */
  const cut = (id: PanelId) => {
    if (texture.has(`${id}-00`)) return;
    const { x, y, w, h } = artPlace(id)!.frame.frame;
    thirds(y, h, edgeY * SCALE).forEach(([top, high], row) => thirds(x, w, edgeX * SCALE).forEach(([left, wide], column) => {
      texture.add(`${id}-${row}${column}`, 0, left, top, wide, high);
    }));
  };
  cut(first);
  const parts = thirds(0, 0, edgeY).flatMap((_, row) => [0, 1, 2].map(column => (
    { row, column, image: scene.add.image(0, 0, sheetKey(sheet), `${first}-${row}${column}`).setOrigin(0).setDepth(depth).setVisible(false) })));
  let shown = first;
  return (box: PanelBox | null, id = shown) => {
    if (id !== shown) cut(id);
    for (const { image, row, column } of parts) {
      image.setVisible(!!box);
      if (!box) continue;
      if (id !== shown) image.setFrame(`${id}-${row}${column}`);
      const [px, width] = thirds(box.left, box.width, edgeX)[column]!, [py, height] = thirds(box.top, box.height, edgeY)[row]!;
      image.setPosition(px, py).setDisplaySize(width, height);
    }
    // A hidden panel takes the new picture when it is shown.
    if (box) shown = id;
  };
}

/** Shows the left part of a bar's filling, `share` of it. Its picture has a margin of one unit. */
export function setFill(image: Phaser.GameObjects.Image, id: string, share: number) {
  const { w, h } = artPlace(id)!.frame.sourceSize;
  return setArt(image, id).setCrop(0, 0, SCALE + (w - 2 * SCALE) * Math.min(1, Math.max(0, share)), h);
}

/** Where `art/rooms.py` puts the rail between the two shades of the hall's wall, in units above the floor. */
const DADO = 20;
/** The hall's two wall lamps of `art/rooms.py`: how far along the back wall, and the glass above the floor in units. */
const HALL_LAMPS = [6.98, 9.4], LAMP_UP = 42;
const WARM = (share: number) => `rgba(255, 168, 72, ${share})`;

/**
 * The light of the lamps, laid over the finished hall so that no chosen colour can cancel it: a warm wash,
 * then a pool round each glass and on the floor before it. `scale` and `left`, `top` place a point of the world.
 */
function warmHall(ctx: CanvasRenderingContext2D, hall: Point[], scale: number, left: number, top: number) {
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = WARM(0.38);
  ctx.beginPath();
  for (const { x, y } of hall) ctx.lineTo(x * scale - left, y * scale - top);
  ctx.fill();
  ctx.globalCompositeOperation = 'screen';
  const pool = (x: number, y: number, wide: number, high: number, share: number) => {
    ctx.save();
    ctx.translate(x * scale - left, y * scale - top);
    ctx.scale(wide * scale, high * scale);
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, WARM(share));
    light.addColorStop(1, WARM(0));
    ctx.fillStyle = light;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  for (const along of HALL_LAMPS) {
    const glass = project({ x: along, y: 0.16 }, view), floor = project({ x: along, y: 0.9 }, view);
    pool(glass.x, glass.y - LAMP_UP, 46, 40, 0.5);
    pool(floor.x, floor.y, 72, 36, 0.3);
  }
}

/**
 * Paints the room in the chosen colours on a canvas of its own. The render leaves the hall's floor and
 * wall pale, and the colours are multiplied in where the mask is opaque, so that windows, lamps, timber
 * and the whole kitchen keep their own.
 */
function paintRoom(scene: Phaser.Scene, room: RoomId, floor: Shades, wall: Shades) {
  const picture = (file: string) => scene.textures.get(sheetKey(file)).getSourceImage() as HTMLImageElement;
  const art = picture(room);
  const { x: left, y: top } = sheets.get(room)!.frames[room]!.spriteSourceSize;
  const scale = roomScale(room);
  const key = paintedKey(room);
  const texture = scene.textures.createCanvas(key, art.width, art.height)!;
  const ctx = texture.context;
  ctx.save();
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(picture(maskOf(room)), 0, 0, art.width, art.height);
  ctx.globalCompositeOperation = 'source-atop';
  const { x, y, w } = startLayout.zones.dining, h = room === 'room-large' ? wholeRoom.zones.dining.h : startLayout.size.h;
  const point = (x: number, y: number, up = 0) => { const p = project({ x, y }, view); return { x: p.x, y: p.y - up }; };
  const tint = (points: Point[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const { x, y } of points) ctx.lineTo(x * scale - left, y * scale - top);
    ctx.fill();
  };
  tint([point(x, y), point(x + w, y), point(x + w, h), point(x, h)], floor[1]);
  tint([point(x, y), point(x + w, y), point(x + w, y, DADO), point(x, y, DADO)], wall[0]);
  tint([point(x, y, DADO), point(x + w, y, DADO), point(x + w, y, 66), point(x, y, 66)], wall[1]);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(art, 0, 0);
  warmHall(ctx, [point(x, y, 66), point(x + w, y, 66), point(x + w, y), point(x + w, h), point(x, h), point(x, y)], scale, left, top);
  // No colour past the edges of the picture.
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(art, 0, 0);
  ctx.restore();
  texture.refresh();
}

/** Harness estimate of live RGBA texture sources, including Phaser's text canvases. */
export function textureBytes(scene: Phaser.Scene) {
  return Object.fromEntries(Object.entries(scene.textures.list).map(([key, texture]) => [key,
    texture.source.reduce((sum: number, source: { width: number; height: number }) => sum + source.width * source.height * 4, 0)]));
}

/** Only the painted canvas stays resident. */
export function showRoom(scene: Phaser.Scene, image: Phaser.GameObjects.Image, room: RoomId, floor: Shades, wall: Shades) {
  paintRoom(scene, room, floor, wall);
  if (__HARNESS__ && window.__bistro) window.__bistro.paintTextures = textureBytes(scene);
  const { x, y } = sheets.get(room)!.frames[room]!.spriteSourceSize;
  const scale = roomScale(room);
  image.setTexture(paintedKey(room)).setOrigin(0).setPosition(x / scale, y / scale).setScale(1 / scale);
  for (const file of [room, maskOf(room)]) scene.textures.remove(sheetKey(file));
}

/** A still first picture is also used when motion is reduced or the sink is off screen. */
export function sinkWaterFrame(progress: number, moving: boolean) {
  return `sink-water-${moving ? Math.floor(progress / 6) % 2 : 0}`;
}

/**
 * The leaf of the door to the lane, with the nearest guest who comes or goes this far from the door's cell,
 * in cells: closed, then wider as they near. Under reduced motion it is only shut or open.
 */
export function doorFrame(distance: number, moving: boolean) {
  const open = Math.min(1, Math.max(0, (0.9 - distance) / 0.6));
  return `entrance-leaf-${moving ? 1 + Math.round(3 * open) : open ? 4 : 1}`;
}

/**
 * The fridge door at this share of a pickup: ajar, half open, wide open and on its way shut. Under reduced
 * motion it stands wide open, where the inside reads best. The closed door is the fridge's own picture.
 */
export function fridgeDoorFrame(share: number, moving: boolean) {
  const swing = [1, 2, 3, 3, 2];
  return `fridge-door-${moving ? swing[Math.min(swing.length - 1, Math.floor(share * swing.length))] : 3}`;
}
