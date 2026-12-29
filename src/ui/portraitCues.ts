// Every text a portrait can show under a hero's name, listed from the content, so that a browser test
// finds none of them cut. Not used by the game itself.
import { CALL_CUES, IDLE_CUES, WALK_CUES } from '../content/cues';
import { agree, allDishes } from '../content/dishes';
import { heroRoles } from '../content/heroes';
import { operations } from '../content/operations';
import { staff } from '../content/staff';
import { NOTICE_CUES } from './notices';

export function portraitCues(): string[] {
  const takes = allDishes.flatMap(({ take }) => [`Візьми ${take}`, `Іде по ${take}`, `Бере ${take}`]);
  return [...new Set([
    ...Object.values(CALL_CUES), ...Object.values(WALK_CUES), ...Object.values(IDLE_CUES), ...Object.values(NOTICE_CUES),
    ...takes,
    ...operations.map(({ verb }) => verb),
    // Lev at work, when only the step says it (cookVerb in core/orders.ts).
    'Бере', 'Нарізає', 'Перемішує', 'Наливає', 'Викладає', 'Збирає',
    ...allDishes.filter(({ base }) => !base).map(({ name }) => name),
    ...staff.map(({ name }) => `Візьме ${name}`),
    ...Object.values(heroRoles).map(role => agree(role, 'Готова', 'Готовий')),
  ])];
}
