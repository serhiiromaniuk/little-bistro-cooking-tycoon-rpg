import type Phaser from 'phaser';
import { startLayout } from '../content/layout';
import { project } from './iso';

export const view = { tileW: 64, tileH: 32, offsetX: 400, offsetY: 105, zoom: 1 };
export const atlasKey = 'graybox';
/** The widest line of a station sign; wider would hide under the neighbouring station. */
const SIGN_TEXT = 58;
const ENTRIES_ACROSS = 11;

/** Build the same raster atlas once for either Phaser renderer. */
export function createGrayboxAtlas(scene: Phaser.Scene) {
  const texture = scene.textures.createCanvas(atlasKey, 2048, 1024)!;
  const ctx = texture.context;
  ctx.fillStyle = '#e8e3d3';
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
  polygon([{ x: a.x, y: a.y - 62 }, { x: b.x, y: b.y - 62 }, b, a], '#a9c1a7');
  polygon([{ x: a.x, y: a.y - 62 }, { x: c.x, y: c.y - 62 }, c, a], '#c4d4b8');
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    polygon([point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)],
      x < 6 ? ((x + y) % 2 ? '#d4dfcc' : '#e4eadb') : ((x + y) % 2 ? '#cda980' : '#dfbd94'));
  }
  texture.add('room', 0, 0, 0, 960, 540);
  startLayout.entries.forEach((entry, i) => {
    // Beside the room picture; what does not fit across starts a row under the small frames.
    const x = 960 + (i % ENTRIES_ACROSS) * 96, y = Math.floor(i / ENTRIES_ACROSS) * 300;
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
    // The name stands on a plate of its own; a long one takes a line for each word.
    ctx.font = '10px sans-serif';
    const lines = ctx.measureText(entry.name).width > SIGN_TEXT ? entry.name.split(' ') : [entry.name];
    const width = Math.min(SIGN_TEXT, Math.max(...lines.map(line => ctx.measureText(line).width))) + 6;
    const height = lines.length * 11 + 3, top = y + 29 - height;
    ctx.fillStyle = '#29343a';
    ctx.fillRect(x + 48 - width / 2, top, width, height);
    ctx.fillStyle = '#fbf8ee';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, n) => ctx.fillText(line, x + 48, top + 7.5 + n * 11, SIGN_TEXT));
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
  // Guests differ by outline as well as colour: a capped student with a backpack, a grandma in a wide dress and headscarf,
  // an office worker in a suit with a briefcase, two people side by side, a gourmet in a top hat.
  const circle = (x: number, y: number, radius: number, color: string) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  };
  const box = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  };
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
  const office = 1460;
  box(office + 12, top + 23, 22, 22, '#4b525c');
  polygon([{ x: office + 18, y: top + 23 }, { x: office + 28, y: top + 23 }, { x: office + 23, y: top + 36 }], '#f4f6f4');
  box(office + 22, top + 25, 3, 13, '#d0342c');
  box(office + 14, top + 45, 7, 9, '#23272e'); box(office + 25, top + 45, 7, 9, '#23272e');
  circle(office + 23, top + 13, 9, '#f1cda6');
  box(office + 14, top + 3, 18, 6, '#4a3020');
  box(office + 36, top + 33, 6, 3, '#29343a'); box(office + 32, top + 36, 14, 11, '#a0662f');
  texture.add('office', 0, office, top, 48, 54);
  const couple = 1508;
  box(couple + 3, top + 24, 19, 22, '#1f9a8a');
  box(couple + 6, top + 46, 5, 8, '#27384f'); box(couple + 14, top + 46, 5, 8, '#27384f');
  circle(couple + 12, top + 14, 9, '#f1cda6');
  box(couple + 3, top + 4, 18, 6, '#3a2a20');
  polygon([{ x: couple + 35, y: top + 24 }, { x: couple + 47, y: top + 50 }, { x: couple + 24, y: top + 50 }], '#e56a9a');
  box(couple + 30, top + 50, 4, 4, '#27384f'); box(couple + 37, top + 50, 4, 4, '#27384f');
  circle(couple + 36, top + 18, 11, '#c9772f');
  circle(couple + 35, top + 19, 8, '#f1cda6');
  texture.add('couple', 0, couple, top, 48, 54);
  const gourmet = 1556;
  oval(gourmet + 24, top + 36, 17, 14, '#2f6b45');
  box(gourmet + 23, top + 25, 2, 20, '#e8c95a');
  box(gourmet + 15, top + 48, 7, 6, '#23272e'); box(gourmet + 26, top + 48, 7, 6, '#23272e');
  circle(gourmet + 24, top + 19, 8, '#f1cda6');
  box(gourmet + 18, top + 21, 12, 3, '#5e3a18');
  box(gourmet + 17, top, 14, 12, '#17191d'); box(gourmet + 12, top + 11, 24, 3, '#17191d'); box(gourmet + 17, top + 8, 14, 3, '#d0342c');
  texture.add('gourmet', 0, gourmet, top, 48, 54);
  // The hired helper: a green cap, a shirt with rolled sleeves and a long apron, unlike either hero.
  const helper = 1700;
  box(helper + 11, top + 23, 26, 20, '#4f6d8f');
  box(helper + 7, top + 32, 5, 10, '#f1cda6'); box(helper + 36, top + 32, 5, 10, '#f1cda6');
  box(helper + 16, top + 27, 16, 22, '#e8e4d6'); box(helper + 18, top + 23, 2, 5, '#e8e4d6'); box(helper + 28, top + 23, 2, 5, '#e8e4d6');
  box(helper + 14, top + 49, 8, 5, '#27384f'); box(helper + 26, top + 49, 8, 5, '#27384f');
  circle(helper + 24, top + 14, 9, '#f1cda6');
  box(helper + 14, top + 3, 20, 8, '#2f7d4f'); box(helper + 8, top + 8, 10, 3, '#2f7d4f');
  texture.add('helper', 0, helper, top, 48, 54);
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
  texture.refresh();
}
