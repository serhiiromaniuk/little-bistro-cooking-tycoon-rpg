// Which picture of a person shows what they are doing (RL (c)). No Phaser import.
import type { Cell, LayoutEntry } from '../content/layout';
import type { Guest } from '../core/guests';
import { ASSEMBLE_ID, TAKE_ID } from '../core/recipes';
import { pourFrame } from './art';

type Step = { dx: number; dy: number; distance: number };
type Pose = { frame: string; flip: boolean };
/** On a chair: what they play there, and whether it stands to the left of the table. */
export type SeatPose = { clip: ClipId; left: boolean };

/** A clip goes on by the distance walked, or by itself after so many game ticks (10 a second) on each frame. */
type Clip = { frames: number; ticks?: number; back?: true; /** Played there and back: the way back is not drawn. */ swings?: true };
export const clips = {
  idle: { frames: 2, ticks: 4, back: true },
  walk: { frames: 8, back: true },
  carry: { frames: 8, back: true },
  /** A walk with the tub of dirty ware (art/people.py). */
  haul: { frames: 4, back: true },
  sit: { frames: 2, ticks: 4 },
  eat: { frames: 4, ticks: 3 },
  pleased: { frames: 2, ticks: 3 },
  chop: { frames: 6, ticks: 1 },
  stir: { frames: 6, ticks: 2 },
  wash: { frames: 6, ticks: 1 },
  reach: { frames: 3, ticks: 1, swings: true },
  /** One hand keeps the load, the other goes into the shelf and comes back to it. */
  gather: { frames: 3, ticks: 2, swings: true },
  pour: { frames: 2, ticks: 4 },
  write: { frames: 4, ticks: 1 },
  clear: { frames: 4, ticks: 1 },
  talk: { frames: 4, ticks: 1 },
} as const satisfies Record<string, Clip>;
export type ClipId = keyof typeof clips;

/** The clips in each person's sheet, as in art/game.py. Whoever is not here has one standing picture. */
const guest = ['idle', 'walk', 'sit', 'eat', 'pleased'] as const;
export const cast: Readonly<Record<string, readonly ClipId[]>> = {
  mira: ['idle', 'walk', 'carry', 'haul', 'write', 'clear', 'reach', 'talk'],
  lev: ['idle', 'walk', 'carry', 'haul', 'chop', 'stir', 'wash', 'reach', 'gather', 'pour'],
  helper: ['idle', 'walk', 'haul', 'clear', 'wash'],
  waiter: ['idle', 'walk', 'carry', 'write', 'reach'],
  cook: ['idle', 'walk', 'carry', 'chop', 'stir', 'gather', 'pour'],
  assistant: ['idle', 'walk', 'carry', 'chop', 'wash', 'reach'],
  'student-1': guest, 'student-2': guest, 'student-3': guest, 'student-4': guest,
  'grandma-1': guest, 'grandma-2': guest, 'grandma-3': guest, 'grandma-4': guest,
  'office-1': guest, 'office-2': guest, 'office-3': guest, 'office-4': guest,
  'freelancer-1': guest, 'freelancer-2': guest, 'freelancer-3': guest, 'freelancer-4': guest,
  'gourmet-1': guest, 'gourmet-2': guest, 'gourmet-3': guest, 'gourmet-4': guest,
  'couple-1': guest, 'couple-2': guest, 'couple-3': guest, 'couple-4': guest,
  regular: guest, oksana: guest, critic: guest, taras: guest,
};

