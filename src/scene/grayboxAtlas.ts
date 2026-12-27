import type Phaser from 'phaser';
import { startLayout } from '../content/layout';
import { wholeRoom } from '../core/room';
import { project } from './iso';
import { drawCharacters } from './characterArt';
import { artIds, artImage, artKey, hasLargeArt } from './art';

export const view = { tileW: 64, tileH: 32, offsetX: 400, offsetY: 105, zoom: 1 };
export const atlasKey = 'graybox';
/** The widest line of a station sign; wider would hide under the neighbouring station. */
const SIGN_TEXT = 58;
const ENTRIES_ACROSS = 11;

type Shades = readonly [string, string];

/** The name stands on a plate of its own, over a 96x76 station frame; a long one takes a line for each word. */
function paintSign(ctx: CanvasRenderingContext2D, { id, name }: { id: string; name: string }, x: number, y: number) {
  // The pass stands behind the dish return: its sign ends higher, clear of the other one.
  const bottom = y + (id === 'pass' ? 18 : 29);
  ctx.font = 'bold 11px sans-serif';
  const lines = ctx.measureText(name).width > SIGN_TEXT ? name.split(' ') : [name];
  const width = Math.min(SIGN_TEXT, Math.max(...lines.map(line => ctx.measureText(line).width))) + 6;
  const height = lines.length * 12 + 3, top = bottom - height;
  ctx.fillStyle = '#29343a';
  ctx.fillRect(x + 48 - width / 2, top, width, height);
  ctx.fillStyle = '#fbf8ee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, n) => ctx.fillText(line, x + 48, top + 8 + n * 12, SIGN_TEXT));
}

/**
 * Where the scene takes a frame from: its place in the atlas, or for the 2x trial a texture of its own,
 * twice the size, drawn at half.
 */
export function look(scene: Phaser.Scene, id: string) {
  return hasLargeArt(scene, id) ? { key: `art-${id}-2x`, scale: 0.5 } : { key: atlasKey, scale: 1 };
}

/** Builds those textures; a station gets its sign again. */
function paintLargeArt(scene: Phaser.Scene) {
  for (const id of new Set([...artIds(), ...wholeRoom.entries.map(entry => entry.id)])) {
    const image = artImage(scene, id);
    if (!image || !hasLargeArt(scene, id) || scene.textures.exists(look(scene, id).key)) continue;
    const texture = scene.textures.createCanvas(look(scene, id).key, image.width, image.height)!;
    texture.context.drawImage(image, 0, 0);
    const entry = wholeRoom.entries.find(item => item.id === id);
    if (entry) {
      texture.context.scale(2, 2);
      paintSign(texture.context, entry, 0, 0);
    }
    texture.add(id, 0, 0, 0, image.width, image.height);
    texture.refresh();
  }
}

const fillPolygon = (ctx: CanvasRenderingContext2D, points: { x: number; y: number }[], color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#596368';
  ctx.stroke();
};

/** Draws both rooms, the hall's floor and the walls in the chosen colours; again when they change. */
export function paintRooms(scene: Phaser.Scene, texture: Phaser.Textures.CanvasTexture, floor: Shades, wall: Shades) {
  const ctx = texture.context;
  const point = (x: number, y: number) => project({ x, y }, view);
  const polygon = (points: { x: number; y: number }[], color: string) => fillPolygon(ctx, points, color);
  const drawRoom = (w: number, h: number, offset: number, name: string) => {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.translate(0, offset);
    const art = artImage(scene, name);
    if (art) {
      ctx.clearRect(0, 0, 960, 540);
      ctx.drawImage(art, 0, 0, 960, 540);
      // The render leaves the walls and the hall's floor pale: the chosen colours are multiplied in.
      ctx.globalCompositeOperation = 'multiply';
      const tint = (points: { x: number; y: number }[], color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        ctx.fill();
      };
      const a = point(0, 0), b = point(w, 0), c = point(0, startLayout.size.h);
      tint([{ x: a.x, y: a.y - 61 }, { x: b.x, y: b.y - 61 }, b, a], wall[0]);
      tint([{ x: a.x, y: a.y - 61 }, { x: c.x, y: c.y - 61 }, c, a], wall[1]);
      tint([point(6, 0), point(w, 0), point(w, h), point(6, h)], floor[1]);
      ctx.restore();
      ctx.clearRect(959, offset, 1, 540);
      texture.add(name, 0, 0, offset, 960, 540);
      return;
    }
    ctx.fillStyle = '#e8e3d3';
    ctx.fillRect(0, 0, 960, 540);
    const a = point(0, 0), b = point(w, 0), c = point(0, h);
    polygon([{ x: a.x, y: a.y - 62 }, { x: b.x, y: b.y - 62 }, b, a], wall[0]);
    polygon([{ x: a.x, y: a.y - 62 }, { x: c.x, y: c.y - 62 }, c, a], wall[1]);
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      if (x < 6 && y >= startLayout.size.h) continue;
      polygon([point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)],
        x < 6 ? ((x + y) % 2 ? '#d4dfcc' : '#e4eadb') : floor[(x + y) % 2 ? 0 : 1]);
    }
    ctx.restore();
    // The frames beside the room start at 960: a filled last column would bleed into them as a thin line.
    ctx.clearRect(959, offset, 1, 540);
    texture.add(name, 0, 0, offset, 960, 540);
  };
  drawRoom(startLayout.size.w, startLayout.size.h, 0, 'room');
  drawRoom(startLayout.size.w, wholeRoom.zones.dining.h, 540, 'room-large');
}

