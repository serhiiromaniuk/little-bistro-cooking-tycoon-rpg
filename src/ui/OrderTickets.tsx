import { useState } from 'react';
import { agree } from '../content/dishes';
import type { Ticket, TicketState } from '../core/orders';
import { findEntry } from '../core/room';
import { useDishOf } from './familyBook';
import { HudIcon } from './HudArt';
import { swapText } from './swaps';

const stateNames: Record<TicketState, string> = {
  waiting: 'Чекає', prepared: 'Заготовка', cooking: 'Готується', ready: 'Готова', pass: 'На видачі', eating: 'Їсть', paying: 'Платить',
};
/** An order can be refused until its dish is served. */
const refusable: ReadonlySet<TicketState> = new Set<TicketState>(['waiting', 'prepared', 'cooking', 'ready', 'pass']);

/** One row per order, in cooking priority: the table, the whole dish and the next step; the price is only read out. «Відмовити» asks once more before the guest is sent away. */
export function OrderTickets({ tickets, refuse, prioritize, warn }: { tickets: readonly Ticket[]; refuse: (orderId: string) => void; prioritize: (orderId: string) => void; warn: (orderId: string) => void }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [actions, setActions] = useState<string | null>(null);
  const dishOf = useDishOf();
  return <ul className="tickets" aria-label="Замовлення">{tickets.map(({ id, dishId, priceMinor, tableId, state, next, warning, swapped, number, patience, who, call }) => {
    // The first ticket names its step and table, or why it waits.
    const says = call?.line ?? next;
    const found = dishOf(dishId)!;
    const dish = found.name;
    const stateName = state === 'ready' ? agree(found, 'Готова', 'Готовий') : stateNames[state];
    const where = tableId ? `стіл ${tableId.split('-')[1]} · ${priceMinor / 100} ₴` : `${priceMinor / 100} ₴`;
    const canRefuse = refusable.has(state);
    const warned = warning === 'done' ? ' · попереджено' : '';
    const swap = swapped ? swapText(swapped) : '';
    const label = `${dish}, ${where}: ${stateName}${warned}${swap && `. Заміна: ${swap}`}`;
    const impatient = patience !== null && patience < 25;
    const waits = [who, patience !== null && `${impatient ? '⚠ ' : ''}Терпіння: ${patience}%`].filter(Boolean).join(' · ');
    return <li key={id} className={`ticket ticket-${state}${impatient ? ' ticket-impatient' : ''}${number === 1 ? ' ticket-first' : ''}`} aria-label={label}>
      {canRefuse && confirming === id
        // «Ні» takes the place of «Відмовити», so a double tap refuses nobody.
        ? <><button type="button" className="ticket-confirm" onClick={() => { setConfirming(null); refuse(id); }}>Так, відмовити</button><button type="button" onClick={() => setConfirming(null)}>Ні</button></>
        : <><div className="ticket-text" aria-label={`${label}. ${says}${who ? `. ${who}` : ''}${patience !== null ? `. Терпіння ${patience}%` : ''}`}><HudIcon of="dish" id={dishId} /><span>{number !== null && `${number}. `}{tableId ? `${findEntry(tableId)!.name} · ${dish}` : dish}</span><span className="ticket-next"><strong>{says}</strong>{warned}</span>{waits && <span className="ticket-waits">{waits}</span>}{swap && <span className="ticket-swap">{swap}</span>}</div>
          {canRefuse && <>
            <button type="button" className="ticket-actions" aria-expanded={actions === id} onClick={() => setActions(actions === id ? null : id)}>Дії</button>
            <div className="ticket-buttons" data-open={actions === id}>
              <button type="button" onClick={(event) => {
                setActions(null);
                // The ticket moves to the top, so the list goes there too.
                event.currentTarget.closest('ul')!.scrollTop = 0;
                prioritize(id);
              }} aria-label={`Першим: ${label}`}>Першим</button>
              {/* Stays in its place, disabled, while Mira is on the way. */}
              {(warning === 'offer' || warning === 'going') && <button type="button" className="ticket-warn" disabled={warning === 'going'} onClick={() => { setActions(null); warn(id); }}>{warning === 'going' ? 'Міра йде' : 'Попередити'}</button>}
              <button type="button" onClick={() => { setActions(null); setConfirming(id); }}>Відмовити</button>
            </div>
          </>}
        </>}
    </li>;
  })}</ul>;
}
