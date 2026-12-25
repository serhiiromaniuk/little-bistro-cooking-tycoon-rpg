// Giving skills back (GDD §8 «Перерозподіл»; TR §3.3 «T29 respec»). Only the quote: nothing changes here.
import { items } from '../content/items.ts';
import { findSkill } from '../content/skills.ts';
import { findWorker } from '../content/staff.ts';
import type { GameState, HeroId } from './state.ts';

/** What giving one node back costs (TUNE). */
export const RESPEC_MINOR = 20_000;

export type RespecRejection = 'wrong-phase' | 'unknown-skill' | 'not-owned';

export interface RespecQuote {
  skillId: string;
  priceMinor: number;
  /** Who gets the SP back, and how many. */
  owner: HeroId;
  sp: number;
  /**
   * What has to go first: the learned nodes that follow from this one, however far, and the owned
   * items and hired workers that require it or one of them.
   */
  neededBy: { skills: string[]; items: string[]; workers: string[] };
  /** True only when nothing is in the way. */
  allowed: boolean;
}

/** Whether there is money for the price is for whoever takes it to judge. */
export function respecQuote(state: Pick<GameState, 'phase' | 'skills' | 'items' | 'staff'>, id: string): RespecQuote | RespecRejection {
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
  return { skillId: id, priceMinor: RESPEC_MINOR, owner: skill.owner, sp: skill.costSp, neededBy, allowed: Object.values(neededBy).every(list => !list.length) };
}
