// The comic strips and their pictures (GDD §11 «Comic and explanations», TR §3.3 «T37 comic»). The pictures are
// original inline SVG, without ids, so any number of them can share a page.
// Node may run content files directly, so keep this one free of runtime imports.

export interface Panel {
  /** A whole `<svg>`, drawn on a 320×224 sheet. */
  picture: string;
  text: string;
}

export interface Strip {
  /** Saved in `story.learned` once closed, so never renamed. */
  id: 'intro' | 'first-evening' | 'first-helper' | 'first-dish' | 'first-week' | 'first-month';
  /** What the pause screen calls it. */
  title: string;
  panels: readonly Panel[];
}

const INK = '#3e3028';
const SKIN = '#f1cda6';
const CREAM = '#fffaf0';
const BROWN = '#855038';
const WOOD = '#b98a5e';
const GOLD = '#ffdf71';

type Point = readonly [number, number];

const sheet = (...parts: string[]) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 224">${parts.join('')}</svg>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 0, line = true) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${line ? ` stroke="${INK}" stroke-width="1.5"` : ''}/>`;
const circle = (x: number, y: number, r: number, fill: string, line = true) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${line ? ` stroke="${INK}" stroke-width="1.5"` : ''}/>`;
const shape = (d: string, fill: string, line = true) => `<path d="${d}" fill="${fill}"${line ? ` stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"` : ''}/>`;
const stroke = (d: string, color: string = INK, width = 1.5) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const label = (x: number, y: number, text: string, size: number, color: string = INK) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="${size}" fill="${color}">${text}</text>`;
/** Moves and sizes a drawing made around its own foot point. */
const at = (x: number, y: number, size: number, ...parts: string[]) => `<g transform="translate(${x} ${y}) scale(${size})"><ellipse cx="0" cy="0" rx="28" ry="5" fill="#443d38" opacity=".18"/>${parts.join('')}</g>`;

/** A sleeve from the shoulder to a hand, outlined so it reads against the body. */
const arm = (shoulder: Point, [x, y]: Point, color: string) => {
  const d = `M${shoulder[0]} ${shoulder[1]}Q${(shoulder[0] + x) / 2 + (x < 0 ? -9 : 9)} ${(shoulder[1] + y) / 2 + 5} ${x} ${y}`;
  return stroke(d, INK, 11) + stroke(d, color, 8) + circle(x, y, 5, SKIN);
};
const eyes = (y: number) => circle(-6.5, y, 1.8, INK, false) + circle(6.5, y, 1.8, INK, false);
const legs = (color: string) => rect(-15, -28, 12, 26, color) + rect(3, -28, 12, 26, color) + rect(-19, -6, 17, 6, INK, 3) + rect(2, -6, 17, 6, INK, 3);

// Hands are measured from the foot point; a figure is about 120 tall before sizing.
/** The father: broad, a chef's jacket and cap, a red apron and a grey moustache. */
const lev = (x: number, y: number, size = 1, [left, right]: [Point, Point] = [[-30, -36], [30, -36]]) => at(x, y, size,
  legs('#4a545c'),
  shape('M-27 -24Q-31 -70 -13 -74L13 -74Q31 -70 27 -24Z', CREAM),
  shape('M-17 -52H17L19 -22H-19Z', '#c2553f'),
  stroke('M-9 -73L0 -60L9 -73'),
  circle(0, -90, 19, SKIN),
  circle(-18, -91, 6, '#d9d9d4') + circle(18, -91, 6, '#d9d9d4'),
  circle(-9, -116, 8, CREAM) + circle(9, -116, 8, CREAM) + circle(0, -119, 9, CREAM),
  rect(-13, -115, 26, 10, CREAM, 2),
  stroke('M-11 -98q4 -3 8 0M3 -98q4 -3 8 0', '#8d8d86', 2.5),
  eyes(-92),
  circle(0, -86, 3.5, '#e8b48c'),
  shape('M0 -83Q-7 -86 -13 -79Q-6 -76 0 -81Q6 -76 13 -79Q7 -86 0 -83Z', '#d9d9d4'),
  stroke('M-5 -74q5 3 10 0'),
  arm([-20, -64], left, CREAM), arm([20, -64], right, CREAM));

