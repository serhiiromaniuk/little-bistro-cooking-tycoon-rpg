// The pictures that have no rendered art yet. Each goes when its art lands (T46).
import type Phaser from 'phaser';

export const atlasKey = 'graybox';

/** Draws the placeholders once, for either Phaser renderer. */
export function createGrayboxAtlas(scene: Phaser.Scene) {
  // The columns are numbered from here.
  const LEFT = 960;
  const texture = scene.textures.createCanvas(atlasKey, 1080, 280)!;
  const ctx = texture.context;
  ctx.translate(-LEFT, 0);
  const add = (name: string, x: number, y: number, w: number, h: number) => texture.add(name, 0, x - LEFT, y, w, h);
  const polygon = (points: { x: number; y: number }[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#596368';
    ctx.stroke();
  };
  const top = 0;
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
  add('bubble-order', bubble, top, 34, 34);
  // The short smile of a greeted guest.
  const smile = 1296;
  circle(smile + 17, top + 17, 15, '#29343a');
  circle(smile + 17, top + 17, 13, '#ffdf71');
  circle(smile + 12, top + 13, 2.5, '#29343a'); circle(smile + 22, top + 13, 2.5, '#29343a');
  ctx.strokeStyle = '#29343a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(smile + 17, top + 17, 8, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  add('bubble-smile', smile, top, 34, 34);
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
  const row = 60;
  for (const [i, state] of ['clean', 'dirty'].entries()) {
    const x = 960 + i * 48;
    plate(x, row, i === 1);
    add(`${state}-plate-icon`, x, row, 20, 16);
    cup(x + 24, row, i === 1);
    add(`${state}-cup-icon`, x + 24, row, 20, 17);
  }
  // A dirty dish left on a table: the dish with a warning smell over it, so it reads from afar.
  for (const [i, [kind, draw]] of ([['plate', plate], ['cup', cup]] as const).entries()) {
    const x = 1056 + i * 48;
    draw(x + 8, row + 14, true);
    ctx.strokeStyle = '#4f6b2a'; ctx.lineWidth = 2;
    for (const dx of [11, 18, 25]) {
      ctx.beginPath(); ctx.moveTo(x + dx, row + 12); ctx.quadraticCurveTo(x + dx - 4, row + 9, x + dx, row + 6); ctx.quadraticCurveTo(x + dx + 4, row + 3, x + dx, row); ctx.stroke();
    }
    add(`dirty-${kind}`, x, row, 36, 32);
  }
  // Foam over the sink while somebody washes.
  const foam = 1152;
  for (const [x, y, radius] of [[9, 18, 8], [20, 14, 10], [30, 20, 7], [16, 23, 7], [26, 6, 4], [8, 6, 3]] as const) {
    circle(foam + x, row + y, radius, '#29343a');
    circle(foam + x, row + y, radius - 1.5, '#cdeefa');
    circle(foam + x - radius / 3, row + y - radius / 3, radius / 4, '#ffffff');
  }
  add('work-wash', foam, row, 40, 32);
  // A cloth wiping a table.
  const cloth = 1200;
  polygon([{ x: cloth + 3, y: row + 10 }, { x: cloth + 22, y: row + 3 }, { x: cloth + 33, y: row + 13 }, { x: cloth + 13, y: row + 21 }], '#3f9fd0');
  for (const offset of [9, 16]) box(cloth + offset, row + 9, 4, 6, '#d8f0fa');
  add('work-clear', cloth, row, 36, 24);
  // Equipment bought at night: a potted plant, a floor lamp, a record player and a chef's knife.
  const shelf = 120;
  for (const [x, y, rx, ry] of [[16, 10, 7, 10], [8, 18, 8, 6], [24, 17, 8, 6], [16, 22, 9, 7]] as const) oval(960 + x, shelf + y, rx, ry, '#3f8f3a');
  polygon([{ x: 967, y: shelf + 28 }, { x: 985, y: shelf + 28 }, { x: 982, y: shelf + 46 }, { x: 970, y: shelf + 46 }], '#b4583a');
  add('plant', 960, shelf, 32, 48);
  oval(1016, shelf + 13, 15, 12, 'rgba(255, 223, 113, 0.35)');
  box(1015, shelf + 16, 3, 28, '#23272e'); oval(1016, shelf + 45, 9, 3, '#23272e');
  polygon([{ x: 1010, y: shelf + 4 }, { x: 1022, y: shelf + 4 }, { x: 1028, y: shelf + 19 }, { x: 1004, y: shelf + 19 }], '#ffdf71');
  add('lamp', 1000, shelf, 32, 48);
  box(1043, shelf + 24, 34, 18, '#5a3f2c'); box(1045, shelf + 42, 4, 5, '#23272e'); box(1071, shelf + 42, 4, 5, '#23272e');
  oval(1057, shelf + 25, 13, 7, '#17191d'); oval(1057, shelf + 25, 4, 2, '#d8433b');
  ctx.strokeStyle = '#d5dcda'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(1074, shelf + 18); ctx.lineTo(1063, shelf + 25); ctx.stroke();
  add('record-player', 1040, shelf, 40, 48);
  polygon([{ x: 1090, y: shelf + 9 }, { x: 1108, y: shelf + 3 }, { x: 1110, y: shelf + 10 }], '#f4f6f4');
  box(1108, shelf + 5, 12, 5, '#23272e');
  add('pro-knife', 1088, shelf, 34, 14);
  // The other decorations. A wall piece slants with the wall.
  const stand = 180;
  // A fig tree in a wide tub.
  for (const [x, y, rx, ry] of [[20, 12, 13, 11], [10, 24, 9, 8], [30, 23, 9, 9], [19, 30, 11, 9]] as const) { oval(960 + x, stand + y, rx, ry, '#2c6b35'); oval(958 + x, stand + y - 2, rx / 2, ry / 2, '#57a04a'); }
  box(978, stand + 34, 4, 12, '#6b4a2f');
  polygon([{ x: 968, y: stand + 44 }, { x: 992, y: stand + 44 }, { x: 988, y: stand + 58 }, { x: 972, y: stand + 58 }], '#d99a4e');
  add('ficus', 960, stand, 40, 60);
  // A low cabinet with plates standing on it and two glazed doors.
  box(1012, stand + 18, 36, 28, '#7a4f33'); box(1010, stand + 16, 40, 4, '#a9754c');
  for (const x of [1019, 1030, 1041]) { oval(x, stand + 10, 5, 6, '#f4f6f4'); oval(x, stand + 10, 2, 3, '#6f8fb5'); }
  for (const x of [1015, 1032]) { box(x, stand + 23, 13, 18, '#d8e6dc'); box(x + 2, stand + 29, 9, 2, '#7a4f33'); }
  box(1013, stand + 46, 4, 3, '#23272e'); box(1043, stand + 46, 4, 3, '#23272e');
  add('sideboard', 1008, stand, 44, 50);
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
  add('garland', 1066, stand, 168, 100);
  // Frames on the wall, their top and bottom running down to the right as the wall does.
  const framed = (left: number, top: number, w: number, h: number, rim: string, inside: string) => {
    polygon([{ x: left, y: top }, { x: left + w, y: top + w / 2 }, { x: left + w, y: top + w / 2 + h }, { x: left, y: top + h }], rim);
    polygon([{ x: left + 3, y: top + 4 }, { x: left + w - 3, y: top + w / 2 + 1 }, { x: left + w - 3, y: top + w / 2 + h - 4 }, { x: left + 3, y: top + h - 1 }], inside);
  };
  framed(1252, stand + 2, 30, 24, '#c9962f', '#4c6f8c');
  for (const [x, y] of [[1261, 16], [1270, 19], [1266, 25]] as const) { circle(x, stand + y, 4.5, '#ffcf2e'); circle(x, stand + y, 1.8, '#6b3f16'); }
  add('painting', 1250, stand, 34, 44);
  for (const [x, y] of [[1296, 2], [1314, 15]] as const) {
    framed(x, stand + y, 15, 19, '#5a3f2c', '#f0e4c8');
    circle(x + 7, stand + y + 9, 3, '#8a6a52'); box(x + 4, stand + y + 12, 7, 5, '#8a6a52');
  }
  add('family-photos', 1294, stand, 40, 46);
  texture.refresh();
}
