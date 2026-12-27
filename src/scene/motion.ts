// Which picture of a person shows what they are doing (RL (c)). No Phaser import.
import type { Cell, LayoutEntry } from '../content/layout';

type Step = { dx: number; dy: number; distance: number };
type Pose = { frame: string; flip: boolean };

/** A clip goes on by the distance walked, or by itself after so many game ticks (10 a second) on each frame. */
type Clip = { frames: number; ticks?: number; back?: true };
export const clips = {
  idle: { frames: 2, ticks: 4, back: true },
  walk: { frames: 8, back: true },
  carry: { frames: 8, back: true },
  sit: { frames: 2, ticks: 4 },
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
const student = ['walk', 'sit'] as const;
export const cast: Readonly<Record<string, readonly ClipId[]>> = {
  mira: ['idle', 'walk', 'carry', 'write', 'clear', 'reach', 'talk'],
  lev: ['idle', 'walk', 'carry', 'chop', 'stir', 'wash', 'reach'],
  helper: ['idle', 'walk', 'carry', 'clear', 'wash'],
  waiter: ['idle', 'walk', 'carry', 'write', 'reach'],
  cook: ['idle', 'walk', 'carry', 'chop', 'stir'],
  assistant: ['idle', 'walk', 'carry', 'chop', 'wash'],
  'student-1': student, 'student-2': student, 'student-3': student, 'student-4': student,
};

/** Staff have four carry and work frames; their walk and idle match the heroes. */
export function clipFrames(person: string, clip: ClipId): number {
  return ['helper', 'waiter', 'cook', 'assistant'].includes(person) && clip !== 'idle' && clip !== 'walk' ? 4 : clips[clip].frames;
}

/** What a person plays at each operation. `put` and `take` are at the stove and the counter, `pass` at the pass. */
export const workClips: Readonly<Record<string, ClipId>> = {
  order: 'write', board: 'write', clear: 'clear', warn: 'talk', greeting: 'talk', pickup: 'reach', deliver: 'reach', return: 'reach', payment: 'reach',
  chop: 'chop', wash: 'wash', mix: 'stir', assemble: 'stir', heat: 'stir', put: 'reach', take: 'reach', pass: 'reach',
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
export function playClip(person: string, tick: number, { step, work, carrying, seated, reduced, previous }: {
  step?: Step | null;
  /** The operation they are at, and whether its station is to their left. */
  work?: { operationId: string; left: boolean } | null;
  carrying?: boolean; seated?: boolean; reduced?: boolean; previous?: Pose;
} = {}): Pose {
  const has = (clip: ClipId) => cast[person]?.includes(clip) ?? false;
  const doing = work && workClip(person, work.operationId);
  // Who has no reach stands as with food in their hands.
  const reaching = !!work && !doing && workClips[work.operationId] === 'reach';
  const held = (carrying || reaching) && has('carry') ? 'carry' : null;
  const clip = step ? (carrying && held) || 'walk' : seated ? 'sit' : doing ?? held ?? 'idle';
  if (!has(clip)) return { frame: person, flip: false };
  const { ticks, back }: Clip = clips[clip];
  const frames = clipFrames(person, clip);
  const flip = step ? step.dx < step.dy : work ? work.left : !seated && (previous?.flip ?? false);
  const behind = back && (step ? step.dx + step.dy < 0 : previous?.frame.includes('-back-'));
  // Whoever stands with food in their hands holds the first frame of the stride.
  const at = reduced ? 0 : ticks ? Math.floor(tick / ticks) : Math.floor((step?.distance ?? 0) * 2 * frames);
  const index = at % frames;
  // The standing picture doubles as the first idle.
  if (clip === 'idle' && !behind && !index) return { frame: person, flip };
  return { frame: `${person}-${clip}-${behind ? 'back' : 'front'}-0${index + 1}`, flip };
}
