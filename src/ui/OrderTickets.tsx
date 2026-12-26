import { useState } from 'react';
import { agree } from '../content/dishes';
import type { Ticket, TicketState } from '../core/orders';
import { findEntry } from '../core/room';
import { useDishOf } from './familyBook';
import { swapText } from './swaps';

const stateNames: Record<TicketState, string> = {
  waiting: 'Чекає', prepared: 'Заготовка', cooking: 'Готується', ready: 'Готова', pass: 'На видачі', eating: 'Їсть', paying: 'Платить',
};
/** An order can be refused until its dish is served. */
const refusable: ReadonlySet<TicketState> = new Set<TicketState>(['waiting', 'prepared', 'cooking', 'ready', 'pass']);

/** One row per order, in cooking priority: the table, the whole dish and the next step; the price is only read out. «Відмовити» asks once more before the guest is sent away. */
export function OrderTickets({ tickets, refuse, prioritize, warn }: { tickets: readonly Ticket[]; refuse: (orderId: string) => void; prioritize: (orderId: string) => void; warn: (orderId: string) => void }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const dishOf = useDishOf();
  return <ul className="tickets" aria-label="Замовлення">{tickets.map(({ id, dishId, priceMinor, tableId, state, next, warning, swapped }) => {
    const found = dishOf(dishId)!;
    const dish = found.name;
    const stateName = state === 'ready' ? agree(found, 'Готова', 'Готовий') : stateNames[state];
    const where = tableId ? `стіл ${tableId.split('-')[1]} · ${priceMinor / 100} ₴` : `${priceMinor / 100} ₴`;
    const canRefuse = refusable.has(state);
    const warned = warning === 'done' ? ' · попереджено' : '';
    const swap = swapped ? swapText(swapped) : '';
    const label = `${dish}, ${where}: ${stateName}${warned}${swap && `. Заміна: ${swap}`}`;
    return <li key={id} className={`ticket ticket-${state}`} aria-label={label}>
      {canRefuse && confirming === id
        // «Ні» takes the place of «Відмовити», so a double tap refuses nobody.
        ? <><button type="button" className="ticket-confirm" onClick={() => { setConfirming(null); refuse(id); }}>Так, відмовити</button><button type="button" onClick={() => setConfirming(null)}>Ні</button></>
        : <><button type="button" className="ticket-text" onClick={() => prioritize(id)} aria-label={`${label}. ${next}. На початок черги`}><span>{tableId ? `${findEntry(tableId)!.name} · ${dish}` : dish}</span><span><strong>{next}</strong>{warned}</span>{swap && <span className="ticket-swap">{swap}</span>}</button>{
          // Stays in its place, disabled, while Міра is on the way.
          (warning === 'offer' || warning === 'going') && <button type="button" className="ticket-warn" disabled={warning === 'going'} onClick={() => warn(id)}>{warning === 'going' ? 'Міра йде' : 'Попередити'}</button>}{canRefuse && <button type="button" onClick={() => setConfirming(id)}>Відмовити</button>}</>}
    </li>;
  })}</ul>;
}