/** The daughter: a green blouse, a bun with a pencil in it and round glasses. */
const mira = (x: number, y: number, size = 1, [left, right]: [Point, Point] = [[-25, -34], [25, -34]]) => at(x, y, size,
  legs('#35495e'),
  shape('M-19 -26Q-22 -68 -9 -71L9 -71Q22 -68 19 -26Z', '#4f8a73'),
  shape('M-14 -44H14L15 -26H-15Z', '#efc997'),
  circle(0, -88, 20, '#6b3f28'),
  circle(6, -111, 9, '#6b3f28'),
  stroke('M-5 -117L20 -105', GOLD, 3),
  circle(0, -84, 16, SKIN),
  shape('M-17 -87Q-14 -104 2 -103Q16 -101 17 -87Q6 -96 -2 -96Q-8 -89 -17 -87Z', '#6b3f28'),
  eyes(-84),
  stroke('M-12 -84a5.500 5.500 0 1 0 11 0a5.500 5.500 0 1 0 -11 0M1 -84a5.500 5.500 0 1 0 11 0a5.500 5.500 0 1 0 -11 0M-1 -84h2'),
  stroke('M-5 -74q5 4 10 0'),
  arm([-15, -62], left, '#4f8a73'), arm([15, -62], right, '#4f8a73'));

/** The helper as the room shows him: a green cap, a blue shirt and a long apron. */
const taras = (x: number, y: number, size = 1, [left, right]: [Point, Point] = [[-27, -34], [27, -34]]) => at(x, y, size,
  legs('#27384f'),
  shape('M-21 -26Q-24 -69 -10 -72L10 -72Q24 -69 21 -26Z', '#4f6d8f'),
  stroke('M-10 -70L-9 -56M10 -70L9 -56', '#e8e4d6', 4),
  rect(-14, -57, 28, 41, '#e8e4d6', 3),
  circle(0, -88, 17, SKIN),
  shape('M-18 -94Q-17 -113 2 -112Q18 -110 18 -94Z', '#2f7d4f'),
  rect(-28, -97, 20, 6, '#2f7d4f', 3),
  eyes(-86),
  stroke('M-7 -79q7 6 14 0'),
  arm([-16, -63], left, '#4f6d8f'), arm([16, -63], right, '#4f6d8f'));

// Furniture and props.
const room = (wall: string, floor: string) => rect(0, 0, 320, 224, wall, 0, false)
  + rect(0, 145, 320, 25, '#a8c1a2', 0, false)
  + stroke('M0 148H320M0 165H320', '#78977e', 2)
  + rect(0, 170, 320, 54, floor, 0, false)
  + rect(0, 168, 320, 5, BROWN, 0, false)
  + stroke('M0 197H320M70 173L50 197M160 173V197M250 173L270 197M25 197L5 224M115 197L105 224M205 197L215 224M295 197L315 224', '#8a6a4d', 1)
  + stroke('M8 182h28M95 187h32M210 182h24M45 210h35M240 211h35', '#a7825f', 1);
const windowAt = (x: number, y: number, sky: string, night = false) =>
  rect(x, y, 72, 64, sky, 3) + (night ? circle(x + 50, y + 18, 9, '#f4f0d8', false) + circle(x + 55, y + 15, 8, sky, false) + circle(x + 18, y + 14, 1.5, CREAM, false) + circle(x + 28, y + 42, 1.5, CREAM, false) : circle(x + 52, y + 18, 9, GOLD, false))
  + stroke(`M${x + 36} ${y}v64M${x} ${y + 32}h72`, BROWN, 3) + rect(x - 4, y + 64, 80, 6, WOOD, 2);
