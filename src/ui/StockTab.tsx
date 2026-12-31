import { useEffect, useRef, useState } from 'react';
import { dishes, findDish } from '../content/dishes';
import { variants } from '../content/variants';
import { ingredients, type IngredientId } from '../content/ingredients';
import { suppliers, type Supplier, type SupplierId } from '../content/suppliers';
import { knownDishes } from '../core/items';
import { BULK_COUNT, goodOn, holdsSupplies, MAX_LINE_COUNT, missingForRecipes, stockOn } from '../core/stock';
import { listPrice, quoteFor, supplierExpiry, supplierPrice, type Quote } from '../core/suppliers';
import type { Session } from '../app/session';
import { money, type BistroData, type NightData } from './NightScreen';
import { Icon } from './Icon';
import { useDishOf } from './familyBook';

/** The paid units of one ingredient by the last day they are good, soonest first. */
function dates(batches: NightData['batches']): [day: number, count: number][] {
  const byDay = new Map<number, number>();
  for (const { expiresDay, count } of batches) if (expiresDay !== null && count) byDay.set(expiresDay, (byDay.get(expiresDay) ?? 0) + count);
  return [...byDay].sort(([a], [b]) => a - b);
}

const nameOf = (id: IngredientId) => ingredients.find(ingredient => ingredient.id === id)!.name;

function priceOf({ pricePercent }: Supplier): string {
  return pricePercent === 100 ? 'Звичайна ціна' : pricePercent < 100 ? `На ${100 - pricePercent}% дешевше` : `На ${pricePercent - 100}% дорожче`;
}

/** The three offers side by side: price, freshness and arrival, and what the basket costs there. */
function Suppliers({ quotes, chosen, filled, pending, choose }: { quotes: Quote[]; chosen: Supplier; filled: boolean; pending: boolean; choose: Session['chooseSupplier'] }) {
  return <section className="suppliers" aria-label="Постачальники">
    <div className="supplier-cards">{suppliers.map((supplier, i) => {
      const { deliveryDay, totalMinor, notSold } = quotes[i]!;
      return <button type="button" key={supplier.id} aria-pressed={supplier === chosen} disabled={pending} onClick={() => choose(supplier.id)}>
        <strong>{supplier.name}</strong>
        <span>{priceOf(supplier)}</span>
        <span>{supplier.freshDays ? `Свіжіше: +${supplier.freshDays} дні` : 'Звичайні строки'}</span>
        <span>Прибуде зранку Дня {deliveryDay}</span>
        {supplier.minOrderMinor > 0 && <span>Замовлення від {money(supplier.minOrderMinor)}</span>}
        {filled && <span>{notSold.length ? 'Не все продає' : `Кошик: ${money(totalMinor)}`}</span>}
      </button>;
    })}</div>
    <p>{chosen.about}</p>
  </section>;
}

