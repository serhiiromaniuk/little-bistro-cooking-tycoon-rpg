// Giving skills back (GDD §8 «Перерозподіл»; TR §3.3 «T29 respec»).
import { items } from '../content/items.ts';
import { findSkill, payersOf } from '../content/skills.ts';
import { findWorker } from '../content/staff.ts';
import { post } from './ledger.ts';
import type { SkillEvent } from './skills.ts';
import { prepDays } from './stock.ts';
import type { GameState, HeroId, WorkerState } from './state.ts';

/** What giving one node back costs (TUNE). */
export const RESPEC_MINOR = 20_000;

export type RespecRejection = 'wrong-phase' | 'unknown-skill' | 'not-owned' | 'respec-blocked' | 'not-enough-money';

/** Saved work that a node alone keeps valid, besides what is bought and hired. */
export type RespecHold = 'lessons' | 'priorities' | 'fittings' | 'patches' | 'preps' | 'dish' | 'lab';

/** What a quote is judged from; the night screen has no more of a worker than this. */
export type RespecState = Pick<GameState, 'phase' | 'day' | 'skills' | 'items' | 'training' | 'fitted' | 'patchTicks' | 'preps' | 'familyDish' | 'lab'>
  & { staff: readonly Pick<WorkerState, 'id' | 'jobs'>[] };

const holds: Readonly<Record<string, readonly [RespecHold, (state: RespecState) => boolean]>> = {
  F08: ['preps', ({ preps, day }) => preps.some(({ lastDay }) => lastDay > day + prepDays([]))],
  F10: ['lessons', ({ training }) => training.taught.length > 0 || training.learning !== null],
  D09: ['fittings', ({ fitted }) => Object.keys(fitted).length > 0],
  D10: ['patches', ({ patchTicks }) => patchTicks.length > 0],
  D12: ['priorities', ({ staff }) => staff.some(({ id, jobs }) => jobs.some((job, i) => job !== findWorker(id)!.jobs[i]))],
  J01: ['lab', ({ lab }) => lab.book.length > 0],
  J02: ['dish', ({ familyDish }) => familyDish !== null],
};

export interface RespecQuote {
  skillId: string;
  priceMinor: number;
  /** Who gets the SP back, and how many each. */
  owners: readonly HeroId[];
  sp: number;
  /**
   * What has to go first: the learned nodes that follow from this one, however far, and the owned
   * items and hired workers that require it or one of them.
   */
  neededBy: { skills: string[]; items: string[]; workers: string[] };
  /** What of this node's own is still in use. */
  holds: RespecHold[];
  /** True only when nothing is in the way. */
  allowed: boolean;
}

/** Whether there is money for the price is for whoever takes it to judge. */
export function respecQuote(state: RespecState, id: string): RespecQuote | RespecRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const skill = findSkill(id);
  if (!skill) return 'unknown-skill';
  if (!state.skills.includes(id)) return 'not-owned';
  const chain = new Set([id]);
  // Grows until no learned node is left that stands on one of these.
  for (let size = 0; size < chain.size;) {
    size = chain.size;
    for (const other of state.skills) if (findSkill(other)!.prerequisites.some(before => chain.has(before))) chain.add(other);
  }
  const neededBy = {
    skills: [...chain].slice(1),
    items: items.filter(item => item.requires && chain.has(item.requires) && state.items.includes(item.id)).map(item => item.id),
    workers: state.staff.filter(worker => chain.has(findWorker(worker.id)!.requires)).map(worker => worker.id),
  };
  const hold = holds[id];
  const held = hold?.[1](state) ? [hold[0]] : [];
  return { skillId: id, priceMinor: RESPEC_MINOR, owners: payersOf(skill), sp: skill.costSp, neededBy, holds: held,
    allowed: !held.length && Object.values(neededBy).every(list => !list.length) };
}

/** Pays the price and returns the SP, both together, and only when nothing is in the way. */
export function respecSkill(state: GameState, id: string): SkillEvent[] | RespecRejection {
  const quote = respecQuote(state, id);
  if (typeof quote === 'string') return quote;
  if (!quote.allowed) return 'respec-blocked';
  if (!post(state, 'equipment', quote.priceMinor, `respec-${id}`)) return 'not-enough-money';
  if (id === 'J01') state.lab.latest = null;
  state.skills = state.skills.filter(owned => owned !== id);
  for (const hero of quote.owners) state.growth[hero].sp += quote.sp;
  return [{ type: 'SKILL_REFUNDED', skillId: id }];
}
