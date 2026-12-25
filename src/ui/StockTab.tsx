import { ingredients } from '../content/ingredients';
import { dishes } from '../content/dishes';
import { MAX_LINE_COUNT } from '../core/stock';
import type { Session } from '../app/session';
import { money, type NightData } from './NightScreen';

export function StockTab({ data, cash, session }: { data: NightData; cash: number; session: Session }) {
  const total = data.basket.reduce((sum, line) => sum + line.count * ingredients.find(i => i.id === line.ingredientId)!.unitCostMinor, 0);
  return <div className="night-panel"><h3>Запаси та кошик</h3>
    {ingredients.map(i => { const count = data.basket.find(line => line.ingredientId === i.id)?.count ?? 0; const stock = data.batches.filter(b => b.ingredientId === i.id).reduce((sum, b) => sum + b.count, 0); return <div className="night-row" key={i.id}><span>{i.name}: {stock} · {money(i.unitCostMinor)} / шт.</span><div className="basket-controls"><button aria-label={`Менше: ${i.name}`} disabled={data.pending || !count} onClick={() => session.changeBasket(i.id, -1)}>−</button><span>{count}</span><button aria-label={`Більше: ${i.name}`} disabled={data.pending || count >= MAX_LINE_COUNT} onClick={() => session.changeBasket(i.id, 1)}>+</button></div></div>; })}
    <h3>Порції з наявних запасів</h3>{dishes.map(d => <p key={d.id}>{d.name}: {Math.min(...d.ingredients.map(id => Math.floor(data.batches.filter(b => b.ingredientId === id).reduce((sum, b) => sum + b.count, 0) / d.ingredients.filter(other => other === id).length)))} порц.</p>)}
    <p>Кошик: {money(total)} · Залишиться: {money(cash - total)}</p><button disabled={data.pending || !total || total > cash} onClick={session.purchaseBasket}>Купити запаси</button>
  </div>;
}
