import { heroRoles } from '../content/heroes';
import { findScene, type SceneId } from '../content/story';

/** A short talk between the heroes. It has no buttons and catches no tap. */
export function StoryLines({ sceneId }: { sceneId: SceneId }) {
  return <section className="story-lines" aria-label="Розмова Лева і Міри" aria-live="polite" data-scene={sceneId}>
    {findScene(sceneId)!.lines.map(({ hero, text }) => <p key={text}><strong>{heroRoles[hero].name}:</strong> {text}</p>)}
  </section>;
}