/** Staff have at most four carry and work frames; all else matches the heroes. */
export function clipFrames(person: string, clip: ClipId): number {
  return ['helper', 'waiter', 'cook', 'assistant'].includes(person) && clip !== 'walk' ? Math.min(4, clips[clip].frames) : clips[clip].frames;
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

/** The shared fallback keeps seated guests on their chairs until their look is loaded. */
export function fallbackPose(person: string, seat: SeatPose | null | undefined, step: Step | null | undefined, previous: Pose): Pose {
  if (seat && !step) return { frame: person.replace('-front', '-sit-front'), flip: seat.left };
  const back = step ? step.dx + step.dy < 0 : previous.frame.endsWith('-back');
  return { frame: back ? person.replace('-front', '-back') : person, flip: step ? step.dx < step.dy : previous.flip };
}

/** What a person plays at each operation. `put` and `take` are at the stove and the counter, `pass` at the pass. */
export const workClips: Readonly<Record<string, ClipId>> = {
  order: 'write', board: 'write', clear: 'clear', warn: 'talk', greeting: 'talk', pickup: 'reach', deliver: 'reach', return: 'reach', payment: 'reach',
  chop: 'chop', wash: 'wash', stack: 'reach', shelve: 'reach', fetch: 'reach', drop: 'reach', carry: 'reach', mix: 'stir', assemble: 'stir', heat: 'stir', put: 'reach', take: 'reach', pass: 'reach',
  gather: 'gather', pour: 'pour',
};

/**
 * What working on a task looks like. Taking products is not the lift of one dish, which a cue calls `take`, and
 * tea and soup are poured where other dishes are laid out.
 */
export function taskWork(operationId: string, food: { dishId: string; stepsDone: number } | null): string {
  if (operationId === TAKE_ID) return 'gather';
  return operationId === ASSEMBLE_ID && food && pourFrame(food.dishId, food.stepsDone) ? 'pour' : operationId;
}

/** The clip this person has for the operation. */
export function workClip(person: string, operationId: string): ClipId | null {
  const clip = workClips[operationId];
  return clip && cast[person]?.includes(clip) ? clip : null;
}

/** Whether the middle of a station is to the left of whoever stands in this cell, on the screen. */
export const facesLeft = (cell: Cell, { position, footprint }: Pick<LayoutEntry, 'position' | 'footprint'>) =>
  position.x + footprint.w / 2 - cell.x < position.y + footprint.h / 2 - cell.y;

/**
 * Whether whoever has their foot here is beside this piece of furniture and nearer the camera. The room is sorted
 * by near corners, which would draw a sink or a counter over somebody on its open side.
 */
export function standsBefore({ x, y }: Cell, { position, footprint }: Pick<LayoutEntry, 'position' | 'footprint'>) {
  const right = position.x + footprint.w, front = position.y + footprint.h;
  return x >= position.x - 1 && x <= right + 1 && y >= position.y - 1 && y <= front + 1 && (x >= right || y >= front);
}

/** The art faces right. A cell covers two cycles of alternating planted feet. */
export function playClip(person: string, tick: number, { step, work, carrying, loaded, seat, reduced, previous }: {
  step?: Step | null;
  /** The operation they are at, and whether its station is to their left. */
  work?: { operationId: string; left: boolean } | null;
  carrying?: boolean;
  /** Dirty ware in their hands, which whoever has the clip holds in a tub, also while they stand. */
  loaded?: boolean;
  seat?: SeatPose | null;
  reduced?: boolean; previous?: Pose;
} = {}): Pose {
  const has = (clip: ClipId) => cast[person]?.includes(clip) ?? false;
  const doing = work && workClip(person, work.operationId);
  const handing = !!work && workClips[work.operationId] === 'reach';
  // The tub takes both hands, so nobody reaches out or wipes with it.
  const hauling = loaded && has('haul') && (!!step || !doing || handing || doing === 'clear');
  // Who has no reach stands as with food in their hands. A guest has only their walk for ware.
  const held = hauling ? 'haul' : (carrying || loaded || (handing && !doing)) && has('carry') ? 'carry' : carrying && !seat ? 'walk' : null;
  const clip = step ? (carrying || loaded) && held || 'walk' : seat ? seat.clip : hauling ? 'haul' : doing ?? held ?? 'idle';
  if (!has(clip)) return { frame: person, flip: false };
  const { ticks, swings }: Clip = clips[clip];
  const frames = clipFrames(person, clip);
  const flip = step ? step.dx < step.dy : work ? work.left : seat ? seat.left : previous?.flip ?? false;
  const behind = hasBack(person, clip) && (step ? step.dx + step.dy < 0 : previous?.frame.includes('-back-'));
  // Whoever stands with a load in their hands holds the first frame of the stride.
  const at = reduced ? 0 : ticks ? Math.floor(tick / ticks) : Math.floor((step?.distance ?? 0) * 2 * frames);
  const beat = at % (swings ? 2 * frames : frames), index = beat < frames ? beat : 2 * frames - 1 - beat;
  // The standing picture doubles as the first idle.
  if (clip === 'idle' && !behind && !index) return { frame: person, flip };
  return { frame: `${person}-${clip}-${behind ? 'back' : 'front'}-0${index + 1}`, flip };
}
