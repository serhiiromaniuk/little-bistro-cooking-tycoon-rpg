import { useLayoutEffect, useRef, useState } from 'react';
import type { Strip } from '../content/comics';
import { trapTab } from './parts';
import './Comic.css';

/** One strip over the whole game (TR §3.3 «T37 comic»). A tap anywhere turns the panel; the last one closes it. */
export function Comic({ strip, close }: { strip: Strip; close: () => void }) {
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => { requestAnimationFrame(() => { if (previous?.isConnected) previous.focus(); }); };
  }, []);
  const panel = strip.panels[at]!;
  const last = at === strip.panels.length - 1;
  return <div ref={dialog} className="comic" role="dialog" aria-modal="true" aria-label={strip.title} onKeyDown={trapTab} onClick={() => last ? close() : setAt(at + 1)}>
    <div className="comic-picture" aria-hidden="true">
      <div className="comic-panel">
        {/* The key drops the last picture at once, so the next words never lie over it. */}
        <img key={panel.picture} src={new URL(`./art/${panel.picture}`, import.meta.url).href} alt="" />
        {panel.lettering?.map(({ x, y, words, caption }) =>
          <span key={`${x} ${y}`} className={caption ? 'comic-caption' : undefined}
            style={{ left: `${x / 320 * 100}%`, top: `${y / 224 * 100}%` }}>{words}</span>)}
      </div>
    </div>
    <div className="comic-side">
      <p className="comic-count">{at + 1} / {strip.panels.length}</p>
      <p className="comic-text" aria-live="polite" tabIndex={0} aria-label="Текст коміксу">{panel.text}</p>
      {/* Its tap reaches the dialog, which turns the panel. */}
      <button type="button">{last ? 'Зрозуміло' : 'Далі'}</button>
      <button type="button" className="comic-skip" onClick={event => { event.stopPropagation(); close(); }}>Пропустити</button>
    </div>
  </div>;
}
