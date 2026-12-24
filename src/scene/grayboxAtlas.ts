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
  texture.refresh();
}
