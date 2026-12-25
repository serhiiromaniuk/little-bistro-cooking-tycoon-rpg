import { BREAKS_NEEDED, findSkill } from '../content/skills.ts';
import { post } from './ledger.ts';
import type { GameState } from './state.ts';

export type SkillRejection = 'wrong-phase' | 'unknown-skill' | 'already-owned' | 'skill-locked' | 'not-enough-sp' | 'not-enough-money';
export type SkillEvent = { type: 'SKILL_ALLOCATED'; skillId: string };
export function allocateSkill(state: GameState, id: string): SkillEvent[] | SkillRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const skill = findSkill(id);
  if (!skill) return 'unknown-skill';
  if (state.skills.includes(id)) return 'already-owned';
  if (skill.prerequisites.some(prerequisite => !state.skills.includes(prerequisite)) || (skill.unlock === 'write-off' && !state.wroteOff) || (skill.unlock === 'breaks' && state.breaks < BREAKS_NEEDED)) return 'skill-locked';
  if (state.growth[skill.owner].sp < skill.costSp) return 'not-enough-sp';
  // Whatever is bought with it is equipment in the books.
  if (skill.costMinor && !post(state, 'equipment', skill.costMinor, id)) return 'not-enough-money';
  state.growth[skill.owner].sp -= skill.costSp;
  state.skills.push(id);
  return [{ type: 'SKILL_ALLOCATED', skillId: id }];
}
