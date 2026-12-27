import { masteryStages } from '../content/dishes.ts';
import { BREAKS_NEEDED, competingKeystone, findSkill, payersOf, type Skill } from '../content/skills.ts';
import { DISTRICT_FROM_DAY } from './district.ts';
import { post } from './ledger.ts';
import type { GameState } from './state.ts';

export type SkillRejection = 'wrong-phase' | 'unknown-skill' | 'already-owned' | 'skill-locked' | 'not-built-yet' | 'not-enough-sp' | 'not-enough-money';
export type SkillEvent = { type: 'SKILL_ALLOCATED' | 'SKILL_REFUNDED'; skillId: string };
/** What of the run a skill may wait for. */
export type Unlocks = Pick<GameState, 'day' | 'wroteOff' | 'breaks' | 'mastery'>;
/** Lev's servings of one dish that make it «стабільність». */
export const STABLE_SERVINGS = masteryStages.find(({ name }) => name === 'стабільність')!.from;

/** Whether what the skill waits for has happened; its prerequisites are another matter. */
export function hasHappened({ unlock }: Skill, { day, wroteOff, breaks, mastery }: Unlocks): boolean {
  if (unlock === 'stable-dish') return Object.values(mastery).some(servings => servings >= STABLE_SERVINGS);
  if (unlock === 'write-off') return wroteOff;
  if (unlock === 'breaks') return breaks >= BREAKS_NEEDED;
  // The first district bulletin is read on the morning of that day.
  return unlock !== 'bulletin' || day >= DISTRICT_FROM_DAY;
}

/** A hidden skill is not on the map until then. */
export const isShown = (skill: Skill, unlocks: Unlocks) => !skill.hidden || hasHappened(skill, unlocks);

export function allocateSkill(state: GameState, id: string): SkillEvent[] | SkillRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const skill = findSkill(id);
  if (!skill) return 'unknown-skill';
  if (state.skills.includes(id)) return 'already-owned';
  if (competingKeystone(id, state.skills)) return 'skill-locked';
  if (skill.prerequisites.some(prerequisite => !state.skills.includes(prerequisite)) || !hasHappened(skill, state)) return 'skill-locked';
  if (skill.comingSoon) return 'not-built-yet';
  const payers = payersOf(skill);
  // Judged for everyone before anything is taken: a joint node is paid by both or not at all.
  if (payers.some(hero => state.growth[hero].sp < skill.costSp)) return 'not-enough-sp';
  // Whatever is bought with it is equipment in the books.
  if (skill.costMinor && !post(state, 'equipment', skill.costMinor, id)) return 'not-enough-money';
  for (const hero of payers) state.growth[hero].sp -= skill.costSp;
  state.skills.push(id);
  return [{ type: 'SKILL_ALLOCATED', skillId: id }];
}
