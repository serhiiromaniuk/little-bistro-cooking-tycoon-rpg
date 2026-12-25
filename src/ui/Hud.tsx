export function Hud({ minute, pause, selectHero, activeHero, toggleOverview, overview, switchPrompt }: { minute: number; pause: () => void; selectHero: (id: string) => void; activeHero: string; toggleOverview: () => void; overview: boolean; switchPrompt: 'kitchen' | 'dining' | null }) {
  const time = 8 * 60 + 30 + minute;
  const clock = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
  return <div className="hud" aria-label="Ігрова панель">
    <div className="hud-top"><div className="hud-info">День 1 · {clock}<br />Каса: 0 ₴ · Рейтинг: 0</div><button type="button" onClick={pause}>Пауза</button></div>
    <div className="hud-bottom"><button type="button" onClick={() => selectHero('hero-1')} aria-pressed={activeHero === 'hero-1'} aria-label="Герой 1, готовий">Герой 1<br /><small>Готовий</small></button><button type="button" onClick={() => selectHero('hero-2')} aria-pressed={activeHero === 'hero-2'} aria-label="Герой 2, готовий">Герой 2<br /><small>Готовий</small></button><button type="button" onClick={toggleOverview} aria-pressed={overview}>Огляд</button></div>
    {switchPrompt && <div className="switch-prompt" role="status">Це {switchPrompt === 'kitchen' ? 'кухня' : 'зал'}. Торкнися портрета, щоб перемкнути героя.</div>}
  </div>;
}
