import { dishes, findDish } from '../content/dishes';
import { ingredients } from '../content/ingredients';
import { knownDishes } from '../core/items';
import { BULK_COUNT, expiryOf, goodOn, holdsSupplies, MAX_LINE_COUNT, unitPrice } from '../core/stock';
import type { Session } from '../app/session';
import { money, type NightData } from './NightScreen';

/** The paid units of one ingredient by the last day they are good, soonest first. */
function dates(batches: NightData['batches']): [day: number, count: number][] {
  const byDay = new Map<number, number>();
  for (const { expiresDay, count } of batches) if (expiresDay !== null && count) byDay.set(expiresDay, (byDay.get(expiresDay) ?? 0) + count);
  return [...byDay].sort(([a], [b]) => a - b);
}

export function StockTab({ data, cash, session, hinted }: { data: NightData; cash: number; session: Session; hinted: string | null }) {
  const bulk = data.skills.includes('D07');
  const total = data.basket.reduce((sum, line) => sum + line.count * unitPrice(line.ingredientId, line.count, data.skills), 0);
  const saved = data.basket.reduce((sum, line) => sum + line.count * unitPrice(line.ingredientId, line.count, []), 0) - total;
  // What is on its last day tonight is gone by morning, so tomorrow cannot count on it.
  const kept = goodOn(data.batches, data.day + 1);
  const spoiling: { id: string; amount: string; costMinor: number }[] = ingredients.flatMap(({ id, name }) => {
    const lost = data.batches.filter(b => b.ingredientId === id && !kept.includes(b));
    const units = lost.reduce((sum, b) => sum + b.count, 0);
    return units ? [{ id, amount: `${name} — ${units} шт.`, costMinor: lost.reduce((sum, b) => sum + b.count * b.unitCostMinor, 0) }] : [];
  });
  const expiring = [...spoiling, ...data.preps.filter(prep => prep.lastDay <= data.day).map(({ id, dishId, costsMinor }) =>
    ({ id, amount: `${findDish(dishId)!.name} (заготовка) — порцій: ${costsMinor.length}.`, costMinor: costsMinor.reduce((sum, cost) => sum + cost, 0) }))];
  // What only an unbought book cooks with is not offered, unless some of it is still here.
  const listed = ingredients.filter(({ id }) => data.batches.some(b => b.ingredientId === id && b.count)
    || dishes.some(dish => (!dish.book || data.items.includes(dish.book)) && dish.ingredients.includes(id)));
  return <div className="night-panel"><h3>Запаси та кошик</h3>
    {expiring.length > 0 && <p className="stock-warning" role="status">⚠ До ранку викинуть: {expiring.map(({ amount }) => amount).join(', ')} Списання: {money(expiring.reduce((sum, line) => sum + line.costMinor, 0))}.</p>}
    {holdsSupplies(data.batches) && <p role="status">Аварійні продукти безкоштовні: витрачаються першими, а залишок зникне після закриття.</p>}
    {data.preps.length > 0 && <section className="night-preps" aria-label="Заготовки в контейнерах">
      <h3>Заготовки в контейнерах</h3>
      <ul>{data.preps.map(({ id, dishId, costsMinor, lastDay }) => <li key={id}>
        <strong>{findDish(dishId)!.name}</strong> · порцій: {costsMinor.length} · {lastDay > data.day ? `завтра (День ${lastDay}) останній день` : <mark>⚠ викинуть до ранку</mark>}
      </li>)}</ul>
    </section>}
    {listed.map(i => { const count = data.basket.find(line => line.ingredientId === i.id)?.count ?? 0; const stock = data.batches.filter(b => b.ingredientId === i.id).reduce((sum, b) => sum + b.count, 0); const free = data.batches.filter(b => b.ingredientId === i.id && b.emergency).reduce((sum, b) => sum + b.count, 0); const price = unitPrice(i.id, count, data.skills); const until = expiryOf(i.id, data.day); const held = dates(data.batches.filter(b => b.ingredientId === i.id)); return <div className="night-row" key={i.id}><span>{i.name}: {stock}{free > 0 && <> (з них аварійних: {free})</>} · {money(price)} / шт.{price < i.unitCostMinor ? <strong> замість {money(i.unitCostMinor)}</strong> : bulk && <small> · від {BULK_COUNT} шт. {money(unitPrice(i.id, BULK_COUNT, data.skills))}</small>}<small className="stock-dates">{until === null ? 'Не псується' : <>{held.map(([day, units]) => day > data.day ? <span key={day}>{units} шт. до Дня {day} · </span> : <strong key={day}>⚠ {units} шт. викинуть до ранку · </strong>)}нове — до Дня {until}</>}</small></span><div className="basket-controls"><button aria-label={`Менше: ${i.name}`} disabled={data.pending || !count} onClick={() => session.changeBasket(i.id, -1)}>−</button><span>{count}</span><button aria-label={`Більше: ${i.name}`} data-hinted={(hinted === i.id && !count) || undefined} disabled={data.pending || count >= MAX_LINE_COUNT} onClick={() => session.changeBasket(i.id, 1)}>+</button></div></div>; })}
    <h3>Порції з наявних запасів</h3>{expiring.length > 0 && <p>Без того, що викинуть до ранку.</p>}{knownDishes({ day: data.day, phase: 'night', items: data.items }).map(d => <p key={d.id}>{d.name}: {Math.min(...d.ingredients.map(id => Math.floor(kept.filter(b => b.ingredientId === id).reduce((sum, b) => sum + b.count, 0) / d.ingredients.filter(other => other === id).length)))} порц.</p>)}
    <p>Кошик: {money(total)}{saved > 0 && <strong> · Знижка: {money(saved)}</strong>} · Залишиться: {money(cash - total)}</p><button data-hinted={(hinted !== null && total > 0) || undefined} disabled={data.pending || !total || total > cash} onClick={event => { if (event.detail <= 1) session.purchaseBasket(); }}>Купити запаси</button>
  </div>;
}
