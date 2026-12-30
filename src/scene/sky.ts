// The light and weather outside (T61): the hour's tint, what is lit from 17:00, rain and frost. Pure numbers;
// art.ts draws them under the room, so signs, faces and the HUD keep their colours. No Phaser import.

/** The minute of the day, null once the day is over, and the id of the day's weather. */
export type Sky = { minute: number | null; weather: string };
export type Light = {
  /** What the outside is multiplied by, 0xffffff for as it was rendered. */
  tint: number;
  /** The pale wash of a frosty day, over the outside, as its strength. */
  veil: number;
  /** How strong the glow round the lamps and windows is, 0 while they are dark. */
  glow: number;
  rain: boolean;
  frost: boolean;
};

export const LIT_FROM = 17 * 60;
/** Before this hour it is still the night of the day before: a late shift ends past midnight. */
const DAWN = 8 * 60;
/** The colour of the light by the minute; between two of them it changes evenly. */
const HOURS: readonly (readonly [number, number])[] = [
  [8 * 60 + 30, 0xffdcc0], [11 * 60, 0xffffff], [15 * 60 + 30, 0xffffff], [17 * 60, 0xf2c7a2], [18 * 60 + 30, 0xa89bbd], [20 * 60, 0x7c83b0],
];
const NIGHT = HOURS.at(-1)![1];
/** Under rain clouds all is greyer and bluer. */
const RAIN = 0xbac6d6;
const FROST_VEIL = 0.24;

const channels = (color: number) => [color >> 16 & 255, color >> 8 & 255, color & 255] as const;
const join = (red: number, green: number, blue: number) => (Math.round(red) << 16) | (Math.round(green) << 8) | Math.round(blue);

/**
 * WebKit Canvas spends several milliseconds on a multiply each draw. A plain wash matches it at
 * the average colour of the lane around the room. Keep the darkest channel exact everywhere and
 * mix the others back in proportion to the difference. Shadows soften and highlights lose contrast.
 */
export function laneWash(tint: number) {
  const [red, green, blue] = channels(tint);
  const low = Math.min(red, green, blue);
  if (low === 255) return { color: 0, alpha: 0 };
  const share = (channel: number) => (channel - low) / (255 - low);
  return {
    color: join(135 * share(red), 136 * share(green), 111 * share(blue)),
    alpha: (255 - low) / 255,
  };
}

function hourTint(minute: number): number {
  if (minute < DAWN) return NIGHT;
  const next = HOURS.findIndex(([at]) => at > minute);
  if (next === -1) return NIGHT;
  if (next === 0) return HOURS[0]![1];
  const [from, before] = HOURS[next - 1]!, [to, after] = HOURS[next]!;
  const share = (minute - from) / (to - from), a = channels(before), b = channels(after);
  return join(a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share);
}

export function lightOf({ minute: now, weather }: Sky): Light {
  const minute = now ?? 20 * 60, rain = weather === 'rain', frost = weather === 'frost';
  let tint = hourTint(minute);
  if (rain) {
    const a = channels(tint), b = channels(RAIN);
    tint = join(a[0] * b[0] / 255, a[1] * b[1] / 255, a[2] * b[2] / 255);
  }
  const lit = minute >= LIT_FROM || minute < DAWN;
  // The glow grows as the evening darkens.
  const dusk = minute < DAWN ? 1 : Math.min(1, (minute - LIT_FROM) / 90);
  return { tint, veil: frost ? FROST_VEIL : 0, glow: lit ? 0.45 + 0.5 * dusk : 0, rain, frost };
}

/**
 * The pale edges of a frosty day, as lines in units of the world: roof ridges, eaves and gables, the banks of
 * the stream, the kerb and the rails of the bridge, only where a ray of the camera reaches them in the scene of
 * art/lane.py. A roof, bank or bridge that moves there has to move here too.
 */
export const FROST_EDGES: readonly (readonly [number, number, number, number])[] = [
  [548, -90, 703, -12], [468, 10, 593, 73], [701, -1, 648, 63], [708, -16, 792, 26], [850, 55, 892, 76], [657, 99, 811, 176],
  [892, 79, 812, 177], [924, 60, 1034, 115], [844, 160, 954, 215], [1035, 118, 954, 215], [103, -144, 274, -58], [23, -44, 194, 42],
  [275, -55, 194, 42], [-173, -49, 45, 60], [-254, 51, -71, 142], [-58, 149, -35, 160], [46, 63, -35, 160],
  [1131, 239, 1333, 341], [1105, 367, 1253, 441], [1079, 228, 909, 313], [893, 321, 881, 327], [807, 364, 420, 557],
  [669, 545, 532, 613], [830, 405, 727, 457], [667, 487, 580, 530], [561, 540, 468, 586],
  [860, 304, 888, 308], [888, 308, 916, 318], [916, 318, 944, 334], [944, 334, 966, 351],
  [805, 331, 842, 339], [842, 339, 870, 350], [870, 350, 898, 369], [898, 369, 925, 392],
];