/** Where the terrace's picture lies in the world, with room for its plants above and its edge below. */
export function terraceBox() {
  const { x, y, w, h } = wholeRoom.terrace!;
  const left = project({ x, y: y + h }, view).x, top = project({ x, y }, view).y - 24;
  return { left, top, w: project({ x: x + w, y }, view).x - left, h: project({ x: x + w, y: y + h }, view).y - top + 8 };
}

/** A wooden deck with a rail and planters outside the wall; when the weather closes it, wet and roped off. */
function paintTerrace(texture: Phaser.Textures.CanvasTexture, frameX: number, frameY: number, closed: boolean, name: string) {
  const ctx = texture.context;
  const { x, y, w, h } = wholeRoom.terrace!;
  const box = terraceBox();
  const point = (wx: number, wy: number) => { const p = project({ x: wx, y: wy }, view); return { x: p.x - box.left + frameX, y: p.y - box.top + frameY }; };
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
    fillPolygon(ctx, [point(x + i, y + j), point(x + i + 1, y + j), point(x + i + 1, y + j + 1), point(x + i, y + j + 1)],
      closed ? (j % 2 ? '#8b8782' : '#96928c') : (j % 2 ? '#cfa06a' : '#dbb07a'));
  }
  if (closed) {
    ctx.fillStyle = 'rgba(105, 143, 172, 0.7)';
    for (const [i, j] of [[0.7, 0.8], [2.2, 1.6], [1.1, 2.9], [2.3, 4.1], [0.6, 4.4]] as const) {
      const p = point(x + i, y + j);
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // The rail stands on the two outer edges; the side of the wall stays open.
  const corners = [point(x, y), point(x + w, y), point(x + w, y + h), point(x, y + h)];
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(corners[0]!.x, corners[0]!.y - 12);
  for (const corner of corners.slice(1)) ctx.lineTo(corner.x, corner.y - 12);
  ctx.stroke();
  for (let side = 0; side < 3; side++) {
    const from = corners[side]!, to = corners[side + 1]!, posts = side === 1 ? h : w;
    for (let post = 0; post <= posts; post++) {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(from.x + (to.x - from.x) * post / posts - 2, from.y + (to.y - from.y) * post / posts - 14, 4, 14);
    }
  }
  // Planters in the far corners.
  for (const corner of [corners[1]!, corners[2]!]) {
    ctx.fillStyle = '#b4583a'; ctx.fillRect(corner.x - 7, corner.y - 14, 14, 12);
    ctx.fillStyle = closed ? '#4d6b4f' : '#3f8f3a';
    ctx.beginPath(); ctx.ellipse(corner.x, corner.y - 18, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  texture.add(name, 0, frameX, frameY, box.w, box.h);
}

/** Build the same raster atlas once for either Phaser renderer. */
export function createGrayboxAtlas(scene: Phaser.Scene, floor: Shades, wall: Shades) {
  const texture = scene.textures.createCanvas(atlasKey, 2048, 1200)!;
  const ctx = texture.context;
  const polygon = (points: { x: number; y: number }[], color: string) => fillPolygon(ctx, points, color);
  paintRooms(scene, texture, floor, wall);
  wholeRoom.entries.forEach((entry, i) => {
    // Beside the room picture; what does not fit across starts a row under the small frames.
    const x = 960 + (i % ENTRIES_ACROSS) * 96, y = Math.floor(i / ENTRIES_ACROSS) * 300;
    const art = artImage(scene, entry.id);
    if (art) ctx.drawImage(art, x, y, 96, 76);
    else {
      // Static shadow and furniture stay inside the original frame and foot point.
      ctx.fillStyle = 'rgba(68, 78, 61, 0.22)';
      ctx.beginPath(); ctx.ellipse(x + 48, y + 68, 39, 7, 0, 0, Math.PI * 2); ctx.fill();
      const shape = (points: [number, number][], color: string) =>
        polygon(points.map(([dx, dy]) => ({ x: x + dx, y: y + dy })), color);
      const rect = (dx: number, dy: number, width: number, height: number, color: string) => {
        ctx.fillStyle = color; ctx.fillRect(x + dx, y + dy, width, height);
      };
      const ellipse = (dx: number, dy: number, rx: number, ry: number, color: string) => {
        ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      };
      const table = entry.id.startsWith('table');
      if (table) {
        // Slender legs and a round wooden dining table.
        rect(25, 45, 5, 23, '#79543a'); rect(65, 45, 5, 23, '#79543a');
        ellipse(48, 44, 33, 16, '#8a6042'); ellipse(48, 40, 33, 14, '#d7a778');
        ellipse(48, 40, 13, 5, '#f0d1a7');
      } else if (entry.id === 'entrance') {
        // An open doorway and a welcome mat identify the threshold.
        shape([[22, 62], [22, 15], [48, 3], [74, 15], [74, 62], [65, 66], [65, 22], [48, 14], [31, 22], [31, 66]], '#795a42');
        shape([[20, 65], [48, 52], [76, 65], [48, 75]], '#9cad8b');
        shape([[30, 65], [48, 57], [66, 65], [48, 71]], '#d8d7b7');
      } else {
        // A low cabinet shared by work surfaces, with contrasting wooden top and green fronts.
        shape([[14, 35], [48, 51], [48, 70], [14, 54]], '#8ba991');
        shape([[48, 51], [82, 35], [82, 54], [48, 70]], '#6f907b');
        shape([[48, 19], [82, 35], [48, 51], [14, 35]], '#d7ad7d');
        if (entry.id === 'fridge') {
          shape([[24, 21], [48, 10], [72, 21], [48, 32]], '#e2e9d9');
          shape([[24, 21], [48, 32], [48, 69], [24, 58]], '#c4d8c2');
          shape([[48, 32], [72, 21], [72, 58], [48, 69]], '#a1bea8');
          rect(54, 35, 3, 13, '#668573');
        } else if (entry.id.startsWith('stove')) {
          shape([[48, 23], [74, 35], [48, 47], [22, 35]], '#7d8b7d');
          ellipse(48, 35, 12, 6, '#3f514b'); ellipse(48, 35, 7, 3, '#aebaaa');
          rect(56, 52, 3, 3, '#ead9ae'); rect(64, 48, 3, 3, '#ead9ae');
        } else if (entry.id === 'sink') {
          shape([[48, 24], [73, 35], [48, 46], [23, 35]], '#edf0df');
          ellipse(48, 35, 15, 7, '#799c9b'); ellipse(48, 34, 11, 4, '#abc9c1');
          rect(46, 20, 3, 9, '#6c827a'); rect(46, 20, 9, 3, '#6c827a');
        } else if (entry.id === 'cutting-board') {
          shape([[48, 25], [67, 34], [48, 43], [29, 34]], '#a66f48');
          shape([[48, 27], [63, 34], [48, 41], [33, 34]], '#e7c394');
          rect(46, 31, 12, 2, '#f6ead2');
        } else if (entry.id === 'pass') {
          rect(20, 18, 4, 19, '#795a42'); rect(72, 18, 4, 19, '#795a42');
          shape([[18, 18], [48, 5], [78, 18], [48, 31]], '#a57a53');
          ellipse(48, 37, 12, 5, '#f5f0df');
        } else if (entry.id === 'counter') {
          shape([[21, 43], [43, 53], [43, 63], [21, 53]], '#c2d3b8');
          rect(28, 48, 9, 2, '#758f7b');
        } else if (entry.id === 'cash-desk') {
          shape([[36, 28], [51, 21], [64, 27], [49, 34]], '#526e5e');
          shape([[36, 28], [49, 34], [49, 41], [36, 35]], '#789581');
          rect(42, 29, 5, 3, '#e9d5a6');
        } else if (entry.id === 'dish-return') {
          ellipse(48, 36, 17, 7, '#718c7d');
          ellipse(48, 33, 13, 5, '#f2eee0'); ellipse(48, 30, 11, 4, '#f8f5e8');
        }
      }
    }
    paintSign(ctx, entry, x, y);
    texture.add(entry.id, 0, x, y, 96, 76);
  });
  drawCharacters(texture);
  paintTerrace(texture, 960, 760, false, 'terrace');
  paintTerrace(texture, 1260, 760, true, 'terrace-closed');
  const top = 100;
  const circle = (x: number, y: number, radius: number, color: string) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  };
  const box = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  };
  // The bubble of a guest who wants to order: a notepad with a pencil.
  const bubble = 1152;
  ctx.fillStyle = '#fbf8ee'; ctx.strokeStyle = '#29343a'; ctx.lineWidth = 2;
  ctx.beginPath();
  [[2, 2], [32, 2], [32, 25], [21, 25], [17, 32], [13, 25], [2, 25]].forEach(([x, y], i) => i ? ctx.lineTo(bubble + x!, top + y!) : ctx.moveTo(bubble + x!, top + y!));
  ctx.closePath(); ctx.fill(); ctx.stroke();
  box(bubble + 8, top + 6, 13, 16, '#4c6f8c');
  for (const line of [9, 13, 17]) box(bubble + 10, top + line, 9, 2, '#fbf8ee');
  ctx.strokeStyle = '#d0702c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(bubble + 28, top + 8); ctx.lineTo(bubble + 21, top + 21); ctx.stroke();
  texture.add('bubble-order', 0, bubble, top, 34, 34);
  // The short smile of a greeted guest.
  const smile = 1296;
  circle(smile + 17, top + 17, 15, '#29343a');
  circle(smile + 17, top + 17, 13, '#ffdf71');
  circle(smile + 12, top + 13, 2.5, '#29343a'); circle(smile + 22, top + 13, 2.5, '#29343a');
  ctx.strokeStyle = '#29343a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(smile + 17, top + 17, 8, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  texture.add('bubble-smile', 0, smile, top, 34, 34);
  // Fried eggs on a plate, in a hero's hands or on the pass.
  const eggs = 1200;
  oval(eggs + 12, top + 9, 11, 8, '#29343a');
  oval(eggs + 12, top + 9, 10, 7, '#f4f6f4');
  oval(eggs + 10, top + 8, 4, 3, '#ffb21f');
  oval(eggs + 15, top + 11, 3, 2.5, '#ffb21f');
  texture.add('food-fried-eggs', 0, eggs, top, 24, 18);
  // A cup of tea.
  const tea = 1230;
  ctx.strokeStyle = '#29343a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(tea + 17, top + 10, 4, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  box(tea + 4, top + 3, 13, 14, '#29343a');
  box(tea + 5, top + 4, 11, 12, '#f4f6f4');
  box(tea + 6, top + 5, 9, 3, '#a8561c');
  texture.add('food-tea', 0, tea, top, 24, 18);
  // A toast with cheese on a plate.
  const toast = 1260;
  oval(toast + 12, top + 11, 11, 6, '#29343a');
  oval(toast + 12, top + 11, 10, 5, '#f4f6f4');
  box(toast + 5, top + 4, 14, 10, '#8a5a2b');
  box(toast + 7, top + 6, 10, 6, '#ffcf4a');
  texture.add('food-toast', 0, toast, top, 24, 18);
  // A salad of tomato and cucumber on a plate.
  const salad = 1340;
  oval(salad + 12, top + 10, 11, 7, '#29343a');
  oval(salad + 12, top + 10, 10, 6, '#f4f6f4');
  for (const [x, y, color] of [[8, 9, '#d8433b'], [15, 8, '#3f8f3a'], [12, 12, '#8fcf5a'], [17, 12, '#d8433b']] as const) circle(salad + x, top + y, 3, color);
  texture.add('food-salad', 0, salad, top, 24, 18);
  // Pasta with tomato sauce on a plate.
  const pancakes = 1650;
  oval(pancakes + 12, top + 10, 11, 7, '#f4f6f4');
  oval(pancakes + 12, top + 9, 8, 5, '#c98339');
  oval(pancakes + 12, top + 7, 7, 4, '#eab967');
  texture.add('food-pancakes', 0, pancakes, top, 24, 18);

  const pasta = 1370;
  oval(pasta + 12, top + 10, 11, 7, '#29343a');
  oval(pasta + 12, top + 10, 10, 6, '#f4f6f4');
  ctx.strokeStyle = '#e0a51f'; ctx.lineWidth = 1.5;
  for (const [x, radius] of [[9, 4], [14, 4], [12, 3]] as const) { ctx.beginPath(); ctx.arc(pasta + x, top + 10, radius, 0, Math.PI * 2); ctx.stroke(); }
  circle(pasta + 12, top + 8, 3, '#d8433b');
  texture.add('food-pasta', 0, pasta, top, 24, 18);
  // A deep bowl of soup.
  const soup = 1400;
  oval(soup + 12, top + 9, 11, 8, '#29343a');
  oval(soup + 12, top + 9, 10, 7, '#4c6f8c');
  oval(soup + 12, top + 8, 8, 4.5, '#d9822b');
  for (const [x, y, color] of [[9, 8, '#ffcf4a'], [14, 7, '#3f8f3a'], [15, 10, '#ffcf4a']] as const) circle(soup + x, top + y, 1.5, color);
  texture.add('food-soup', 0, soup, top, 24, 18);
  // A tall sandwich cut across, with tomato and cheese between the bread.
  const sandwich = 1430;
  oval(sandwich + 12, top + 13, 11, 5, '#29343a');
  oval(sandwich + 12, top + 13, 10, 4, '#f4f6f4');
  polygon([{ x: sandwich + 3, y: top + 13 }, { x: sandwich + 12, y: top + 1 }, { x: sandwich + 21, y: top + 13 }], '#b9772f');
  box(sandwich + 7, top + 7, 10, 2, '#ffcf4a');
  box(sandwich + 6, top + 9, 12, 2, '#d8433b');
  texture.add('food-hot-sandwich', 0, sandwich, top, 24, 18);
  // Caprese: slices of white cheese and tomato in a row, with basil leaves.
  const caprese = 1780;
  oval(caprese + 12, top + 10, 11, 7, '#29343a');
  oval(caprese + 12, top + 10, 10, 6, '#f4f6f4');
  for (const [x, color] of [[6, '#d8433b'], [9, '#fffdf4'], [12, '#d8433b'], [15, '#fffdf4'], [18, '#d8433b']] as const) {
    oval(caprese + x, top + 10, 2.5, 4.5, '#29343a'); oval(caprese + x, top + 10, 1.8, 3.8, color);
  }
  oval(caprese + 9, top + 7, 3, 1.8, '#3f8f3a'); oval(caprese + 15, top + 12, 3, 1.8, '#3f8f3a');
  texture.add('food-caprese', 0, caprese, top, 24, 18);
  // Bruschetta: two long slices of toast heaped with tomato.
  const bruschetta = 1810;
  oval(bruschetta + 12, top + 11, 11, 7, '#29343a');
  oval(bruschetta + 12, top + 11, 10, 6, '#f4f6f4');
  for (const y of [6, 11]) {
    box(bruschetta + 4, top + y, 16, 4, '#b9772f');
    for (const x of [7, 12, 17]) circle(bruschetta + x, top + y + 1, 1.8, '#d8433b');
    box(bruschetta + 9, top + y, 2, 2, '#3f8f3a');
  }
  texture.add('food-bruschetta', 0, bruschetta, top, 24, 18);
  // A deep dish of pale cream pasta with slices of mushroom.
  const mushroom = 1840;
  oval(mushroom + 12, top + 10, 11, 7, '#29343a');
  oval(mushroom + 12, top + 10, 10, 6, '#7a5a86');
  oval(mushroom + 12, top + 9, 8, 4.5, '#f3e3b0');
  for (const [x, y] of [[8, 9], [15, 8], [13, 11]] as const) { oval(mushroom + x, top + y, 2.8, 1.8, '#7a5a3c'); box(mushroom + x - 1, top + y, 2, 3, '#e8d8c0'); }
  texture.add('food-mushroom-pasta', 0, mushroom, top, 24, 18);
  // A round pizza with its crust, cheese and basil.
  const pizza = 1870;
  oval(pizza + 12, top + 9, 11, 8, '#29343a');
  oval(pizza + 12, top + 9, 10, 7, '#d99a4e');
  oval(pizza + 12, top + 9, 8, 5.5, '#c8382c');
  for (const [x, y] of [[9, 7], [15, 8], [11, 11]] as const) circle(pizza + x, top + y, 2, '#fffdf4');
  for (const [x, y] of [[13, 6], [8, 10], [15, 11]] as const) circle(pizza + x, top + y, 1.2, '#3f8f3a');
  texture.add('food-pizza', 0, pizza, top, 24, 18);
  // The family book's variations (GDD §5): the base dish with its new product showing, and a heart.
  const family = (id: string, x: number, bowl: string, draw: () => void) => {
    oval(x + 12, top + 10, 11, 7, '#29343a');
    oval(x + 12, top + 10, 10, 6, bowl);
    draw();
    circle(x + 18, top + 3, 2.2, '#c2185b'); circle(x + 21.4, top + 3, 2.2, '#c2185b');
    // Not `polygon`, whose outline would swallow a shape this small.
    ctx.beginPath(); ctx.moveTo(x + 16, top + 3.6); ctx.lineTo(x + 23.4, top + 3.6); ctx.lineTo(x + 19.7, top + 8); ctx.fill();
    texture.add(`food-${id}`, 0, x, top, 24, 18);
  };
  // Tomato under big basil leaves.
  family('salad-cucumber-basil', 1900, '#f4f6f4', () => {
    for (const [x, y] of [[7, 10], [13, 12], [16, 9]] as const) circle(1900 + x, top + y, 3, '#d8433b');
    for (const [x, y] of [[10, 7], [10, 13], [18, 12]] as const) oval(1900 + x, top + y, 3.5, 2, '#1f7a34');
  });
  // A deep bowl of pale milk soup.
  family('soup-water-milk', 1930, '#4c6f8c', () => {
    oval(1942, top + 9, 8, 4.5, '#f6dfb0');
    for (const [x, y, color] of [[9, 8, '#e8862e'], [14, 10, '#3f8f3a'], [13, 7, '#e8862e']] as const) circle(1930 + x, top + y, 1.5, color);
  });
  // Toast under melted white mozzarella that runs over the crust.
  family('toast-cheese-mozzarella', 1960, '#f4f6f4', () => {
    box(1965, top + 4, 14, 10, '#8a5a2b');
    oval(1972, top + 8, 6, 3.5, '#fffdf4');
    box(1967, top + 9, 2, 6, '#fffdf4'); box(1975, top + 9, 2, 4, '#fffdf4');
    circle(1971, top + 7, 1.2, '#e8c766'); circle(1975, top + 9, 1, '#e8c766');
  });
  // A stack of pancakes with a swirl of cream.
  family('pancakes-milk-cream', 1990, '#f4f6f4', () => {
    for (const [y, color] of [[11, '#b97a2e'], [9, '#d99a4e'], [7, '#eab967']] as const) oval(2002, top + y, 8, 3.5, color);
    circle(2002, top + 6, 3.2, '#ffffff'); circle(2002, top + 3.5, 1.8, '#ffffff');
  });
  // Plates and cups for the ware counts and the tables. A dirty one has brown smears.
  const plate = (x: number, y: number, dirty: boolean) => {
    oval(x + 10, y + 8, 10, 7, '#29343a');
    oval(x + 10, y + 8, 9, 6, '#f4f6f4');
    oval(x + 10, y + 8, 5, 3, '#d5dcda');
    if (dirty) { oval(x + 7, y + 7, 4, 2.5, '#8a5a2b'); oval(x + 13, y + 10, 3, 2, '#8a5a2b'); box(x + 13, y + 4, 2, 2, '#5e3a18'); }
  };
  const cup = (x: number, y: number, dirty: boolean) => {
    ctx.strokeStyle = '#29343a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x + 14, y + 8, 4, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    box(x + 3, y + 1, 12, 15, '#29343a');
    box(x + 4, y + 2, 10, 13, '#f4f6f4');
    if (dirty) { box(x + 4, y + 2, 10, 3, '#8a5a2b'); box(x + 8, y + 5, 3, 7, '#8a5a2b'); }
  };
  const row = 160;
  for (const [i, state] of ['clean', 'dirty'].entries()) {
    const x = 960 + i * 48;
    plate(x, row, i === 1);
    texture.add(`${state}-plate-icon`, 0, x, row, 20, 16);
    cup(x + 24, row, i === 1);
    texture.add(`${state}-cup-icon`, 0, x + 24, row, 20, 17);
  }
  // A dirty dish left on a table: the dish with a warning smell over it, so it reads from afar.
  for (const [i, [kind, draw]] of ([['plate', plate], ['cup', cup]] as const).entries()) {
    const x = 1056 + i * 48;
    draw(x + 8, row + 14, true);
    ctx.strokeStyle = '#4f6b2a'; ctx.lineWidth = 2;
    for (const dx of [11, 18, 25]) {
      ctx.beginPath(); ctx.moveTo(x + dx, row + 12); ctx.quadraticCurveTo(x + dx - 4, row + 9, x + dx, row + 6); ctx.quadraticCurveTo(x + dx + 4, row + 3, x + dx, row); ctx.stroke();
    }
    texture.add(`dirty-${kind}`, 0, x, row, 36, 32);
  }
  // Foam over the sink while somebody washes.
  const foam = 1152;
  for (const [x, y, radius] of [[9, 18, 8], [20, 14, 10], [30, 20, 7], [16, 23, 7], [26, 6, 4], [8, 6, 3]] as const) {
    circle(foam + x, row + y, radius, '#29343a');
    circle(foam + x, row + y, radius - 1.5, '#cdeefa');
    circle(foam + x - radius / 3, row + y - radius / 3, radius / 4, '#ffffff');
  }
  texture.add('work-wash', 0, foam, row, 40, 32);
  // A cloth wiping a table.
  const cloth = 1200;
  polygon([{ x: cloth + 3, y: row + 10 }, { x: cloth + 22, y: row + 3 }, { x: cloth + 33, y: row + 13 }, { x: cloth + 13, y: row + 21 }], '#3f9fd0');
  for (const offset of [9, 16]) box(cloth + offset, row + 9, 4, 6, '#d8f0fa');
  texture.add('work-clear', 0, cloth, row, 36, 24);
  // Equipment bought at night: a potted plant, a floor lamp, a record player and a chef's knife.
  const shelf = 220;
  for (const [x, y, rx, ry] of [[16, 10, 7, 10], [8, 18, 8, 6], [24, 17, 8, 6], [16, 22, 9, 7]] as const) oval(960 + x, shelf + y, rx, ry, '#3f8f3a');
  polygon([{ x: 967, y: shelf + 28 }, { x: 985, y: shelf + 28 }, { x: 982, y: shelf + 46 }, { x: 970, y: shelf + 46 }], '#b4583a');
  texture.add('plant', 0, 960, shelf, 32, 48);
  oval(1016, shelf + 13, 15, 12, 'rgba(255, 223, 113, 0.35)');
  box(1015, shelf + 16, 3, 28, '#23272e'); oval(1016, shelf + 45, 9, 3, '#23272e');
  polygon([{ x: 1010, y: shelf + 4 }, { x: 1022, y: shelf + 4 }, { x: 1028, y: shelf + 19 }, { x: 1004, y: shelf + 19 }], '#ffdf71');
  texture.add('lamp', 0, 1000, shelf, 32, 48);
  box(1043, shelf + 24, 34, 18, '#5a3f2c'); box(1045, shelf + 42, 4, 5, '#23272e'); box(1071, shelf + 42, 4, 5, '#23272e');
  oval(1057, shelf + 25, 13, 7, '#17191d'); oval(1057, shelf + 25, 4, 2, '#d8433b');
  ctx.strokeStyle = '#d5dcda'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(1074, shelf + 18); ctx.lineTo(1063, shelf + 25); ctx.stroke();
  texture.add('record-player', 0, 1040, shelf, 40, 48);
  polygon([{ x: 1090, y: shelf + 9 }, { x: 1108, y: shelf + 3 }, { x: 1110, y: shelf + 10 }], '#f4f6f4');
  box(1108, shelf + 5, 12, 5, '#23272e');
  texture.add('pro-knife', 0, 1088, shelf, 34, 14);
  // The other decorations, below the large room's row and beside it. A wall piece slants with the wall.
  const stand = 600;
  // A fig tree in a wide tub.
  for (const [x, y, rx, ry] of [[20, 12, 13, 11], [10, 24, 9, 8], [30, 23, 9, 9], [19, 30, 11, 9]] as const) { oval(960 + x, stand + y, rx, ry, '#2c6b35'); oval(958 + x, stand + y - 2, rx / 2, ry / 2, '#57a04a'); }
  box(978, stand + 34, 4, 12, '#6b4a2f');
  polygon([{ x: 968, y: stand + 44 }, { x: 992, y: stand + 44 }, { x: 988, y: stand + 58 }, { x: 972, y: stand + 58 }], '#d99a4e');
  texture.add('ficus', 0, 960, stand, 40, 60);
  // A low cabinet with plates standing on it and two glazed doors.
  box(1012, stand + 18, 36, 28, '#7a4f33'); box(1010, stand + 16, 40, 4, '#a9754c');
  for (const x of [1019, 1030, 1041]) { oval(x, stand + 10, 5, 6, '#f4f6f4'); oval(x, stand + 10, 2, 3, '#6f8fb5'); }
  for (const x of [1015, 1032]) { box(x, stand + 23, 13, 18, '#d8e6dc'); box(x + 2, stand + 29, 9, 2, '#7a4f33'); }
  box(1013, stand + 46, 4, 3, '#23272e'); box(1043, stand + 46, 4, 3, '#23272e');
  texture.add('sideboard', 0, 1008, stand, 44, 50);
  // A string of little lamps along the top of the wall, sagging between its hooks.
  const strand = (t: number) => ({ x: 1070 + t * 160, y: stand + 4 + t * 80 + Math.abs(Math.sin(t * Math.PI * 4)) * 7 });
  ctx.strokeStyle = '#4a3c2c'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) { const { x, y } = strand(i / 64); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.stroke();
  for (let i = 0; i < 16; i++) {
    const { x, y } = strand((i + 0.5) / 16);
    oval(x, y + 3, 5, 5, 'rgba(255, 223, 113, 0.45)'); oval(x, y + 3, 2.5, 3, ['#ffdf71', '#ff9c5b', '#fff6d0'][i % 3]!);
  }
  texture.add('garland', 0, 1066, stand, 168, 100);
  // Frames on the wall, their top and bottom running down to the right as the wall does.
  const framed = (left: number, top: number, w: number, h: number, rim: string, inside: string) => {
    polygon([{ x: left, y: top }, { x: left + w, y: top + w / 2 }, { x: left + w, y: top + w / 2 + h }, { x: left, y: top + h }], rim);
    polygon([{ x: left + 3, y: top + 4 }, { x: left + w - 3, y: top + w / 2 + 1 }, { x: left + w - 3, y: top + w / 2 + h - 4 }, { x: left + 3, y: top + h - 1 }], inside);
  };
  framed(1252, stand + 2, 30, 24, '#c9962f', '#4c6f8c');
  for (const [x, y] of [[1261, 16], [1270, 19], [1266, 25]] as const) { circle(x, stand + y, 4.5, '#ffcf2e'); circle(x, stand + y, 1.8, '#6b3f16'); }
  texture.add('painting', 0, 1250, stand, 34, 44);
  for (const [x, y] of [[1296, 2], [1314, 15]] as const) {
    framed(x, stand + y, 15, 19, '#5a3f2c', '#f0e4c8');
    circle(x + 7, stand + y + 9, 3, '#8a6a52'); box(x + 4, stand + y + 12, 7, 5, '#8a6a52');
  }
  texture.add('family-photos', 0, 1294, stand, 40, 46);
  const stations = new Set(wholeRoom.entries.map(entry => entry.id));
  for (const id of artIds()) {
    if (stations.has(id) || id.startsWith('room') || !texture.has(id)) continue;
    const image = artImage(scene, id), frame = texture.get(id);
    if (!image) continue;
    ctx.clearRect(frame.cutX, frame.cutY, frame.width, frame.height);
    ctx.drawImage(image, frame.cutX, frame.cutY, frame.width, frame.height);
  }
  paintLargeArt(scene);
  texture.refresh();
}