export function StockTab({ data, cash, session, hinted }: { data: NightData; cash: number; session: Session; hinted: string | null }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const purchase = useRef<HTMLButtonElement>(null);
  const followHint = useRef<'pointer' | 'keyboard' | null>(null);
  const [openCards, setOpenCards] = useState<Set<string>>(() => new Set());
  const bulk = data.skills.includes('D07');
  const dishOf = useDishOf();
  const known = knownDishes({ ...data, phase: 'night' });
  const missing = missingForRecipes(data, known.filter(dish => data.menu.includes(dish.id)).map(dish => dish.ingredients), data.basket);
  // With the laboratory open, what a trial swaps in can be bought before any book cooks with it.
  const trials = data.skills.includes('J01') ? variants.filter(({ base }) => known.some(({ id }) => id === base)) : [];
  const supplier = suppliers.find(({ id }) => id === data.supplierId)!;
  const ordering = { day: data.day, skills: data.skills, cashMinor: cash };
  const quotes = suppliers.map(({ id }) => quoteFor(id, data.basket, ordering));
  const quote = quotes[suppliers.indexOf(supplier)]!;
  useEffect(() => {
    if (followHint.current && !data.pending && data.basket.some(line => line.ingredientId === hinted && line.count > 0)) {
      const keyboard = followHint.current === 'keyboard';
      followHint.current = null;
      purchase.current?.scrollIntoView({ block: 'nearest' });
      if (keyboard && !purchase.current?.disabled) purchase.current?.focus();
    }
  }, [data.basket, data.pending, hinted]);
  const total = quote.totalMinor;
  const saved = quote.lines.reduce((sum, line) => sum + line.count * listPrice(supplier.id, line.ingredientId), 0) - total;
  // What is on its last day tonight is gone by morning, so tomorrow cannot count on it.
  const kept = goodOn(data.batches, data.day + 1);
  const tomorrow = stockOn(data, data.day + 1);
  const arriving = data.deliveries.some(delivery => delivery.day === data.day + 1);
  const spoiling: { id: string; amount: string; costMinor: number }[] = ingredients.flatMap(({ id, name }) => {
    const lost = data.batches.filter(b => b.ingredientId === id && !kept.includes(b));
    const units = lost.reduce((sum, b) => sum + b.count, 0);
    return units ? [{ id, amount: `${name} — ${units} шт.`, costMinor: lost.reduce((sum, b) => sum + b.count * b.unitCostMinor, 0) }] : [];
  });
  const expiring = [...spoiling, ...data.preps.filter(prep => prep.lastDay <= data.day).map(({ id, dishId, costsMinor }) =>
    ({ id, amount: `${dishOf(dishId)!.name} (заготовка) — порцій: ${costsMinor.length}.`, costMinor: costsMinor.reduce((sum, cost) => sum + cost, 0) }))];
  // What only an unbought book cooks with is not offered, unless some of it is still here.
  const listed = ingredients.filter(({ id }) => data.batches.some(b => b.ingredientId === id && b.count)
    || dishes.some(dish => (!dish.book || data.items.includes(dish.book)) && dish.ingredients.includes(id))
    || data.lab.book.some(({ variantId }) => findDish(variantId)!.ingredients.includes(id))
    || trials.some(({ adds }) => adds === id));
  return <div className="night-panel"><h3 ref={heading} tabIndex={-1}>Запаси та кошик</h3>
    {expiring.length > 0 && <p className="stock-warning" role="status">⚠ До ранку викинуть: {expiring.map(({ amount }) => amount).join(', ')} Списання: {money(expiring.reduce((sum, line) => sum + line.costMinor, 0))}.</p>}
    {holdsSupplies(data.batches) && <p role="status">Аварійні продукти безкоштовні: витрачаються першими, а залишок зникне після закриття.</p>}
    {data.preps.length > 0 && <section className="night-preps" aria-label="Заготовки в контейнерах">
      <h3>Заготовки в контейнерах</h3>
      <ul>{data.preps.map(({ id, dishId, costsMinor, lastDay }) => <li key={id}>
        <Icon of="dish" id={dishId} /><strong>{dishOf(dishId)!.name}</strong> · порцій: {costsMinor.length} · {lastDay > data.day + 1 ? `зберігаються до Дня ${lastDay}` : lastDay > data.day ? `завтра (День ${lastDay}) останній день` : <mark>⚠ викинуть до ранку</mark>}
      </li>)}</ul>
    </section>}
    {data.deliveries.length > 0 && <section className="night-preps" aria-label="Замовлення в дорозі">
      <h3>Уже їде</h3>
      <ul>{data.deliveries.map(({ supplierId, day, batches }) => <li key={batches[0]!.id}>
        <strong>{suppliers.find(({ id }) => id === supplierId)!.name}</strong> · прибуде зранку Дня {day}: {batches.map(({ ingredientId, count }) => `${nameOf(ingredientId)} — ${count} шт.`).join(', ')}
      </li>)}</ul>
    </section>}
    <p>На чотири порції кожної страви в меню, з урахуванням завтрашніх запасів і кошика.</p>
    <button type="button" disabled={data.pending || missing.length === 0} onClick={() => { for (const line of missing) session.changeBasket(line.ingredientId, line.count); }}>Додати потрібні продукти до кошика</button>
    <Suppliers quotes={quotes} chosen={supplier} filled={data.basket.length > 0} pending={data.pending} choose={session.chooseSupplier} />
    {listed.map(i => {
      const count = data.basket.find(line => line.ingredientId === i.id)?.count ?? 0;
      const own = data.batches.filter(b => b.ingredientId === i.id);
      const stock = own.reduce((sum, b) => sum + b.count, 0);
      const free = own.reduce((sum, b) => b.emergency ? sum + b.count : sum, 0);
      const coming = data.deliveries.flatMap(delivery => delivery.batches).reduce((sum, b) => b.ingredientId === i.id ? sum + b.count : sum, 0);
      const sold = supplier.goods?.includes(i.id) ?? true;
      const list = listPrice(supplier.id, i.id);
      const price = supplierPrice(supplier.id, i.id, count, data.skills);
      const until = supplierExpiry(supplier.id, i.id, data.day);
      return <details className="item-card night-stock-card" key={i.id} onToggle={event => {
        const open = event.currentTarget.open;
        setOpenCards(previous => {
          if (previous.has(i.id) === open) return previous;
          const next = new Set(previous);
          if (open) next.add(i.id); else next.delete(i.id);
          return next;
        });
      }}><summary data-hinted={(hinted === i.id && !count && !openCards.has(i.id)) || undefined}><Icon of="ingredient" id={i.id} /><span><strong>{i.name}</strong>: {stock}{free > 0 && <> (з них аварійних: {free})</>}{coming > 0 && <> (у дорозі: {coming})</>} · {!sold ? <em>тут не продають</em> : <>
          {money(price)} / шт.{price < list ? <strong> замість {money(list)}</strong> : bulk && <small> · від {BULK_COUNT} шт. {money(supplierPrice(supplier.id, i.id, BULK_COUNT, data.skills))}</small>}{list !== i.unitCostMinor && <small> · на ринку {money(i.unitCostMinor)}</small>}
        </>} · Кошик: {count}</span></summary><div className="item-details"><small className="stock-dates">{dates(own).map(([day, units]) => day > data.day ? <span key={day}>{units} шт. до Дня {day} · </span> : <strong key={day}>⚠ {units} шт. викинуть до ранку · </strong>)}{until === null ? 'Не псується' : sold && <>нове — до Дня {until}</>}</small>
        <div className="basket-controls"><button aria-label={`Менше: ${i.name}`} disabled={data.pending || !count} onClick={() => session.changeBasket(i.id, -1)}>−</button><span>{count}</span><button aria-label={`Більше: ${i.name}`} data-hinted={(hinted === i.id && !count && openCards.has(i.id)) || undefined} disabled={data.pending || !sold || count >= MAX_LINE_COUNT} onClick={event => { if (hinted === i.id && !count) followHint.current = event.detail === 0 ? 'keyboard' : 'pointer'; session.changeBasket(i.id, 1); }}>+</button></div></div></details>;
    })}
    <h3>Порції з наявних запасів</h3>{expiring.length > 0 && <p>Без того, що викинуть до ранку.</p>}{arriving && <p>Разом із тим, що привезуть уранці.</p>}{known.map(d => <p className="portions" key={d.id}><Icon of="dish" id={d.id} />{d.name}: {Math.min(...d.ingredients.map(id => Math.floor(tomorrow.filter(b => b.ingredientId === id).reduce((sum, b) => sum + b.count, 0) / d.ingredients.filter(other => other === id).length)))} порц.</p>)}
    {supplier.minOrderMinor > 0 && <p role="status">Мінімальне замовлення: {money(supplier.minOrderMinor)}{quote.shortMinor > 0 ? <strong> · бракує ще {money(quote.shortMinor)}</strong> : ' · набрано'}{bulk && ' (рахується без знижки)'}</p>}
    {quote.notSold.length > 0 && <p className="stock-warning" role="status">{supplier.name} не продає: {quote.notSold.map(nameOf).join(', ')}. Прибери це з кошика або обери іншого постачальника.</p>}
    <p>Кошик: {money(total)}{saved > 0 && <strong> · Знижка: {money(saved)}</strong>} · {total > cash ? <strong>Не вистачає {money(total - cash)}</strong> : <>Залишиться: {money(cash - total)}</>}</p><button ref={purchase} data-hinted={(hinted !== null && data.basket.some(line => line.ingredientId === hinted && line.count > 0)) || undefined} disabled={data.pending || quote.rejection !== null} onClick={event => { if (event.detail <= 1) { if (event.detail === 0) heading.current?.focus(); session.purchaseBasket(); } }}>Купити запаси</button>
  </div>;
}

