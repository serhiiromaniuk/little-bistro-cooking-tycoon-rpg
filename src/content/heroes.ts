// Who works where (TR §3.3 «T19 roles», GDD §2 LOCK): one hero cannot do everything.
// Node may run content files directly, so keep this one free of runtime imports.
import type { HeroId } from '../core/state.ts';
import type { ZoneId } from './layout.ts';

export interface HeroRole {
  name: string;
  /** For «Це робота …». */
  genitive: string;
  /** For «Спершу обери …». */
  accusative: string;
  /** For «потрібна навичка …». */
  dative: string;
  /** For «готова» or «готовий». */
  gender: 'f' | 'm';
  /** Their picture in the atlas. */
  frame: string;
  /** The only zone this hero walks and works in. */
  zone: ZoneId;
}

export const heroRoles: Readonly<Record<HeroId, HeroRole>> = {
  'hero-1': { name: 'Лев', genitive: 'Лева', accusative: 'Лева', dative: 'Леву', gender: 'm', zone: 'kitchen', frame: 'lev' },
  'hero-2': { name: 'Міра', genitive: 'Міри', accusative: 'Міру', dative: 'Мірі', gender: 'f', zone: 'dining', frame: 'mira' },
};

/** What a hero's button can picture besides an operation of content/operations.ts. */
export const HERO_STATES = ['ready', 'moving', 'carrying', 'resting', 'spent'] as const;

/** The one layout entry both heroes use, each from their own side: food crosses here. */
export const SHARED_ENTRY_ID = 'pass';
