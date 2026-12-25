import { useState } from 'react';
import { agree, findDish } from '../content/dishes';
import type { Ticket, TicketState } from '../core/orders';

const stateNames: Record<TicketState, string> = {
  waiting: 'Чекає', cooking: 'Готується', ready: 'Готова', pass: 'На видачі', eating: 'Їсть', paying: 'Платить',
};
/** An order can be refused until its dish is served. */
const refusable: ReadonlySet<TicketState> = new Set<TicketState>(['waiting', 'cooking', 'ready', 'pass']);

/** One row per order, in cooking priority. «Відмовити» asks once more before the guest is sent away. */
export function OrderTickets({ tickets, refuse, prioritize }: { tickets: readonly Ticket[]; refuse: (orderId: string) => void; prioritize: (orderId: string) => void }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  return <ul className="tickets" aria-label="Замовлення">{tickets.map(({ id, dishId, priceMinor, tableId, state, next }) => {
    const found = findDish(dishId)!;
    const dish = found.name;
    const stateName = state === 'ready' ? agree(found, 'Готова', 'Готовий') : stateNames[state];
    const where = tableId ? `стіл ${tableId.split('-')[1]} · ${priceMinor / 100} ₴` : `${priceMinor / 100} ₴`;
    const canRefuse = refusable.has(state);
    return <li key={id} className={`ticket ticket-${state}`} aria-label={`${dish}, ${where}: ${stateName}`}>
      {canRefuse && confirming === id
        // «Ні» takes the place of «Відмовити», so a double tap refuses nobody.
        ? <><button type="button" className="ticket-confirm" onClick={() => { setConfirming(null); refuse(id); }}>Так, відмовити</button><button type="button" onClick={() => setConfirming(null)}>Ні</button></>
        : <><button type="button" className="ticket-text" onClick={() => prioritize(id)} aria-label={`${dish}, ${where}: ${stateName}. ${next}. На початок черги`}>{dish} · {where}<span><strong>{next}</strong></span></button>{canRefuse && <button type="button" onClick={() => setConfirming(id)}>Відмовити</button>}</>}
    </li>;
  })}</ul>;
}