/** Stock usable today; deliveries are shown separately and supplier selection is local to the view. */
export function DayStockTab({ data, cash }: { data: BistroData; cash: number }) {
  const [supplierId, setSupplierId] = useState<SupplierId>(data.supplierId);
  const supplier = suppliers.find(item => item.id === supplierId)!;
  const usable = goodOn(data.batches, data.day);
  const known = knownDishes(data).filter(dish => data.menu.includes(dish.id));
  const dishOf = useDishOf();
  const quotes = suppliers.map(({ id }) => quoteFor(id, [], { day: data.day, skills: data.skills, cashMinor: cash }));
  return <div className="night-panel"><h3>Запаси сьогодні</h3>
    {data.preps.length > 0 && <section className="night-preps" aria-label="Заготовки в контейнерах"><h3>Заготовки в контейнерах</h3><ul>{data.preps.filter(prep => prep.lastDay >= data.day).map(prep => <li key={prep.id}><Icon of="dish" id={prep.dishId} /><strong>{dishOf(prep.dishId)!.name}</strong> · порцій: {prep.costsMinor.length} · до Дня {prep.lastDay}</li>)}</ul></section>}
    {data.deliveries.length > 0 && <section className="night-preps" aria-label="Замовлення в дорозі"><h3>Уже їде</h3><ul>{data.deliveries.map(({ supplierId: id, day, batches }) => <li key={batches[0]!.id}><strong>{suppliers.find(item => item.id === id)!.name}</strong> · прибуде зранку Дня {day}: {batches.map(batch => `${nameOf(batch.ingredientId)} — ${batch.count} шт.`).join(', ')}</li>)}</ul></section>}
    <Suppliers quotes={quotes} chosen={supplier} filled={false} pending={false} choose={setSupplierId} />
    {ingredients.filter(item => usable.some(batch => batch.ingredientId === item.id && batch.count > 0)).map(item => {
      const own = usable.filter(batch => batch.ingredientId === item.id);
      return <details className="item-card" key={item.id}><summary><Icon of="ingredient" id={item.id} /><span><strong>{item.name}: {own.reduce((sum, batch) => sum + batch.count, 0)}</strong> · {money(supplierPrice(supplier.id, item.id, 0, data.skills))} / шт.</span></summary><div className="item-details"><small className="stock-dates">{dates(own).map(([day, units]) => <span key={day}>{units} шт. до Дня {day} · </span>)}{dates(own).length === 0 && 'Не псується'}</small></div></details>;
    })}
    <h3>Порції з наявних запасів</h3>{known.map(dish => <p className="portions" key={dish.id}><Icon of="dish" id={dish.id} />{dish.name}: {Math.min(...dish.ingredients.map(id => Math.floor(usable.filter(batch => batch.ingredientId === id).reduce((sum, batch) => sum + batch.count, 0) / dish.ingredients.filter(other => other === id).length)))} порц.</p>)}
  </div>;
}
