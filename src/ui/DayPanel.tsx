/** The evening and the night until their screens come: the day, the till and the way on. */
export function DayPanel({ phase, day, cash, next }: { phase: 'evening' | 'night'; day: number; cash: number; next: () => void }) {
  const evening = phase === 'evening';
  return <section className="day-panel" aria-labelledby="day-title">
    <h2 id="day-title">{evening ? 'Вечір' : 'Ніч'} · День {day}</h2>
    <p>Каса: {cash / 100} ₴</p>
    {/* The second tap of a double tap would land on the next phase's button. */}
    <button type="button" key={phase} onClick={(event) => { if (event.detail <= 1) next(); }}>{evening ? 'До ночі' : 'Перейти до ранку'}</button>
  </section>;
}
