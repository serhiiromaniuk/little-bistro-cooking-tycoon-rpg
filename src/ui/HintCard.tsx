import { heroRoles } from '../content/heroes';
import { findExplanation, findLesson } from '../content/story';
import { findEntry } from '../core/room';
import type { Hint } from '../core/story';
import { IconButton } from './parts';

const stationName = (id: string) => findEntry(id)!.name.toLowerCase();

/**
 * One hint at a time, about who goes where, or else what to press. It stops nothing: its button only puts it away.
 * While the other hero is wanted it asks for their portrait alone. `brief` is the shift's, two lines at most.
 */
export function HintCard({ hint, activeHero, skip, brief = false, returnFocus }: { hint: Hint; activeHero: string; skip: (lessonId: string) => void; brief?: boolean; returnFocus?: () => void }) {
  const { title, text, short, at } = (findLesson(hint.lessonId) ?? findExplanation(hint.lessonId))!;
  const { characterId, targetId } = hint;
  const words = characterId && characterId !== activeHero ? `Спершу обери ${heroRoles[characterId].accusative}.`
    : (targetId && at?.[targetId]) || (brief && short) || text;
  return <section className="hint-card" aria-label="Підказка" data-lesson={hint.lessonId}>
    <p className="hint-text" aria-live="polite">
      <strong>{characterId && targetId ? `${heroRoles[characterId].name} → ${stationName(targetId)}` : title}</strong> {words}
    </p>
    {/* The next hint takes this one's place, so the second half of a double tap must not skip it too. */}
    <IconButton label="Зрозуміло" onClick={(event) => { if (event.detail <= 1) { if (event.detail === 0) returnFocus?.(); skip(hint.lessonId); } }}>✓</IconButton>
  </section>;
}
