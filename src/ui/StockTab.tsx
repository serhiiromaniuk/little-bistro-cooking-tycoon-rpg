import { ingredients } from '../content/ingredients';
import { knownDishes } from '../core/items';
import { BULK_COUNT, holdsSupplies, MAX_LINE_COUNT, unitPrice } from '../core/stock';
import type { Session } from '../app/session';
import { money, type NightData } from './NightScreen';

export function StockTab({ data, cash, session, hinted }: { data: NightData; cash: number; session: Session; hinted: string | null }) {
  const bulk = data.skills.includes('D07');
  const total = data.basket.reduce((sum, line) => sum + line.count * unitPrice(line.ingredientId, line.count, data.skills), 0);
  const saved = data.basket.reduce((sum, line) => sum + line.count * unitPrice(line.ingredientId, line.count, []), 0) - total;
  return <div className="night-panel"><h3>Запаси та кошик</h3>
    {holdsSupplies(data.batches) && <p role="status">Аварійні продукти безкоштовні: витрачаються першими, а залишок зникне після закриття.</p>}
    {ingredients.map(i => { const count = data.basket.find(line => line.ingredientId === i.id)?.count ?? 0; const stock = data.batches.filter(b => b.ingredientId === i.id).reduce((sum, b) => sum + b.count, 0); const free = data.batches.filter(b => b.ingredientId === i.id && b.emergency).reduce((sum, b) => sum + b.count, 0); const price = unitPrice(i.id, count, data.skills); return <div className="night-row" key={i.id}><span>{i.name}: {stock}{free > 0 && <> (з них аварійних: {free})</>} · {money(price)} / шт.{price < i.unitCostMinor ? <strong> замість {money(i.unitCostMinor)}</strong> : bulk && <small> · від {BULK_COUNT} шт. {money(unitPrice(i.id, BULK_COUNT, data.skills))}</small>}</span><div className="basket-controls"><button aria-label={`Менше: ${i.name}`} disabled={data.pending || !count} onClick={() => session.changeBasket(i.id, -1)}>−</button><span>{count}</span><button aria-label={`Більше: ${i.name}`} data-hinted={(hinted === i.id && !count) || undefined} disabled={data.pending || count >= MAX_LINE_COUNT} onClick={() => session.changeBasket(i.id, 1)}>+</button></div></div>; })}
    <h3>Порції з наявних запасів</h3>{knownDishes({ day: data.day, phase: 'night', items: data.items }).map(d => <p key={d.id}>{d.name}: {Math.min(...d.ingredients.map(id => Math.floor(data.batches.filter(b => b.ingredientId === id).reduce((sum, b) => sum + b.count, 0) / d.ingredients.filter(other => other === id).length)))} порц.</p>)}
    <p>Кошик: {money(total)}{saved > 0 && <strong> · Знижка: {money(saved)}</strong>} · Залишиться: {money(cash - total)}</p><button data-hinted={(hinted !== null && total > 0) || undefined} disabled={data.pending || !total || total > cash} onClick={event => { if (event.detail <= 1) session.purchaseBasket(); }}>Купити запаси</button>
  </div>;
}
