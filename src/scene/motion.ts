// Which picture of a person shows what they are doing (RL (c)). No Phaser import.
import type { Cell, LayoutEntry } from '../content/layout';
import type { Guest } from '../core/guests';

type Step = { dx: number; dy: number; distance: number };
type Pose = { frame: string; flip: boolean };
/** On a chair: what they play there, and whether it stands to the left of the table. */
export type SeatPose = { clip: ClipId; left: boolean };

/** A clip goes on by the distance walked, or by itself after so many game ticks (10 a second) on each frame. */
type Clip = { frames: number; ticks?: number; back?: true };
export const clips = {
  idle: { frames: 2, ticks: 4, back: true },
  walk: { frames: 8, back: true },
  carry: { frames: 8, back: true },
  sit: { frames: 2, ticks: 4 },
  eat: { frames: 4, ticks: 3 },
  pleased: { frames: 2, ticks: 3 },
  chop: { frames: 6, ticks: 1 },
  stir: { frames: 6, ticks: 2 },
  wash: { frames: 6, ticks: 1 },
  reach: { frames: 6, ticks: 1 },
  write: { frames: 6, ticks: 1 },
  clear: { frames: 6, ticks: 1 },
  talk: { frames: 6, ticks: 1 },
} as const satisfies Record<string, Clip>;
export type ClipId = keyof typeof clips;

/** The clips in each person's sheet, as in art/game.py. Whoever is not here has one standing picture. */
const guest = ['idle', 'walk', 'sit', 'eat', 'pleased'] as const;
export const cast: Readonly<Record<string, readonly ClipId[]>> = {
  mira: ['idle', 'walk', 'carry', 'write', 'clear', 'reach', 'talk'],
  lev: ['idle', 'walk', 'carry', 'chop', 'stir', 'wash', 'reach'],
  helper: ['idle', 'walk', 'carry', 'clear', 'wash'],
  waiter: ['idle', 'walk', 'carry', 'write', 'reach'],
  cook: ['idle', 'walk', 'carry', 'chop', 'stir'],
  assistant: ['idle', 'walk', 'carry', 'chop', 'wash'],
  'student-1': guest, 'student-2': guest, 'student-3': guest, 'student-4': guest,
  'grandma-1': guest, 'grandma-2': guest, 'grandma-3': guest, 'grandma-4': guest,
  'office-1': guest, 'office-2': guest, 'office-3': guest, 'office-4': guest,
  'freelancer-1': guest, 'freelancer-2': guest, 'freelancer-3': guest, 'freelancer-4': guest,
  'gourmet-1': guest, 'gourmet-2': guest, 'gourmet-3': guest, 'gourmet-4': guest,
  'couple-1': guest, 'couple-2': guest, 'couple-3': guest, 'couple-4': guest,
  regular: guest, oksana: guest, critic: guest, taras: guest,
};

/** Staff have four carry and work frames; their walk and idle match the heroes. */
export function clipFrames(person: string, clip: ClipId): number {
  return ['helper', 'waiter', 'cook', 'assistant'].includes(person) && clip !== 'idle' && clip !== 'walk' ? 4 : clips[clip].frames;
}

/** Whether the clip is drawn from behind as well. Guests wait and pay facing the room. */
export const hasBack = (person: string, clip: ClipId) => 'back' in clips[clip] && !(clip === 'idle' && cast[person]?.includes('sit'));

/** What a guest plays in each phase of the visit; whoever has a step to make walks. */
export const guestClips: Readonly<Record<Guest['phase'], ClipId>> = {
  queue: 'idle', 'to-table': 'walk', ordering: 'sit', 'waiting-food': 'sit', eating: 'eat', 'to-desk': 'walk', paying: 'idle', leaving: 'walk',
};
/** The clip on the chair, null for a guest on their feet. A smile there is a clip of its own; in the line only the bubble tells it. */
export function seatClip({ phase, smiling }: { phase: Guest['phase']; smiling: boolean }): ClipId | null {
  const clip = guestClips[phase];
  return clip === 'idle' || clip === 'walk' ? null : smiling ? 'pleased' : clip;
}

/** What a person plays at each operation. `put` and `take` are at the stove and the counter, `pass` at the pass. */
export const workClips: Readonly<Record<string, ClipId>> = {
  order: 'write', board: 'write', clear: 'clear', warn: 'talk', greeting: 'talk', pickup: 'reach', deliver: 'reach', return: 'reach', payment: 'reach',
  chop: 'chop', wash: 'wash', stack: 'reach', shelve: 'reach', fetch: 'reach', drop: 'reach', carry: 'reach', mix: 'stir', assemble: 'stir', heat: 'stir', put: 'reach', take: 'reach', pass: 'reach',
};

/** The clip this person has for the operation. */
export function workClip(person: string, operationId: string): ClipId | null {
  const clip = workClips[operationId];
  return clip && cast[person]?.includes(clip) ? clip : null;
}

/** Whether the middle of a station is to the left of whoever stands in this cell, on the screen. */
export const facesLeft = (cell: Cell, { position, footprint }: Pick<LayoutEntry, 'position' | 'footprint'>) =>
  position.x + footprint.w / 2 - cell.x < position.y + footprint.h / 2 - cell.y;

/** The art faces right. A cell covers two cycles of alternating planted feet. */
export function playClip(person: string, tick: number, { step, work, carrying, seat, reduced, previous }: {
  step?: Step | null;
  /** The operation they are at, and whether its station is to their left. */
  work?: { operationId: string; left: boolean } | null;
  carrying?: boolean;
  seat?: SeatPose | null;
  reduced?: boolean; previous?: Pose;
} = {}): Pose {
  const has = (clip: ClipId) => cast[person]?.includes(clip) ?? false;
  const doing = work && workClip(person, work.operationId);
  // Who has no reach stands as with food in their hands.
  const reaching = !!work && !doing && workClips[work.operationId] === 'reach';
  const held = (carrying || reaching) && has('carry') ? 'carry' : null;
  const clip = step ? (carrying && held) || 'walk' : seat ? seat.clip : doing ?? held ?? 'idle';
  if (!has(clip)) return { frame: person, flip: false };
  const { ticks }: Clip = clips[clip];
  const frames = clipFrames(person, clip);
  const flip = step ? step.dx < step.dy : work ? work.left : seat ? seat.left : previous?.flip ?? false;
  const behind = hasBack(person, clip) && (step ? step.dx + step.dy < 0 : previous?.frame.includes('-back-'));
  // Whoever stands with food in their hands holds the first frame of the stride.
  const at = reduced ? 0 : ticks ? Math.floor(tick / ticks) : Math.floor((step?.distance ?? 0) * 2 * frames);
  const index = at % frames;
  // The standing picture doubles as the first idle.
  if (clip === 'idle' && !behind && !index) return { frame: person, flip };
  return { frame: `${person}-${clip}-${behind ? 'back' : 'front'}-0${index + 1}`, flip };
}
