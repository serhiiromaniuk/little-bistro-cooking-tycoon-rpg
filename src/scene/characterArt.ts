import type Phaser from 'phaser';

/** All figures share a 48×54 frame and a foot at (24, 54). */
export function drawCharacters(texture: Phaser.Textures.CanvasTexture) {
  const c = texture.context;
  const ink = '#443d38', skin = '#f1cda6';
  const rect = (x: number, y: number, w: number, h: number, color: string) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
  };
  const shape = (points: [number, number][], color: string) => {
    c.fillStyle = color; c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill();
  };
  const legs = (color: string) => { rect(14, 42, 8, 10, color); rect(26, 42, 8, 10, color); oval(17, 52, 6, 2, ink); oval(30, 52, 6, 2, ink); };
  const face = (x: number, y: number, r: number) => {
    oval(x, y, r, r, skin); oval(x - 3, y, 1, 1.2, ink); oval(x + 3, y, 1, 1.2, ink);
  };
  // Row 100 is shared with the dish icons from x 1650; what will not fit before them stands in row 400.
  const frame = (name: string, x: number, draw: () => void, y = 100) => {
    c.save(); c.translate(x, y); draw(); c.restore(); texture.add(name, 0, x, y, 48, 54);
  };
  frame('lev', 960, () => {
    legs('#4a545c'); oval(24, 36, 17, 15, '#fffaf0');
    shape([[13, 30], [35, 30], [37, 48], [11, 48]], '#c2553f');
    oval(24, 18, 10, 10, skin); oval(14, 17, 3, 5, '#d9d9d4'); oval(34, 17, 3, 5, '#d9d9d4');
    face(24, 19, 8); oval(20, 23, 4, 1.5, '#dddcd5'); oval(28, 23, 4, 1.5, '#dddcd5');
    oval(18, 5, 6, 4, '#fffaf0'); oval(25, 4, 7, 4, '#fffaf0'); oval(31, 6, 5, 4, '#fffaf0'); rect(15, 7, 19, 4, '#fffaf0');
    oval(8, 38, 3, 4, skin); oval(40, 38, 3, 4, skin);
  });
  frame('mira', 1008, () => {
    legs('#35495e'); shape([[16, 28], [32, 28], [37, 46], [11, 46]], '#4f8a73');
    rect(15, 39, 18, 8, '#efc997'); oval(24, 17, 11, 12, '#6b3f28'); oval(29, 5, 5, 5, '#6b3f28');
    rect(30, 1, 3, 9, '#ffdf71'); face(24, 19, 8);
    oval(20, 19, 3, 3, ink); oval(28, 19, 3, 3, ink); oval(20, 19, 2, 2, skin); oval(28, 19, 2, 2, skin); rect(22, 18, 4, 1, ink);
    oval(10, 39, 3, 4, skin); oval(38, 39, 3, 4, skin);
  });
  frame('student', 1056, () => {
    legs('#35495e'); rect(6, 27, 10, 17, '#c97747'); shape([[14, 26], [34, 26], [37, 44], [11, 44]], '#618fad');
    face(24, 17, 9); oval(24, 9, 11, 5, '#3e6c86'); rect(25, 9, 15, 3, '#3e6c86');
  });
  frame('grandma', 1104, () => {
    oval(24, 52, 12, 2, ink); shape([[18, 26], [30, 26], [42, 51], [6, 51]], '#a76c80');
    oval(24, 17, 12, 13, '#d78473'); oval(24, 5, 4, 4, '#d78473'); face(24, 19, 8);
    rect(14, 35, 20, 3, '#e9c6ad');
  });
  frame('office', 1460, () => {
    legs('#394b50'); shape([[15, 26], [33, 26], [37, 44], [11, 44]], '#667b79');
    shape([[18, 27], [30, 27], [24, 40]], '#f5efdf'); shape([[23, 29], [26, 29], [25, 38], [23, 38]], '#bd6554');
    face(24, 17, 9); oval(24, 9, 10, 4, '#58443a'); rect(36, 36, 10, 9, '#9b6b45'); rect(38, 33, 6, 3, '#674b39');
  });
  frame('couple', 1508, () => {
    rect(6, 44, 6, 9, ink); rect(16, 44, 6, 9, ink); rect(29, 46, 5, 7, ink); rect(38, 46, 5, 7, ink);
    shape([[4, 27], [21, 27], [23, 46], [3, 46]], '#629c89'); face(13, 18, 8); oval(13, 10, 9, 4, '#51403a');
    shape([[31, 28], [40, 28], [47, 49], [24, 49]], '#ce8996'); oval(36, 19, 10, 11, '#a75e3e'); face(36, 20, 7);
  });
  frame('gourmet', 1556, () => {
    legs('#3e4941'); oval(24, 37, 17, 13, '#718e65'); rect(23, 28, 2, 17, '#e6c976');
    face(24, 21, 8); oval(24, 24, 6, 1.5, '#6b4936'); rect(16, 1, 16, 12, '#393b37'); rect(12, 11, 24, 3, '#393b37'); rect(16, 8, 16, 3, '#bd6554');
  });
  // A laptop under the arm, headphones round a mustard hoodie.
  frame('freelancer', 960, () => {
    legs('#4b4f5c'); shape([[13, 26], [35, 26], [38, 45], [10, 45]], '#c99a3b');
    face(24, 17, 9); oval(24, 9, 10, 5, '#2f2a28'); rect(13, 10, 3, 11, '#2f7d8a'); rect(32, 10, 3, 11, '#2f7d8a'); rect(14, 7, 20, 2, '#2f7d8a');
    rect(11, 32, 26, 13, '#8f9aa3'); rect(13, 34, 22, 9, '#b9c3cb'); oval(24, 38, 2, 2, '#f5efdf');
    oval(11, 40, 3, 4, skin); oval(37, 40, 3, 4, skin);
  }, 400);
  // The neighbour who is a regular: a flat cap, a red scarf and a rolled newspaper.
  frame('regular', 1008, () => {
    legs('#574a3f'); shape([[13, 26], [35, 26], [38, 46], [10, 46]], '#3f6b5a');
    face(24, 18, 9); oval(24, 23, 6, 2, '#c9c6bf'); oval(24, 10, 11, 4, '#8a6a4a'); rect(25, 10, 13, 3, '#6f5339');
    shape([[15, 26], [33, 26], [30, 31], [18, 31]], '#c2453a'); rect(27, 30, 5, 12, '#c2453a');
    rect(36, 33, 6, 13, '#f1ead8'); rect(37, 36, 4, 1, ink); rect(37, 39, 4, 1, ink);
    oval(9, 39, 3, 4, skin); oval(38, 41, 3, 4, skin);
  }, 400);
  // The critic: a long dark coat, round glasses and an open notebook with a pen.
  frame('critic', 1200, () => {
    legs('#2b2730'); shape([[14, 26], [34, 26], [39, 48], [9, 48]], '#4b3a5c');
    shape([[20, 27], [28, 27], [24, 38]], '#f5efdf'); shape([[22, 27], [26, 27], [24, 31]], '#b0392f');
    face(24, 17, 9); oval(24, 8, 10, 4, '#b9b4ad'); oval(21, 17, 3, 3, ink); oval(27, 17, 3, 3, ink); oval(21, 17, 2, 2, skin); oval(27, 17, 2, 2, skin);
    oval(21, 17, 1, 1, ink); oval(27, 17, 1, 1, ink); rect(23, 16, 2, 1, ink);
    rect(28, 33, 12, 10, '#f5efdf'); rect(30, 36, 8, 1, ink); rect(30, 39, 8, 1, ink); rect(38, 28, 2, 9, '#d9a441');
    oval(10, 39, 3, 4, skin); oval(39, 41, 3, 4, skin);
  }, 400);
  // Пані Оксана: a braid wound round the head, a long blue skirt, a green cardigan and a basket with bread.
  frame('oksana', 1248, () => {
    oval(19, 52, 6, 2, ink); oval(29, 52, 6, 2, ink); shape([[15, 36], [33, 36], [37, 51], [11, 51]], '#46688c');
    shape([[14, 26], [34, 26], [36, 42], [12, 42]], '#5f8f62'); shape([[20, 26], [28, 26], [24, 34]], '#f5efdf');
    oval(24, 17, 12, 12, '#a9652f'); face(24, 19, 8);
    for (const [x, y] of [[14, 13], [18, 9], [24, 7], [30, 9], [34, 13]] as const) oval(x, y, 4, 3.5, '#c98a45');
    oval(10, 37, 3, 4, skin); oval(37, 38, 3, 4, skin);
    oval(39, 39, 6, 4, '#d99a4e'); rect(32, 40, 14, 9, '#8a5a2b'); rect(33, 43, 12, 1, '#d7a778'); rect(33, 46, 12, 1, '#d7a778');
  }, 400);
  // Пан Тарас, a guest and not the helper of that name: grey, a long moustache, an embroidered shirt and a stick.
  frame('taras', 1296, () => {
    legs('#5a4636'); shape([[13, 26], [35, 26], [37, 44], [11, 44]], '#fbf8ee');
    rect(21, 27, 6, 14, '#b0392f'); for (const y of [29, 33, 37]) rect(23, y, 2, 2, '#fbf8ee');
    rect(13, 42, 22, 3, '#b0392f');
    oval(24, 17, 10, 10, skin); oval(15, 18, 3, 5, '#a9a7a2'); oval(33, 18, 3, 5, '#a9a7a2'); face(24, 17, 8);
    shape([[24, 20], [17, 21], [14, 29], [19, 24], [24, 23], [29, 24], [34, 29], [31, 21]], '#a9a7a2');
    rect(40, 34, 2, 19, '#6b4a2f'); rect(36, 33, 6, 2, '#6b4a2f');
    oval(10, 39, 3, 4, skin); oval(40, 37, 3, 4, skin);
  }, 400);
  // The hired cook: younger than Лев, in a dark jacket and a flat white cap.
  frame('cook', 1056, () => {
    legs('#3b3f46'); shape([[13, 27], [35, 27], [38, 44], [10, 44]], '#2f3b44');
    rect(18, 30, 3, 3, '#fffaf0'); rect(27, 30, 3, 3, '#fffaf0'); rect(18, 36, 3, 3, '#fffaf0'); rect(27, 36, 3, 3, '#fffaf0');
    face(24, 18, 9); oval(24, 22, 6, 2, '#5a3b28'); oval(24, 10, 11, 4, '#fffaf0'); rect(16, 9, 16, 4, '#fffaf0');
    oval(9, 39, 3, 4, skin); oval(39, 39, 3, 4, skin);
  }, 400);
  frame('waiter', 1104, () => {
    legs('#423b50'); shape([[13, 27], [35, 27], [38, 44], [10, 44]], '#865b72');
    rect(17, 30, 14, 18, '#f6ecdc'); oval(24, 15, 11, 11, '#50372f'); face(24, 18, 8);
    oval(9, 39, 3, 4, skin); oval(39, 39, 3, 4, skin);
  }, 400);
  frame('assistant', 1152, () => {
    legs('#454a54'); shape([[13, 27], [35, 27], [38, 44], [10, 44]], '#d3905d');
    rect(17, 30, 14, 18, '#f5edda'); oval(24, 14, 11, 11, '#593d30'); face(24, 18, 8);
    oval(24, 9, 11, 3, '#e9ded0'); oval(9, 39, 3, 4, skin); oval(39, 39, 3, 4, skin);
  }, 400);
  frame('helper', 1700, () => {
    legs('#27384f'); shape([[13, 27], [35, 27], [39, 44], [9, 44]], '#4f6d8f');
    rect(16, 30, 16, 19, '#e8e4d6'); rect(18, 26, 3, 5, '#e8e4d6'); rect(27, 26, 3, 5, '#e8e4d6');
    face(24, 17, 9); oval(24, 9, 10, 5, '#2f7d4f'); rect(8, 9, 15, 3, '#2f7d4f');
    oval(8, 39, 3, 4, skin); oval(40, 39, 3, 4, skin);
  });
}
