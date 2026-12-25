export function Hud({ minute, pause }: { minute: number; pause: () => void }) {
  const time = 8 * 60 + 30 + minute;
  const clock = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
  return <div className="hud" aria-label="Ігрова панель">
    <div className="hud-top"><div className="hud-info">День 1 · {clock}<br />Каса: 0 ₴ · Рейтинг: 0</div><button type="button" onClick={pause}>Пауза</button></div>
    <div className="hud-bottom"><button type="button" aria-label="Герой 1, готовий">Герой 1<br /><small>Готовий</small></button><button type="button" aria-label="Герой 2, готовий">Герой 2<br /><small>Готовий</small></button><button type="button">Огляд</button></div>
  </div>;
}
