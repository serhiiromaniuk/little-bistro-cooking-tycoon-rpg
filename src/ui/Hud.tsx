export function Hud() {
  return <div className="hud" aria-label="Ігрова панель">
    <div className="hud-top"><div className="hud-info">День 1 · 08:00<br />Каса: 0 ₴ · Рейтинг: 0</div><button type="button">Пауза</button></div>
    <div className="hud-bottom"><button type="button" aria-label="Герой 1, готовий">Герой 1<br /><small>Готовий</small></button><button type="button" aria-label="Герой 2, готовий">Герой 2<br /><small>Готовий</small></button><button type="button">Огляд</button></div>
  </div>;
}
