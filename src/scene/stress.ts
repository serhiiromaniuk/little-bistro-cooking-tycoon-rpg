// The harness's stress scene (RL acceptance 4): four staff and sixteen guest looks play every clip they have
// beside the two real heroes. It is driven by game time, so it pauses with the game. No Phaser import.
import type { Cell } from '../content/layout';
import { LOOK_LIMIT } from '../content/looks';
import { findDish, type WareKind } from '../content/dishes';
import type { SeatPose } from './motion';

/** Ticks on each part of a script. */
export const BEAT = 20;
/** Ticks for which one group of guests wears its looks. */
export const WAVE = 8 * BEAT;
/** The side of the square that a walk goes round, in cells. */
const SIDE = 0.8;

const STAFF = ['helper', 'waiter', 'cook', 'assistant'] as const;
/** Each wave takes the next six, wrapping around for the last two places. */
const LOOKS = [
  'student-1', 'grandma-1', 'office-1', 'couple-1', 'gourmet-1', 'freelancer-1', 'regular', 'oksana',
  'student-2', 'grandma-2', 'office-2', 'couple-2', 'gourmet-2', 'freelancer-2', 'critic', 'taras',
] as const;

/** Down the screen to the right and to the left, then up to the left and to the right: front and back, both mirrored. */
const WALKS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
type Part = number | 'idle' | 'sit' | 'eat' | 'pleased' | { operationId: string };
const walks: Part[] = [0, 1, 2, 3];
const work = (...ids: string[]): Part[] => [...walks, 'idle', ...ids.map(operationId => ({ operationId }))];
const scripts: Record<typeof STAFF[number], Part[]> = {
  helper: work('clear', 'wash'),
  waiter: work('order', 'pickup'),
  cook: work('chop', 'mix', 'gather', 'pour'),
  assistant: work('chop', 'wash', 'pickup'),
};
const guestScript: Part[] = [...walks, 'idle', 'sit', 'eat', 'pleased'];

export interface StressFigure {
  id: string;
  /** A staff sheet or a guest look. */
  person: string;
  staff: boolean;
  /** Whether it asks for its own sheet now; else it stands, as under a full cache. */
  live: boolean;
  foot: Cell;
  step: { dx: number; dy: number; distance: number } | null;
  seat: SeatPose | null;
  work: { operationId: string; age: number } | null;
  /** Which side its work or chair is on. */
  left: boolean;
  task: null;
  /** Food in a worker's hands. */
  carrying: { dishId: string; stepsDone: number } | null;
  /** The dirty ware of the helper's tub. */
  load: WareKind[];
  /** A guest's own plate on the way to the rack. */
  returning: WareKind | null;
}

/** Five in a row and four rows over the hall, each at the far corner of its square. */
const home = (index: number): Cell => ({ x: 6.2 + (index % 5) * 1.1, y: 0.5 + Math.floor(index / 5) * 1.9 });

/** Everybody at this game time, in ticks and their fraction. */
export function stressCast(time: number): StressFigure[] {
  const wave = Math.floor(time / WAVE) % Math.ceil(LOOKS.length / LOOK_LIMIT);
  const first = wave * LOOK_LIMIT;
  const salad = { dishId: 'salad', stepsDone: findDish('salad')!.steps.length };
  return [...STAFF, ...LOOKS].map((person, index) => {
    const staff = index < STAFF.length;
    const script = staff ? scripts[person as typeof STAFF[number]] : guestScript;
    const beats = Math.floor(time / BEAT) + index, part = script[beats % script.length]!;
    const share = time / BEAT % 1, age = Math.floor(time % BEAT);
    // Every other time round, the walks are with something in hand.
    const laden = typeof part === 'number' && Math.floor(beats / script.length) % 2 === 1;
    const at = home(index), left = index % 2 === 0;
    let foot = at, step: StressFigure['step'] = null;
    if (typeof part === 'number') {
      const [dx, dy] = WALKS[part]!;
      // Where the walks before this one have left them.
      const from = WALKS.slice(0, part).reduce((cell, [x, y]) => ({ x: cell.x + x * SIDE, y: cell.y + y * SIDE }), at);
      foot = { x: from.x + dx * SIDE * share, y: from.y + dy * SIDE * share };
      step = { dx, dy, distance: SIDE * share };
    }
    return {
      id: `stress-${index}`, person, staff,
      live: staff || (index - STAFF.length - first + LOOKS.length) % LOOKS.length < LOOK_LIMIT,
      foot, step, left,
      seat: part === 'sit' || part === 'eat' || part === 'pleased' ? { clip: part, left } : null,
      work: typeof part === 'object' ? { operationId: part.operationId, age } : null,
      task: null,
      carrying: laden && staff && person !== 'helper' ? salad : null,
      load: laden && person === 'helper' ? ['plate'] : [],
      returning: laden && !staff ? 'plate' : null,
    };
  });
}