const table = (x: number, y: number, w = 60) => rect(x + w / 2 - 4, y, 8, 44, BROWN) + rect(x + w / 2 - 18, y + 40, 36, 6, BROWN, 2) + rect(x, y - 6, w, 9, WOOD, 3);
const cup = (x: number, y: number) => stroke(`M${x - 4} ${y - 14}q-5 -6 0 -11q4 -5 0 -10M${x + 4} ${y - 14}q-5 -6 0 -11`, CREAM, 2.5)
  + stroke(`M${x + 8} ${y - 7}q8 0 6 5q-2 3 -7 2`, INK, 2.5) + shape(`M${x - 9} ${y - 10}H${x + 9}L${x + 6} ${y + 2}H${x - 6}Z`, CREAM);
const teapot = (x: number, y: number) => shape(`M${x + 11} ${y - 10}L${x + 24} ${y - 19}L${x + 17} ${y - 3}Z`, '#6fa3b8') + stroke(`M${x - 12} ${y - 14}q-13 4 0 12`, INK, 3)
  + shape(`M${x - 13} ${y}Q${x - 18} ${y - 22} ${x} ${y - 22}Q${x + 18} ${y - 22} ${x + 13} ${y}Z`, '#6fa3b8') + circle(x, y - 25, 3.5, GOLD);
const pot = (x: number, y: number) => stroke(`M${x - 8} ${y - 29}q-7 -8 0 -15M${x + 8} ${y - 29}q-7 -8 0 -15`, CREAM, 3) + rect(x - 24, y - 16, 8, 5, '#6d7a80', 2) + rect(x + 16, y - 16, 8, 5, '#6d7a80', 2)
  + rect(x - 18, y - 20, 36, 20, '#9aa7ad', 4) + rect(x - 20, y - 25, 40, 6, '#c3ccd0', 3) + circle(x, y - 27, 3, INK);
const stove = (x: number, y: number) => rect(x, y, 58, 50, '#6d7a80', 4) + rect(x + 8, y + 16, 42, 26, '#29343a', 3) + circle(x + 15, y + 8, 3, GOLD) + circle(x + 43, y + 8, 3, GOLD);
const chair = (x: number, y: number) => stroke(`M${x} ${y - 46}V${y}M${x + 24} ${y - 22}V${y}M${x} ${y - 22}H${x + 24}`, BROWN, 5) + rect(x - 3, y - 48, 7, 18, WOOD, 2);
const sign = (x: number, y: number, w: number, text: string, size = 13) => rect(x - w / 2, y - size - 3, w, size + 11, CREAM, 4) + label(x, y + 1, text, size, BROWN);
/** A sheet of paper with ruled lines, the top left corner at the point. */
const paper = (x: number, y: number, w: number, h: number) => rect(x, y, w, h, CREAM, 3)
  + stroke(Array.from({ length: Math.floor((h - 10) / 8) }, (_, i) => `M${x + 6} ${y + 10 + i * 8}h${w - 12}`).join(''), '#8d9a98', 2);
const plates = (x: number, y: number, count: number) => Array.from({ length: count }, (_, i) => rect(x - 17, y - 6 - i * 6, 34, 6, CREAM, 3)).join('');
/** The front of the bistro: an awning, two windows and a door. */
const front = (lit: boolean) => {
  const glass = lit ? GOLD : '#b9cbd1';
  return rect(56, 44, 208, 136, '#e6d3b3') + rect(48, 36, 224, 14, BROWN, 3)
    + rect(72, 98, 60, 54, glass, 3) + rect(188, 98, 60, 54, glass, 3) + stroke('M102 98v54M218 98v54', BROWN, 3)
    + rect(142, 100, 36, 80, BROWN, 3) + rect(148, 108, 24, 30, glass, 2) + circle(170, 146, 2.5, GOLD)
    + Array.from({ length: 8 }, (_, i) => shape(`M${56 + i * 26} 74h26v14q-13 12 -26 0Z`, i % 2 ? CREAM : '#c2553f')).join('');
};

