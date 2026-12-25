import { strips } from '../content/comics';
import { explanations, lessons, type Lesson } from '../content/story';

/** Covers the world and the HUD; «Назад» and the diagnostics stay above it. */
export function PauseOverlay({ resume, keepCopy, hints, setHints, seenComics = [], readComic = () => {}, seenExplanations = [] }: { resume: () => void; keepCopy: () => void; hints: boolean; setHints: (on: boolean) => void; seenComics?: readonly string[]; readComic?: (id: string) => void; seenExplanations?: readonly string[] }) {
  return <div className="pause-overlay" role="dialog" aria-labelledby="pause-title">
    <h2 id="pause-title">Пауза</h2>
    <div className="pause-actions">
      <button type="button" autoFocus onClick={resume}>Продовжити</button>
      <button type="button" onClick={keepCopy}>Зберегти копію</button>
      <button type="button" onClick={() => setHints(!hints)}>Підказки: {hints ? 'увімкнено' : 'вимкнено'}</button>
    </div>
    {seenComics.length > 0 && <div className="comic-list" aria-label="Комікси">{strips.filter(strip => seenComics.includes(strip.id)).map(strip => <button type="button" key={strip.id} onClick={() => readComic(strip.id)}>{strip.title}</button>)}</div>}
    <ul className="hint-list" aria-label="Усі підказки" tabIndex={0}>
      {(lessons as readonly Lesson[]).map(({ id, title, text, at }) => <li key={id}><strong>{title}.</strong> {[...Object.values(at ?? {}), text].join(' ')}</li>)}
    {explanations.filter(({ id }) => seenExplanations.includes(id)).map(({ id, title, text }) => <li key={id}><strong>{title}.</strong> {text}</li>)}
    </ul>
  </div>;
}
