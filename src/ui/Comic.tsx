import { useState } from 'react';
import type { Strip } from '../content/comics';
import './Comic.css';

/** One strip over the whole game (TR §3.3 «T37 comic»). A tap anywhere turns the panel; the last one closes it. */
export function Comic({ strip, close }: { strip: Strip; close: () => void }) {
  const [at, setAt] = useState(0);
  const panel = strip.panels[at]!;
  const last = at === strip.panels.length - 1;
  return <div className="comic" role="dialog" aria-modal="true" aria-label={strip.title} onClick={() => last ? close() : setAt(at + 1)}>
    <div className="comic-picture" aria-hidden="true">
      {panel.picture.endsWith('.webp') ? <div className="comic-panel">
        <img src={new URL(`./art/${panel.picture}`, import.meta.url).href} alt="" />
        {panel.lettering?.map(({ x, y, words, caption }) =>
          <span key={words} className={caption ? 'comic-caption' : undefined}
            style={{ left: `${x / 320 * 100}%`, top: `${y / 224 * 100}%` }}>{words}</span>)}
      </div> : <div dangerouslySetInnerHTML={{ __html: panel.picture }} />}
    </div>
    <div className="comic-side">
      <p className="comic-count">{at + 1} / {strip.panels.length}</p>
      <p className="comic-text" aria-live="polite">{panel.text}</p>
      {/* Its tap reaches the dialog, which turns the panel. */}
      <button type="button" autoFocus>{last ? 'Зрозуміло' : 'Далі'}</button>
      <button type="button" className="comic-skip" onClick={event => { event.stopPropagation(); close(); }}>Пропустити</button>
    </div>
  </div>;
}