export const strips: readonly Strip[] = [
  { id: 'intro', title: 'Як усе почалося', panels: [
    { text: 'Лев довго був шефом, а тоді пішов на пенсію: чай, тиша, крісло. Тиша йому набридла приблизно у вівторок.',
      picture: sheet(room('#e9d5b0', '#c9a47c'), windowAt(28, 32, '#bfe0ee'),
        rect(218, 40, 56, 44, CREAM, 3), circle(246, 64, 11, CREAM), rect(236, 68, 20, 10, CREAM, 2),
        rect(96, 88, 108, 104, '#85a68d', 22), lev(150, 196, 1, [[-34, -46], [36, -52]]), rect(84, 152, 24, 46, '#648b75', 10), rect(194, 152, 24, 46, '#648b75', 10),
        cup(188, 141), table(234, 166, 70), teapot(268, 160)) },
    { text: 'Донька Міра вже все порахувала: район затишний, приміщення вільне. «Тату, тут буде наше маленьке бістро».',
      picture: sheet(room('#dce8d2', '#c9a47c'), front(false), sign(160, 66, 84, 'ВІЛЬНО'),
        lev(38, 212, 0.95, [[-30, -36], [30, -58]]), cup(70, 155),
        mira(272, 212, 0.95, [[-36, -76], [22, -44]]), paper(280, 154, 26, 34)) },
    { text: 'Домовилися майже без суперечок. Леву — кухня, бо плита любить досвід. Мірі — зал, бо гості й цифри люблять порядок.',
      picture: sheet(room('#e9d5b0', '#c1b5a5'), rect(0, 0, 148, 170, '#c4ccc6', 0, false), rect(0, 170, 148, 54, '#aeb3ab', 0, false),
        stroke('M0 40H148M0 80H148M24 0V80M72 0V80M120 0V80', '#9aa39d', 1), stove(16, 128), pot(45, 128),
        lev(108, 206, 1, [[-42, -58], [30, -40]]), rect(148, 0, 14, 224, BROWN), rect(140, 112, 30, 8, WOOD, 3),
        sign(74, 30, 76, 'КУХНЯ'), sign(240, 30, 66, 'ЗАЛ'),
        mira(206, 206, 1, [[-26, -36], [34, -62]]), rect(226, 140, 42, 5, '#9aa7ad', 2), cup(247, 136),
        table(246, 172, 62)) },
    { text: '900 ₴ — заощадження Лева. Мають вистачити на продукти на наступні дні, 100 ₴ утримання щодня й першу покупку для залу.',
      picture: sheet(room('#e9d5b0', '#c9a47c'),
        rect(128, 26, 64, 10, BROWN, 3), rect(120, 36, 80, 80, '#d8eef2', 14),
        [[140, 102], [160, 104], [180, 101], [150, 92], [171, 91]].map(([x, y]) => circle(x!, y!, 10, GOLD)).join(''),
        sign(160, 66, 66, '900 ₴', 17),
        rect(14, 126, 92, 76, CREAM, 8), circle(46, 154, 10, '#d0342c'), circle(68, 152, 12, '#7fae4f'), shape('M34 162H86L78 182H42Z', WOOD), label(60, 197, 'продукти', 12),
        rect(114, 126, 92, 76, CREAM, 8), stroke('M136 141h48M136 151h48', '#8d9a98', 3), label(160, 177, '100 ₴', 18, BROWN), label(160, 197, 'щодня', 12),
        rect(214, 126, 92, 76, CREAM, 8), chair(248, 180), label(260, 197, 'покупка', 12),
        lev(58, 118, 0.72, [[-30, -36], [40, -60]]), mira(262, 118, 0.74, [[-38, -62], [25, -34]])) },
  ] },
  { id: 'first-evening', title: 'Перший вечір', panels: [
    { text: 'Перший день позаду. Лев каже, що ноги гудуть голосніше за чайник. Міра відповідає, що це ще не показник.',
      picture: sheet(room('#c6c8a8', '#b08b68'), windowAt(124, 28, '#3b4a6b', true), stroke('M58 0V34', INK, 2), shape('M40 52Q42 32 58 32Q74 32 76 52Z', GOLD),
        chair(60, 196), lev(96, 204, 0.98, [[-24, -40], [38, -50]]), cup(146, 153), table(128, 166, 74), teapot(184, 160),
        mira(250, 204, 1, [[-30, -52], [16, -48]]), paper(198, 132, 30, 38)) },
    { text: 'Ніч — для планів: докупити продукти, зазирнути в «Магазин». Лев наполягає, що перший пункт плану — чай.',
      picture: sheet(room('#a5b69f', '#ae896a'), windowAt(22, 26, '#232c47', true),
        rect(176, 22, 118, 96, CREAM, 4), label(235, 42, 'ПЛАН', 14, BROWN), label(235, 64, '1. Чай', 13), label(235, 84, '2. Продукти', 13), label(235, 104, '3. Покупки', 13),
        lev(76, 208, 1, [[-28, -40], [34, -56]]), cup(114, 148),
        mira(158, 208, 1, [[-28, -38], [44, -88]]),
        circle(264, 170, 11, '#d0342c'), circle(284, 166, 13, '#7fae4f'), circle(299, 173, 9, '#e8a13c'), rect(250, 174, 62, 34, WOOD, 4), stroke('M250 186h62M250 197h62', BROWN, 2)) },
  ] },
  { id: 'first-helper', title: 'Перший помічник', panels: [
    { text: 'Знайомтеся: Тарас. Прибирає столи й миє посуд і запевняє, що гори тарілок його не лякають. Перевіримо.',
      picture: sheet(room('#e9d5b0', '#c9a47c'), rect(122, 34, 76, 138, BROWN, 4), rect(130, 42, 60, 130, '#cfe3ea', 2), shape('M130 42L106 56V190L130 172Z', WOOD),
        taras(160, 204, 1.05, [[-28, -36], [34, -92]]),
        lev(54, 208, 0.95, [[-30, -36], [40, -58]]), mira(266, 208, 0.95, [[-40, -54], [25, -34]])) },
    { text: 'Зміна Тараса коштує 120 ₴. Він не готує, не подає й не бере грошей — Леву й Мірі роботи вистачить.',
      picture: sheet(room('#d4e2d0', '#c3a17d'), stroke('M0 40H320M0 80H320M40 0V80M100 0V80M160 0V80M220 0V80M280 0V80', '#9aa39d', 1),
        rect(20, 140, 190, 64, '#8d9a98', 4), rect(44, 134, 80, 14, '#c9e4ee', 5), stroke('M84 134v-30q0 -10 14 -8', '#6d7a80', 5),
        circle(54, 130, 6, CREAM), circle(66, 126, 8, CREAM), circle(114, 129, 6, CREAM), plates(178, 140, 8),
        taras(84, 204, 1, [[-22, -58], [26, -60]]), rect(44, 148, 80, 56, '#7b898f', 3), rect(94, 135, 30, 6, CREAM, 3),
        sign(260, 80, 88, '120 ₴', 20), label(260, 103, 'за зміну', 14),
        mira(262, 208, 0.9, [[-30, -48], [18, -46]]), paper(212, 150, 28, 36)) },
  ] },
  { id: 'first-dish', title: 'Перша сімейна страва', panels: [
    { text: 'Лев пробує заміну: страва знайома, а один продукт інший. Куштує раз, удруге — і вуса схвально ворушаться.',
      picture: sheet(room('#e9d5b0', '#c1b5a5'), windowAt(22, 30, '#232c47', true),
        rect(132, 26, 170, 58, CREAM, 6), circle(162, 55, 14, '#d0342c'), shape('M162 41q8 -9 14 -3q-6 8 -14 3Z', '#7fae4f'),
        stroke('M188 55H238M228 46l11 9l-11 9', BROWN, 4), shape('M256 66L268 42H290L280 66Z', GOLD), circle(270, 57, 2.5, WOOD, false),
        stove(196, 140), pot(225, 140),
        lev(108, 208, 1.05, [[-30, -36], [26, -84]]), stroke('M136 118L124 106', '#6d7a80', 4), circle(123, 105, 5, '#9aa7ad')) },
    { text: 'Міра відкриває сімейну книгу й пише назву. Тепер удалу знахідку не загублять між чеками.',
      picture: sheet(room('#dce8d2', '#c9a47c'), sign(160, 38, 148, 'СІМЕЙНА КНИГА'),
        mira(160, 190, 1.05, [[-34, -40], [26, -44]]),
        rect(70, 156, 180, 9, WOOD, 3), rect(152, 165, 16, 38, BROWN), rect(132, 200, 56, 7, BROWN, 3),
        paper(108, 122, 52, 34), paper(160, 122, 52, 34), stroke('M188 147L210 126', GOLD, 5), stroke('M188 147l-4 4', INK, 3),
        lev(48, 208, 0.9, [[-30, -36], [36, -52]]), cup(83, 160), circle(276, 148, 16, CREAM), circle(276, 148, 9, GOLD), rect(250, 160, 52, 6, WOOD, 2)) },
    { text: '«Пропоную в меню», — Міра стукає олівцем по дошці. Додати страву можна вночі у вкладці «Меню».',
      picture: sheet(room('#e9d5b0', '#c9a47c'),
        rect(96, 18, 128, 122, BROWN, 5), rect(104, 26, 112, 106, '#2f4a42', 3),
        label(160, 46, 'МЕНЮ', 15, CREAM), stroke('M118 62h66M118 78h54M118 94h72', '#8d9a98', 3),
        label(146, 120, '+ наша!', 16, GOLD),
        mira(252, 208, 1, [[-56, -104], [22, -44]]), stroke('M196 104L180 116', GOLD, 4),
        lev(62, 208, 1, [[-30, -36], [36, -52]]), cup(99, 156)) },
  ] },
  { id: 'first-week', title: 'Перший тиждень', panels: [
    { text: 'Тиждень! Таблиця Міри вже довша за меню, а Лев досі певен, що смак у стовпчик не запишеш.',
      picture: sheet(room('#e9d5b0', '#c9a47c'),
        rect(96, 20, 128, 72, CREAM, 6), rect(96, 20, 128, 18, '#c2553f', 6), label(160, 34, 'ТИЖДЕНЬ', 12, CREAM),
        Array.from({ length: 7 }, (_, i) => rect(102 + i * 17, 52, 14, 24, '#f4ead8', 3) + stroke(`M${105 + i * 17} 64l3 5l6 -10`, '#2f7d4f', 2.5)).join(''),
        lev(58, 208, 1, [[-30, -40], [36, -54]]), cup(100, 150), table(122, 160, 76),
        mira(246, 208, 1, [[-34, -60], [22, -44]]), paper(188, 112, 34, 98)) },
    { text: 'Більша команда чи сімейний рецепт? Обидва шляхи починаються в «Навичках», а далі — «Персонал» або «Лабораторія».',
      picture: sheet(room('#dce8d2', '#c9a47c'),
        rect(8, 8, 144, 108, CREAM, 6), label(80, 26, 'КОМАНДА', 13, BROWN),
        [[52, '#2f7d4f', '#4f6d8f'], [80, CREAM, '#c2553f']].map(([x, cap, shirt]) => shape(`M${Number(x) - 13} 70q0 -20 13 -20q13 0 13 20Z`, String(shirt)) + circle(Number(x), 45, 9, SKIN) + rect(Number(x) - 10, 33, 20, 8, String(cap), 3)).join(''),
        stroke('M102 55h18M111 46v18', BROWN, 4),
        label(80, 90, 'Навички →', 12), label(80, 107, 'Персонал', 13, BROWN),
        rect(168, 8, 144, 108, CREAM, 6), label(240, 26, 'РЕЦЕПТ', 13, BROWN),
        shape('M240 41Q225 32 208 38V70Q225 64 240 73Q255 64 272 70V38Q255 32 240 41Z', '#f4ead8'), stroke('M240 41V73M215 47l17 2M215 56l17 2M248 58l17 -2'),
        circle(256, 46, 6, '#d0342c'), shape('M256 40q7 -8 12 -3q-5 7 -12 3Z', '#7fae4f'),
        label(240, 90, 'Навички →', 12), label(240, 107, 'Лабораторія', 13, BROWN),
        rect(156, 138, 8, 68, BROWN), rect(136, 204, 48, 8, BROWN, 3), stroke('M112 138H208', BROWN, 5), circle(160, 138, 5, GOLD),
        stroke('M112 140L98 170M112 140L126 170M208 140L194 170M208 140L222 170'),
        rect(94, 170, 36, 7, WOOD, 3), rect(190, 170, 36, 7, WOOD, 3),
        circle(112, 162, 8, SKIN) + rect(102, 150, 20, 8, '#2f7d4f', 3), pot(208, 170),
        mira(48, 214, 0.74, [[-24, -34], [34, -92]]), lev(272, 214, 0.74, [[-34, -92], [30, -36]])) },
    { text: 'Це вже не пробний запуск, а ваша сімейна справа. Попереду нові страви й плани. Але спершу — чай.',
      picture: sheet(rect(0, 0, 320, 224, '#3b4a6b', 0, false), rect(0, 180, 320, 44, '#6f6a68', 0, false), stroke('M0 180H320'),
        circle(292, 26, 11, '#f4f0d8', false), circle(298, 22, 10, '#3b4a6b', false), [[20, 30], [40, 90], [300, 80], [280, 130], [24, 140]].map(([x, y]) => circle(x!, y!, 1.5, CREAM, false)).join(''),
        front(true), sign(160, 68, 176, 'Маленьке бістро', 16),
        lev(96, 214, 0.9, [[-30, -36], [36, -52]]), cup(133, 164), mira(228, 214, 0.9, [[-36, -52], [30, -92]])) },
  ] },
  { id: 'first-month', title: 'Перший місяць', panels: [
    { text: 'Місяць тому тут було тихо. Тепер двері бістро знають гостей за кроками, а Лев — за апетитом.',
      picture: sheet(room('#dce8d2', '#c9a47c'), front(true), lev(56, 210, 0.9), mira(264, 210, 0.9), sign(160, 62, 110, 'БІСТРО')) },
    { text: 'Міра зводить рахунки й вітає гостей. Лев готує: за плитою завжди є місце для ще однієї доброї ідеї.',
      picture: sheet(room('#e9d5b0', '#c9a47c'), stove(24, 142), pot(53, 142), lev(100, 208, 1), table(175, 168, 80), paper(195, 132, 35, 30), mira(265, 208, 1)) },
    { text: 'Увечері вони нарешті сідають за чай. Бістро стало місцем, куди хочеться повернутися — і завтра теж.',
      picture: sheet(room('#c6c8a8', '#b08b68'), windowAt(124, 28, '#3b4a6b', true), lev(92, 204, 1), mira(250, 204, 1), table(128, 166, 74), cup(146, 153), teapot(184, 160)) },
  ] },
];

export const findStrip = (id: string): Strip | undefined => strips.find(strip => strip.id === id);
