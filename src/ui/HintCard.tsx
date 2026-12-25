import { heroRoles } from '../content/heroes';
import { startLayout } from '../content/layout';
import { findExplanation, findLesson } from '../content/story';
import type { Hint } from '../core/story';

const stationName = (id: string) => startLayout.entries.find(entry => entry.id === id)!.name.toLowerCase();

/** One hint at a time, about who goes where, or else what to press. It stops nothing: both buttons only put it away. */
export function HintCard({ hint, activeHero, skip, turnOff }: { hint: Hint; activeHero: string; skip: (lessonId: string) => void; turnOff: () => void }) {
  const { title, text, at } = (findLesson(hint.lessonId) ?? findExplanation(hint.lessonId))!;
  const { characterId, targetId } = hint;
  return <section className="hint-card" aria-label="Підказка" data-lesson={hint.lessonId}>
    <div className="hint-text" aria-live="polite">
      <strong>{characterId && targetId ? `${heroRoles[characterId].name} → ${stationName(targetId)}` : title}</strong>
      <p>{(targetId && at?.[targetId]) || text}{characterId && targetId && characterId !== activeHero && ` Спершу обери ${heroRoles[characterId].accusative}.`}</p>
    </div>
    <div className="hint-actions">
      {/* The next hint takes this one's place, so the second half of a double tap must not skip it too. */}
      <button type="button" onClick={(event) => { if (event.detail <= 1) skip(hint.lessonId); }}>Зрозуміло</button>
      <button type="button" onClick={turnOff}>Без підказок</button>
    </div>
  </section>;
}
