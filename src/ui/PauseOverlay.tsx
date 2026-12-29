import { useLayoutEffect, useRef, useState } from 'react';
import { OfflineNote } from './StartButtons';
import type { GraphicsSettings } from '../platform/settings';
import { strips } from '../content/comics';
import { explanations, lessons, type Lesson } from '../content/story';

/** Covers the world and the HUD; «Назад» and the diagnostics stay above it. */
export function PauseOverlay({ settings, setSettings, resume, keepCopy, hints, setHints, seenComics = [], readComic = () => {}, seenExplanations = [], leave }: { settings: GraphicsSettings; setSettings: (update: Partial<GraphicsSettings>) => void; resume: () => void; keepCopy: () => void; hints: boolean; setHints: (on: boolean) => void; seenComics?: readonly string[]; readComic?: (id: string) => void; seenExplanations?: readonly string[]; leave: () => void }) {
  const [showSettings, setShowSettings] = useState(false);
  const overlay = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    overlay.current?.querySelector<HTMLButtonElement>('.pause-actions button')?.focus();
    return () => {
      requestAnimationFrame(() => {
        if (previous?.isConnected && !document.querySelector('[role="dialog"], dialog[open]')) previous.focus();
      });
    };
  }, []);
  return <div ref={overlay} className="pause-overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title" onKeyDown={event => {
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), [tabindex="0"]')];
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>
    <button className="back-button" type="button" onClick={leave}>Назад</button>
    <h2 id="pause-title">Пауза</h2>
    <div className="pause-actions">
      <button type="button" onClick={resume}>Продовжити</button>
      <button type="button" onClick={keepCopy}>Зберегти копію</button>
      <button type="button" aria-expanded={showSettings} onClick={() => setShowSettings(!showSettings)}>Графіка</button>
      <button type="button" onClick={() => setHints(!hints)}>Підказки: {hints ? 'увімкнено' : 'вимкнено'}</button>
      <button type="button" aria-pressed={settings.largeText} onClick={() => setSettings({ largeText: !settings.largeText })}>Великий текст</button>
    </div>
    <OfflineNote />
    {showSettings && <div className="graphics-settings" aria-label="Налаштування графіки">
      <label>Чіткість <select value={settings.sharpness} onChange={event => setSettings({ sharpness: event.target.value as GraphicsSettings['sharpness'] })}><option value="high">Висока</option><option value="economy">Економна</option></select></label>
      <label>Частота кадрів <select value={settings.fps} onChange={event => setSettings({ fps: Number(event.target.value) as 30 | 60 })}><option value={30}>30 кадрів/с</option><option value={60}>60 кадрів/с</option></select></label>
      <label>Рух камери <select value={settings.motion} onChange={event => setSettings({ motion: event.target.value as GraphicsSettings['motion'] })}><option value="system">Як у системі</option><option value="reduce">Менше руху</option><option value="full">Звичайний</option></select></label>
      <label><input type="checkbox" checked={settings.opaque} onChange={event => setSettings({ opaque: event.target.checked })} /> Непрозорі панелі</label>
      <p>Гра зберігається лише в цьому браузері. Очищення даних видалить її; час від часу зберігайте копію.</p>
    </div>}
    {!showSettings && seenComics.length > 0 && <div className="comic-list" aria-label="Комікси">{strips.filter(strip => seenComics.includes(strip.id)).map(strip => <button type="button" key={strip.id} onClick={() => readComic(strip.id)}>{strip.title}</button>)}</div>}
    {!showSettings && <ul className="hint-list" aria-label="Усі підказки" tabIndex={0}>
      {(lessons as readonly Lesson[]).map(({ id, title, text, at }) => <li key={id}><strong>{title}.</strong> {[...Object.values(at ?? {}), text].join(' ')}</li>)}
    {explanations.filter(({ id }) => seenExplanations.includes(id)).map(({ id, title, text }) => <li key={id}><strong>{title}.</strong> {text}</li>)}
    </ul>}
  </div>;
}
