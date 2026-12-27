// The rendered art of docs/art/Style_Guide.md: 3× sheets from `art/game.py` and `art/pack.py`.
import type Phaser from 'phaser';
import { findDish, type WareKind } from '../content/dishes';
import type { Layout } from '../content/layout';
import { startLayout } from '../content/layout';
import { wholeRoom } from '../core/room';
import { project, view, type Point } from './iso';
import { worldSize } from './profile';

/** Pixels of a sheet for one unit of the world. */
const SCALE = 3;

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

const isRoom = (sheet: string): sheet is RoomId => sheet.startsWith('room');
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

/** Queues every sheet, but only one room and its painted copy. */
export function loadArt(scene: Phaser.Scene, room: RoomId) {
  for (const [sheet, url] of urls) {
    if (isRoom(sheet)) continue;
    scene.load.atlas(sheetKey(sheet), url, sheets.get(sheet)!);
  }
  loadRoom(scene, room);
}
export function loadRoom(scene: Phaser.Scene, room: RoomId) {
  for (const file of [room, maskOf(room)]) if (!scene.textures.exists(sheetKey(file))) scene.load.image(sheetKey(file), urls.get(file)!);
}
export const roomLoaded = (scene: Phaser.Scene, room: RoomId) => [room, maskOf(room)].every(file => scene.textures.exists(sheetKey(file)));
/** The painted rooms in memory. */
export const roomsHeld = (scene: Phaser.Scene) => (['room', 'room-large'] as const).filter(room => scene.textures.exists(paintedKey(room)));
/** Whether every queued sheet arrived. */
export const artLoaded = (scene: Phaser.Scene, room: RoomId) =>
  roomLoaded(scene, room) && [...urls.keys()].every(sheet => isRoom(sheet) || scene.textures.exists(sheetKey(sheet)));

/** The frame of a dish: served, or as it is after `stepsDone` steps of its recipe (art/food.py). */
export function foodFrame(dishId: string, stepsDone?: number) {
  const steps = findDish(dishId)!.steps.length;
  return stepsDone === undefined || stepsDone >= steps ? `food-${dishId}` : `food-${dishId}-${Math.max(1, stepsDone)}`;
}

/** A food picture, centred on this point of the world, this large beside its 36×27 frame. */
export function setFood(image: Phaser.GameObjects.Image, frame: string, size: number) {
  return image.setTexture(sheetKey('food'), frame).setOrigin(0.5).setScale(size / SCALE);
}

export type WareState = 'clean' | 'dirty';
/** The stack of this many plates or cups, or null when there are none (art/ware.py). */
export const stackFrame = (state: WareState, kind: WareKind, count: number) => count ? `${state}-${kind}s-${count}` : null;

/** A picture of ware, or of the work on it, standing on this point of the world. */
export function setWare(image: Phaser.GameObjects.Image, frame: string) {
  const { foot, sourceSize } = artPlace(frame)!.frame;
  return image.setTexture(sheetKey('ware'), frame).setOrigin(foot[0] / sourceSize.w, foot[1] / sourceSize.h).setScale(1 / SCALE);
}

/** A purchased object placed at the origin stored in its decor frame. */
export function setDecor(image: Phaser.GameObjects.Image, frame: string) {
  const { foot, sourceSize } = artPlace(frame)!.frame;
  return image.setTexture(sheetKey('decor'), frame).setOrigin(foot[0] / sourceSize.w, foot[1] / sourceSize.h).setScale(1 / SCALE);
}

/** How wide a corner of the board and the name sign is, in units of the world (art/decor.py). */
export const SIGN_EDGE = 10;

/**
 * A rendered board of any size: its corners keep their size, its edges and middle stretch. Made of nine
 * pictures, as the canvas renderer has no nine-slice of its own. Call the result to place it.
 */
export function addPanel(scene: Phaser.Scene, id: 'chalkboard' | 'name-sign', depth: number) {
  const texture = scene.textures.get(sheetKey('decor'));
  const { x, y, w, h } = artPlace(id)!.frame.frame;
  const edge = SIGN_EDGE * SCALE;
  const cuts = (from: number, length: number) => [[from, edge], [from + edge, length - 2 * edge], [from + length - edge, edge]] as const;
  const parts = cuts(y, h).flatMap(([top, high], row) => cuts(x, w).map(([left, wide], column) => {
    const name = `${id}-${row}${column}`;
    if (!texture.has(name)) texture.add(name, 0, left, top, wide, high);
    return { row, column, image: scene.add.image(0, 0, sheetKey('decor'), name).setOrigin(0).setDepth(depth).setVisible(false) };
  }));
  return (box: { left: number; top: number; width: number; height: number } | null) => {
    for (const { image, row, column } of parts) {
      image.setVisible(!!box);
      if (!box) continue;
      const spans = (from: number, length: number) => [[from, SIGN_EDGE], [from + SIGN_EDGE, length - 2 * SIGN_EDGE], [from + length - SIGN_EDGE, SIGN_EDGE]] as const;
      const [px, width] = spans(box.left, box.width)[column]!, [py, height] = spans(box.top, box.height)[row]!;
      image.setPosition(px, py).setDisplaySize(width, height);
    }
  };
}

/** A picture whose foot stands at this point of the world. */
export function addArt(scene: Phaser.Scene, x: number, y: number, id: string) {
  const { sheet, frame: { foot, sourceSize } } = artPlace(id)!;
  return scene.add.image(x, y, sheetKey(sheet), artFrame(id)).setOrigin(foot[0] / sourceSize.w, foot[1] / sourceSize.h).setScale(1 / SCALE);
}

/** Where `art/rooms.py` puts the rail between the two shades of the hall's wall, in units above the floor. */
const DADO = 20;

/**
 * Paints the room in the chosen colours on a canvas of its own. The render leaves the hall's floor and
 * wall pale, and the colours are multiplied in where the mask is opaque, so that windows, lamps, timber
 * and the whole kitchen keep their own. Paints over the earlier copy of the same room.
 */
function paintRoom(scene: Phaser.Scene, room: RoomId, floor: Shades, wall: Shades) {
  const picture = (file: string) => scene.textures.get(sheetKey(file)).getSourceImage() as HTMLImageElement;
  const art = picture(room);
  const { x: left, y: top } = sheets.get(room)!.frames[room]!.spriteSourceSize;
  const scale = roomScale(room);
  const key = paintedKey(room);
  const texture = scene.textures.exists(key) ? scene.textures.get(key) as Phaser.Textures.CanvasTexture : scene.textures.createCanvas(key, art.width, art.height)!;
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
  // No colour past the edges of the picture.
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(art, 0, 0);
  ctx.restore();
  texture.refresh();
}

/** Shows this room in these colours and frees the other one. Its sheet has to be loaded. */
export function showRoom(scene: Phaser.Scene, image: Phaser.GameObjects.Image, room: RoomId, floor: Shades, wall: Shades) {
  paintRoom(scene, room, floor, wall);
  const { x, y } = sheets.get(room)!.frames[room]!.spriteSourceSize;
  const scale = roomScale(room);
  image.setTexture(paintedKey(room)).setOrigin(0).setPosition(x / scale, y / scale).setScale(1 / scale);
  const other = room === 'room' ? 'room-large' : 'room';
  for (const key of [paintedKey(other), sheetKey(other), sheetKey(maskOf(other))]) if (scene.textures.exists(key)) scene.textures.remove(key);
}
