import { DEV_SHIFT_HOURS, type DevShift } from '../core/shift';

declare const __HARNESS__: boolean;
declare const __BUILD_COMMIT__: string;

type ScreenRect = { left: number; top: number; right: number; bottom: number };

declare global {
  const __HARNESS__: boolean;
  interface Window {
    /** Set by a browser test before the game opens: the chance behind the lane's rare visitors. */
    streetRandom?: () => number;
    __bistro?: BistroHarness;
  }
  interface BistroHarness {
    touch?: (cell?: import('../content/layout').Cell) => {
      pick: (x: number, y: number) => string | undefined;
      rawPick: (x: number, y: number) => string | undefined;
      hud: ScreenRect[];
      places: { id: string; box: ScreenRect }[];
    };
    /** The name over the place the active hero has just reached. */
    placeName?: () => { id: string; text: string; alpha: number; box: ScreenRect } | null;
    /** All the words drawn in the room. */
    words?: () => string[];
    commit: string; mode: string; renderer: 'webgl' | 'canvas' | null; games: number; selected: string | null; tapped?: string | null; actorCount: number; passLayers?: () => { dish: number; pick: number; mira: number } | null; session?: () => ReturnType<import('./session').Session['snapshot']>; state?: () => import('../core/state').GameState; targetPoint?: (id: string) => { x: number; y: number } | null; picturePoint?: (id: string) => { x: number; y: number } | null; targetRect?: (id: string) => { left: number; top: number; right: number; bottom: number } | null; camera?: () => { x: number; y: number; zoom: number; framing: string; settled: boolean }; setCamera?: (zoom: number, x: number, y: number) => void; perf?: () => import('../platform/perf').PerfSummary; loopCounts?: () => { draws: number; callbacks: number }; advanceFrames?: (count: number) => void; heroes?: () => ReturnType<import('./session').Session['heroes']>; figureSize?: (id: string) => { height: number; head: number } | null; spriteFrame?: (id: string) => string | null; spriteClip?: (id: string) => string | null; spriteFlip?: (id: string) => boolean | null; /** The stress scene's figures and where their feet belong. */ stress?: () => { id: string; person: string; live: boolean; at: { x: number; y: number } }[]; spritePosition?: (id: string) => { x: number; y: number } | null; bodyWidth?: (frame: string) => number; passOutline?: (dishId: string, place: number) => { x: number; y: number }[]; staff?: () => { id: string; says: string }[]; containers?: () => string[]; signs?: () => { name: ScreenRect; board: ScreenRect | null; automatic: ScreenRect | null; obstacles: Record<string, ScreenRect>; lines: string[]; strikes: ScreenRect[]; lineBoxes: ScreenRect[]; boxes: ScreenRect[] }; ware?: () => { shown: Record<string, string> }; food?: () => { at: string; frame: string }[]; doorSign?: () => string | null; doorSignRect?: () => ScreenRect | null; rooms?: () => string[]; textureBytes?: () => Record<string, number>; paintTextures?: Record<string, number>; lane?: () => boolean; /** The light and weather drawn over the lane. */ sky?: () => { tint: number | null; frost: boolean; lit: number; drops: number } | null; /** What moves on the lane. */ street?: () => { id: string; area: ScreenRect; /** Where its clock stands. */ pose: string; /** Whether any of what is drawn of it is on the screen. */ inView: boolean; /** The places and marks what is drawn of it lies under. */ under: string[] }[]; /** Whether the lane is shown as laid out for a resting camera. */ laneRests?: () => boolean; terrace?: () => string | null; terraceSign?: () => string | null; nameSign?: () => string; /** The frame of the door's leaf. */ door?: () => string; decorProp?: (id: string) => { sheet: string; frame: string; x: number; y: number; /** What is opaque, in the world. */ box: ScreenRect } | null; hallDecor?: () => { floor: string; wall: string; pieces: string[] }; brokenSign?: () => string | null; roomSignals?: () => { patienceFront: boolean; shown: string[]; boxes: Record<string, ScreenRect>; clear: Record<string, ScreenRect>; figures: Record<string, ScreenRect> }; marks?: () => { key: string; text: string; dish: string | null }[];
  }
}

/** Harness games are repeatable: seed 0, or the one in `?seed=`. */
export function harnessSeed(search: string): number {
  const seed = Number(new URLSearchParams(search).get('seed'));
  return Number.isInteger(seed) && seed >= 0 && seed <= 0xffff_ffff ? seed : 0;
}

/** The short day asked for with `?shift=1|2`. Only the dev server and the test build listen. */
export function devShiftOption(search: string): DevShift | null {
  if (!(__HARNESS__ || import.meta.env.DEV)) return null;
  const asked = new URLSearchParams(search).get('shift');
  return DEV_SHIFT_HOURS.find(hours => String(hours) === asked) ?? null;
}

if (__HARNESS__) {
  window.__bistro = { commit: __BUILD_COMMIT__, mode: import.meta.env.MODE, renderer: null, games: 0, selected: null, actorCount: 0 };
}
