import { tagNames } from '../content/dishes';
import { Portrait } from './Portrait';
import { useDishOf } from './familyBook';
import { guestTypes } from '../content/guests';
import { firstLook } from '../content/looks';
import { BOOK_DAYS, isCheapVisit, isFastVisit, MAX_LOYALTY, nextVisitDay, typical } from '../core/book';
import { DISTRICT_FROM_DAY } from '../core/district';
import type { BistroData, NightData } from './NightScreen';

export function BookTab({ data }: { data: NightData & Partial<Pick<BistroData, 'phase'>> }) {
  const dishOf = useDishOf();
  // Only the daytime data names its phase: then the next visit may still be today.
  const from = data.phase ? data.day : data.day + 1;
  return <div className="night-panel book-tab">
    <h3>Книга гостей</h3><p>Спостереження Міри про гостей та їхні вподобання.</p>
    {/* The critic has a page only once they have been served. */}
    {guestTypes.filter(guest => guest.id === 'critic' || guest.id === 'oksana' || guest.id === 'taras' ? data.book.visits[guest.id] : guest.openingWeight + guest.weight > 0 || data.day >= DISTRICT_FROM_DAY).map(guest => {
      const facts = Object.entries(guest.factLines);
      const known = facts.filter(([kind]) => data.book.facts[`${guest.id}:${kind}`]);
      return <section key={guest.id} aria-label={guest.name}>
        <div className="portrait-head"><Portrait who={firstLook(guest.id)} /><div>
          <h3>{guest.name}</h3>
          <p>«{guest.line}»</p>
        </div></div>
        {guest.id === 'regular' && <>
          <p>Лояльність: {data.regular.loyalty} з {MAX_LOYALTY} · добрий візит додає, поганий забирає</p>
          <p>{data.regular.favorite ? `Як завжди: ${dishOf(data.regular.favorite)!.name}` : 'Ще не знаємо, що тут «як завжди».'}</p>
          <p>Зазирне: день {nextVisitDay(data.regular, from)}</p>
        </>}
        <p>Обслужено: {data.book.visits[guest.id] ?? 0} · Невідомих фактів: {facts.length - known.length}</p>
        {data.skills.includes('D02') && <details>
          <summary>Замовлення та вподобання</summary>
          {guest.likes.length > 0 && <p>Улюблені смаки: {guest.likes.map(tag => tagNames[tag]).join(', ')}</p>}
          {(() => {
            const totals = data.book.totals[guest.id];
            const dishes = Object.entries(totals?.dishes ?? {});
            const orders = data.book.orders.filter(order => order.type === guest.id);
            return <>
              <p>Замовлень: {dishes.reduce((sum, [, count]) => sum + count, 0)} · Недорогих: {totals?.cheap ?? 0} · Швидко подано: {totals?.fast ?? 0}</p>
              {dishes.map(([id, count]) => <p key={id}>{dishOf(id)?.name}: {count}</p>)}
              {orders.length > 0 && <p>Окремі замовлення за останні {BOOK_DAYS} днів:</p>}
              {orders.length > 0 && <ul>{orders.map(order => <li key={order.id}>День {order.day}: {dishOf(order.dishId)?.name} · {order.priceMinor / 100} ₴ з бюджету {order.budgetMinor / 100} ₴{isCheapVisit(order) ? ' · недорого' : ''}{order.servedTick !== null ? ` · подано за ${(order.servedTick - order.orderedTick) / 10} с` : ' · не подано'}{isFastVisit(order) ? ' · швидко' : ''}</li>)}</ul>}
            </>;
          })()}
        </details>}
        {known.length === 0 ? <p>Спостережень ще немає.</p> : <><h4>Спостереження</h4><ul>{known.map(([kind, line]) => {
          const id = `${guest.id}:${kind}`;
          const fact = data.book.facts[id]!;
          return <li key={id}>{line} · день {fact.day} · спостережень: {fact.count}{typical(data.book, id) ? ' · типово' : ''}</li>;
        })}</ul></>}
      </section>;
    })}
  </div>;
}
