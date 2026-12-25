import type Phaser from 'phaser';
import { startLayout } from '../content/layout';
import { project } from './iso';

export const view = { tileW: 64, tileH: 32, offsetX: 400, offsetY: 105, zoom: 1 };
export const atlasKey = 'graybox';

/** Build the same raster atlas once for either Phaser renderer. */
export function createGrayboxAtlas(scene: Phaser.Scene) {
  const texture = scene.textures.createCanvas(atlasKey, 2048, 1024)!;
  const ctx = texture.context;
  ctx.fillStyle = '#29343a';
  ctx.fillRect(0, 0, 960, 540);
  const point = (x: number, y: number) => project({ x, y }, view);
  const polygon = (points: { x: number; y: number }[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#596368';
    ctx.stroke();
  };
  const { w, h } = startLayout.size;
  const a = point(0, 0), b = point(w, 0), c = point(0, h);
  polygon([{ x: a.x, y: a.y - 62 }, { x: b.x, y: b.y - 62 }, b, a], '#69767a');
  polygon([{ x: a.x, y: a.y - 62 }, { x: c.x, y: c.y - 62 }, c, a], '#819094');
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    polygon([point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)],
      x < 6 ? ((x + y) % 2 ? '#a0a5a0' : '#b0b5ad') : ((x + y) % 2 ? '#b5a99a' : '#c1b5a5'));
  }
  texture.add('room', 0, 0, 0, 960, 540);
  startLayout.entries.forEach((entry, i) => {
    const x = 960 + i * 96, y = 0;
    const table = entry.id.startsWith('table');
    const color = table ? '#806c5b' : entry.id === 'entrance' ? '#758673' : '#7f9095';
    // Every frame's bottom centre is the footprint's foot point.
    polygon([{ x: x + 48, y: y + 12 }, { x: x + 84, y: y + 30 }, { x: x + 48, y: y + 48 }, { x: x + 12, y: y + 30 }], color);
    polygon([{ x: x + 12, y: y + 30 }, { x: x + 48, y: y + 48 }, { x: x + 48, y: y + 76 }, { x: x + 12, y: y + 58 }], '#617177');
    polygon([{ x: x + 48, y: y + 48 }, { x: x + 84, y: y + 30 }, { x: x + 84, y: y + 58 }, { x: x + 48, y: y + 76 }], '#4c5d62');
    ctx.fillStyle = '#e4e7dc';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(entry.id, x + 48, y + 31, 68);
    texture.add(entry.id, 0, x, y, 96, 76);
  });
  for (const [i, frame] of ['hero', 'npc'].entries()) {
    const x = 960 + i * 48, y = 100;
    ctx.fillStyle = i === 0 ? '#d58b5e' : '#829f80';
    ctx.beginPath(); ctx.arc(x + 24, y + 12, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i === 0 ? '#f0d4a2' : '#c7d5be';
    ctx.fillRect(x + 12, y + 23, 24, 23);
    ctx.fillStyle = '#455451'; ctx.fillRect(x + 13, y + 46, 8, 8); ctx.fillRect(x + 27, y + 46, 8, 8);
    texture.add(frame, 0, x, y, 48, 54);
  }
  // Guests differ by outline as well as colour: a capped student with a backpack, a grandma in a wide dress and headscarf.
  const circle = (x: number, y: number, radius: number, color: string) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  };
  const box = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const student = 1056, grandma = 1104, top = 100;
  box(student + 6, top + 25, 9, 17, '#c9772f');
  box(student + 13, top + 23, 22, 22, '#3f7fd0');
  box(student + 15, top + 45, 7, 9, '#27384f'); box(student + 26, top + 45, 7, 9, '#27384f');
  circle(student + 24, top + 14, 9, '#f1cda6');
  box(student + 14, top + 3, 20, 8, '#23569b'); box(student + 30, top + 8, 11, 3, '#23569b');
  texture.add('student', 0, student, top, 48, 54);
  polygon([{ x: grandma + 24, y: top + 18 }, { x: grandma + 42, y: top + 52 }, { x: grandma + 6, y: top + 52 }], '#8e4f9e');
  circle(grandma + 24, top + 15, 12, '#d8566a');
  circle(grandma + 24, top + 4, 4, '#d8566a');
  circle(grandma + 24, top + 17, 8, '#f1cda6');
  texture.add('grandma', 0, grandma, top, 48, 54);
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
  // Fried eggs on a plate, in a hero's hands or on the pass.
  const eggs = 1200;
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  };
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
  texture.refresh();
}
