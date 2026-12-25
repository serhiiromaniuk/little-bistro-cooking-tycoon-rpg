export function NightScreen({ day, cash, next }: { day: number; cash: number; next: () => void }) {
  return <section className="strategy-screen" aria-labelledby="night-title"><div className="strategy-content night-content">
    <h2 id="night-title">Ніч · День {day}</h2>
    <p>Каса: {new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(cash / 100)} ₴</p>
    <button type="button" onClick={event => { if (event.detail <= 1) next(); }}>Перейти до ранку</button>
  </div></section>;
}
