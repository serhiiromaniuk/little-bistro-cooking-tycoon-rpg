import { guestTypes } from '../content/guests';
import { typical } from '../core/book';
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
        {known.length === 0 ? <p>Спостережень ще немає.</p> : <ul>{known.map(([kind, line]) => {
          const id = `${guest.id}:${kind}`;
          const fact = data.book.facts[id]!;
          return <li key={id}>{line} · день {fact.day} · спостережень: {fact.count}{typical(data.book, id) ? ' · типово' : ''}</li>;
        })}</ul>}
      </section>;
    })}
  </div>;
}
