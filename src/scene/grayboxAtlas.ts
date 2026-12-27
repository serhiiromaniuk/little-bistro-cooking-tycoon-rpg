// The pictures that have no rendered art yet. Each goes when its art lands (T46).
import type Phaser from 'phaser';

export const atlasKey = 'graybox';

/** Draws the placeholders once, for either Phaser renderer. */
export function createGrayboxAtlas(scene: Phaser.Scene) {
  // The columns are numbered from here.
  const LEFT = 1152;
  const texture = scene.textures.createCanvas(atlasKey, 178, 34)!;
  const ctx = texture.context;
  ctx.translate(-LEFT, 0);
  const add = (name: string, x: number, y: number, w: number, h: number) => texture.add(name, 0, x - LEFT, y, w, h);
  const top = 0;
  const circle = (x: number, y: number, radius: number, color: string) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  };
  const box = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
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
  add('bubble-order', bubble, top, 34, 34);
  // The short smile of a greeted guest.
  const smile = 1296;
  circle(smile + 17, top + 17, 15, '#29343a');
  circle(smile + 17, top + 17, 13, '#ffdf71');
  circle(smile + 12, top + 13, 2.5, '#29343a'); circle(smile + 22, top + 13, 2.5, '#29343a');
  ctx.strokeStyle = '#29343a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(smile + 17, top + 17, 8, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  add('bubble-smile', smile, top, 34, 34);
  texture.refresh();
}
