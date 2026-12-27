// The rendered art of docs/art/Style_Guide.md: 3× sheets from `art/game.py` and `art/pack.py`.
import type Phaser from 'phaser';
import type { Layout } from '../content/layout';
import { startLayout } from '../content/layout';
import { wholeRoom } from '../core/room';
import { project, view, type Point } from './iso';

/** Pixels of a sheet for one unit of the world. */
const SCALE = 3;

type Rect = { x: number; y: number; w: number; h: number };
/** Points and `sourceSize` are in the pixels of the untrimmed picture. */
export type ArtFrame = { frame: Rect; spriteSourceSize: Rect; sourceSize: { w: number; h: number }; foot: [number, number]; chin?: [number, number]; crown?: [number, number] };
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
const paintedKey = (room: RoomId) => `${room}-painted`;
const places = new Map([...sheets].flatMap(([sheet, { frames }]) => Object.keys(frames).map(id => [id, { sheet, frame: frames[id]! }] as const)));

/** Every table is the same piece of furniture. */
export const artFrame = (id: string) => id.startsWith('table-') ? 'table-1' : id;
export const artPlace = (id: string) => places.get(artFrame(id));

export const roomFor = (layout: Layout): RoomId => layout.size.h > startLayout.size.h ? 'room-large' : 'room';

/** Queues every sheet, but only one of the rooms: each takes over 12 MB, twice that with its painted copy. */
export function loadArt(scene: Phaser.Scene, room: RoomId) {
  for (const [sheet, url] of urls) {
    if (isRoom(sheet)) continue;
    scene.load.atlas(sheetKey(sheet), url, sheets.get(sheet)!);
  }
  loadRoom(scene, room);
}
export const loadRoom = (scene: Phaser.Scene, room: RoomId) => scene.load.image(sheetKey(room), urls.get(room)!);
export const roomLoaded = (scene: Phaser.Scene, room: RoomId) => scene.textures.exists(sheetKey(room));
/** The painted rooms in memory. */
export const roomsHeld = (scene: Phaser.Scene) => (['room', 'room-large'] as const).filter(room => scene.textures.exists(paintedKey(room)));
/** Whether every queued sheet arrived. */
export const artLoaded = (scene: Phaser.Scene, room: RoomId) =>
  [...urls.keys()].every(sheet => isRoom(sheet) && sheet !== room || scene.textures.exists(sheetKey(sheet)));

/** A picture whose foot stands at this point of the world. */
export function addArt(scene: Phaser.Scene, x: number, y: number, id: string) {
  const { sheet, frame: { foot, sourceSize } } = artPlace(id)!;
  return scene.add.image(x, y, sheetKey(sheet), artFrame(id)).setOrigin(foot[0] / sourceSize.w, foot[1] / sourceSize.h).setScale(1 / SCALE);
}

/**
 * Paints the room in the chosen colours on a canvas of its own. The render leaves the walls and the
 * hall's floor pale, and the colours are multiplied in. Paints over the earlier copy of the same room.
 */
function paintRoom(scene: Phaser.Scene, room: RoomId, floor: Shades, wall: Shades) {
  const art = scene.textures.get(sheetKey(room)).getSourceImage() as HTMLImageElement;
  const { x: left, y: top } = sheets.get(room)!.frames[room]!.spriteSourceSize;
  const key = paintedKey(room);
  const texture = scene.textures.exists(key) ? scene.textures.get(key) as Phaser.Textures.CanvasTexture : scene.textures.createCanvas(key, art.width, art.height)!;
  const ctx = texture.context;
  ctx.save();
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(art, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  const tint = (points: Point[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const { x, y } of points) ctx.lineTo(x * SCALE - left, y * SCALE - top);
    ctx.fill();
  };
  const point = (x: number, y: number) => project({ x, y }, view);
  const raised = ({ x, y }: Point) => ({ x, y: y - 61 });
  const w = startLayout.size.w, h = room === 'room-large' ? wholeRoom.zones.dining.h : startLayout.size.h;
  const a = point(0, 0), b = point(w, 0), c = point(0, startLayout.size.h);
  tint([raised(a), raised(b), b, a], wall[0]);
  tint([raised(a), raised(c), c, a], wall[1]);
  tint([point(6, 0), point(w, 0), point(w, h), point(6, h)], floor[1]);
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
  image.setTexture(paintedKey(room)).setOrigin(0).setPosition(x / SCALE, y / SCALE).setScale(1 / SCALE);
  const other = room === 'room' ? 'room-large' : 'room';
  for (const key of [paintedKey(other), sheetKey(other)]) if (scene.textures.exists(key)) scene.textures.remove(key);
}
