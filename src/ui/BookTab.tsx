import { findDish, tagNames } from '../content/dishes';
import { guestTypes } from '../content/guests';
import { isCheapVisit, isFastVisit, typical } from '../core/book';
import type { NightData } from './NightScreen';

export function BookTab({ data }: { data: NightData }) {
  if (!data.skills.includes('D01')) return <div className="night-panel"><p>Книгу гостей відкриває навичка Міри «Цікаві спостереження».</p></div>;
  return <div className="night-panel book-tab">
    {guestTypes.map(guest => {
      const facts = Object.entries(guest.factLines);
      const known = facts.filter(([kind]) => data.book.facts[`${guest.id}:${kind}`]);
      return <section key={guest.id}>
        <h3>{guest.name}</h3>
        <p>«{guest.line}»</p>
        <p>Обслужено: {data.book.visits[guest.id] ?? 0} · Невідомих фактів: {facts.length - known.length}</p>
        {data.skills.includes('D02') && <details>
          <summary>Замовлення та вподобання</summary>
          <p>Улюблені смаки: {guest.likes.map(tag => tagNames[tag]).join(', ')}</p>
          {(() => {
            const orders = data.book.orders.filter(order => order.type === guest.id);
            return <>
              <p>Замовлень: {orders.length} · Недорогих: {orders.filter(order => isCheapVisit(order)).length} · Швидко подано: {orders.filter(order => isFastVisit(order)).length}</p>
              {Array.from(new Set(orders.map(order => order.dishId))).map(id => <p key={id}>{findDish(id)?.name}: {orders.filter(order => order.dishId === id).length}</p>)}
              {orders.length > 0 && <ul>{orders.map(order => <li key={order.id}>День {order.day}: {findDish(order.dishId)?.name} · {order.priceMinor / 100} ₴ з бюджету {order.budgetMinor / 100} ₴{isCheapVisit(order) ? ' · недорого' : ''}{order.servedTick !== null ? ` · подано за ${(order.servedTick - order.orderedTick) / 10} с` : ' · не подано'}{isFastVisit(order) ? ' · швидко' : ''}</li>)}</ul>}
            </>;
          })()}
        </details>}
        {known.length === 0 ? <p>Спостережень ще немає.</p> : <ul>{known.map(([kind, line]) => {
          const id = `${guest.id}:${kind}`;
          const fact = data.book.facts[id]!;
          return <li key={id}>{line} · день {fact.day} · спостережень: {fact.count}{typical(data.book, id) ? ' · типово' : ''}</li>;
        })}</ul>}
      </section>;
    })}
  </div>;
}
