// Experience of the two heroes (GDD §8, TR §3.3 «T19 growth»). XP is given only where an event
// happens and in the same change, so a reload never repeats it.
import type { GameState, HeroId } from './state.ts';

/** `xp` counts towards the next level; `today` is all that was gained since the morning. */
export interface HeroGrowth { level: number; xp: number; sp: number; today: number }
export type Growth = Record<HeroId, HeroGrowth>;

export type GrowthEvent =
  | { type: 'LEVEL_UP'; characterId: HeroId; level: number }
  | { type: 'STORY_REWARD'; characterId: HeroId };

/** Quality from this mark earns the cook a bonus (TUNE). */
const HIGH_QUALITY = 80;
export const PAID_XP = 5;
export const PROFIT_XP = 15;

export const servedXp = (quality: number) => quality >= HIGH_QUALITY ? 8 : 5;

/** What it takes to leave a level (TUNE). */
export const levelCost = (level: number) => 30 + 15 * (level - 1);

export function startGrowth(): Growth {
  const start = () => ({ level: 1, xp: 0, sp: 0, today: 0 });
  return { 'hero-1': start(), 'hero-2': start() };
}

/** Whatever is above the cost of a level carries over; each level gives 1 SP. */
export function gainXp(state: GameState, characterId: HeroId, amount: number): GrowthEvent[] {
  const hero = state.growth[characterId];
  const events: GrowthEvent[] = [];
  hero.xp += amount;
  hero.today += amount;
  while (hero.xp >= levelCost(hero.level)) {
    hero.xp -= levelCost(hero.level);
    hero.level += 1;
    hero.sp += 1;
    events.push({ type: 'LEVEL_UP', characterId, level: hero.level });
  }
  return events;
}

/** The daughter ends Day 1 with something to spend: the story gives 1 SP if she has none. */
export function day1Gift(state: GameState): GrowthEvent[] {
  const daughter = state.growth['hero-2'];
  if (state.day !== 1 || daughter.sp > 0) return [];
  daughter.sp = 1;
  return [{ type: 'STORY_REWARD', characterId: 'hero-2' }];
}
