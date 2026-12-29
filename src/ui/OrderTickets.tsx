import { useState } from 'react';
import { agree, type Dish } from '../content/dishes';
import { guestTypes } from '../content/guests';
import { money } from '../content/money';
import type { Ticket, TicketState } from '../core/orders';
import { findEntry } from '../core/room';
import { useDishOf } from './familyBook';
import { HudIcon } from './HudArt';
import { Button, Card, Meter, Panel } from './parts';
import { swapText } from './swaps';

const stateNames: Record<TicketState, string> = {
  waiting: 'Чекає', prepared: 'Заготовка', cooking: 'Готується', ready: 'Готова', pass: 'На видачі', eating: 'Їсть', paying: 'Платить',
};
/** An order can be refused until its dish is served. */
const refusable: ReadonlySet<TicketState> = new Set<TicketState>(['waiting', 'prepared', 'cooking', 'ready', 'pass']);
/** The column holds at most this many whole tickets; the rest wait behind «+N». */
export const TICKETS_SHOWN = 3;

/** The words of one ticket, for the card, the list and the panel. */
function describe(ticket: Ticket, found: Dish) {
  const { priceMinor, tableId, state, next, warning, swapped, patience, call, who } = ticket;
  const dish = found.name;
  const stateName = state === 'ready' ? agree(found, 'Готова', 'Готовий') : stateNames[state];
  const where = tableId ? `стіл ${tableId.split('-')[1]} · ${money(priceMinor)}` : money(priceMinor);
  const swap = swapped ? swapText(swapped) : '';
  const label = `${dish}, ${where}: ${stateName}${warning === 'done' ? ' · попереджено' : ''}${swap && `. Заміна: ${swap}`}`;
  // The first ticket names its step and table, or why it waits.
  const says = call?.line ?? next;
  const spoken = [label, says, who, patience !== null && `Терпіння ${patience}%`].filter(Boolean).join('. ');
  // A guest without a table is on the way to the desk.
  const table = tableId ? findEntry(tableId)!.name : 'Каса';
  return { dish, stateName, swap, label, says, spoken, table, impatient: patience !== null && patience < 25 };
}

/** The column: number, dish picture, table and patience. Only the first also says its next step or its reason. */
export function OrderTickets({ tickets, shown, open, showAll }: { tickets: readonly Ticket[]; shown: number; open: (orderId: string, button: HTMLButtonElement) => void; showAll: (button: HTMLButtonElement) => void }) {
  const dishOf = useDishOf();
  const more = tickets.length - shown;
  return <ul className="tickets" aria-label="Замовлення">
    {tickets.slice(0, shown).map((ticket, index) => {
      const { id, dishId, state, number, patience, call, next } = ticket;
      const { label, spoken, table, impatient } = describe(ticket, dishOf(dishId)!);
      return <li key={id} className={`ticket ticket-${state}${impatient ? ' ticket-impatient' : ''}${index === 0 ? ' ticket-first' : ''}`} aria-label={label}>
        <Button className="ticket-open" aria-haspopup="dialog" aria-label={spoken} onClick={event => open(id, event.currentTarget)}>
          <span className="ticket-head">
            {number !== null && <span className="ticket-number">{number}</span>}
            <HudIcon of="dish" id={dishId} />
            <span className="ticket-table">{table}</span>
            {impatient && <span className="ticket-alert">⚠</span>}
          </span>
          {/* The table stands above, so the step does not repeat it. */}
          {index === 0 && <span className="ticket-next"><strong>{call?.words ?? next}</strong></span>}
          {patience !== null && <Meter value={patience} />}
        </Button>
      </li>;
    })}
    {more > 0 && <li className="ticket-more"><Button aria-haspopup="dialog" aria-label={`Ще замовлень: ${more}`} onClick={event => showAll(event.currentTarget)}>+{more}</Button></li>}
  </ul>;
}

/** Every open order, with its dish in words. */
export function OrdersPanel({ tickets, open, close }: { tickets: readonly Ticket[]; open: (orderId: string) => void; close: () => void }) {
  const dishOf = useDishOf();
  return <Panel title="Замовлення" className="orders-panel" close={close}>
    <ul className="order-list">{tickets.map(ticket => {
      const { id, dishId, number, patience } = ticket;
      const { dish, stateName, spoken, table, impatient } = describe(ticket, dishOf(dishId)!);
      return <li key={id}><Button className="order-row" aria-label={spoken} onClick={() => open(id)}>
        <HudIcon of="dish" id={dishId} />
        <span><strong>{number !== null && `${number}. `}{dish}</strong><small>{table} · {stateName}{patience !== null && ` · ${impatient ? '⚠ ' : ''}${patience}%`}</small></span>
      </Button></li>;
    })}</ul>
  </Panel>;
}

/** What a tap on a ticket opens. «Відмовити» asks once more before the guest is sent away. */
export function TicketPanel({ ticket, close, refuse, prioritize, warn }: { ticket: Ticket; close: () => void; refuse: (orderId: string) => void; prioritize: (orderId: string) => void; warn: (orderId: string) => void }) {
  const [confirming, setConfirming] = useState(false);
  const dishOf = useDishOf();
  const { id, guestType, priceMinor, state, warning, number, patience, who } = ticket;
  const { dish, swap, says, table, impatient } = describe(ticket, dishOf(ticket.dishId)!);
  const canRefuse = refusable.has(state);
  const act = (run: (orderId: string) => void) => { close(); run(id); };
  return <Panel title={`${table} · ${dish}`} className="ticket-panel" close={close}>
    <Card>
      <p><HudIcon of="dish" id={ticket.dishId} />{guestTypes.find(type => type.id === guestType)!.name} · {money(priceMinor)}{patience !== null && <> · {impatient && '⚠ '}Терпіння: {patience}%</>}</p>
      <p><strong>{says}</strong>{who && ` · ${who}`}</p>
      {swap && <p className="ticket-swap">Заміна: {swap}</p>}
      {warning === 'done' && <p>Гостя попереджено</p>}
    </Card>
    {canRefuse && <div className="ticket-buttons">
      {confirming
        // «Ні» takes the place of «Відмовити», so a double tap refuses nobody.
        ? <><Button tone="danger" className="ticket-confirm" onClick={() => act(refuse)}>Так, відмовити</Button><Button key="refuse" className="ticket-refuse" onClick={() => setConfirming(false)}>Ні</Button></>
        : <>
          <Button className="ticket-first-button" disabled={number === 1} onClick={() => act(prioritize)}>Першим</Button>
          {/* Stays in its place, disabled, while Mira is on the way. */}
          {(warning === 'offer' || warning === 'going') && <Button className="ticket-warn" disabled={warning === 'going'} onClick={() => act(warn)}>{warning === 'going' ? 'Міра йде' : 'Попередити'}</Button>}
          <Button key="refuse" className="ticket-refuse" onClick={() => setConfirming(true)}>Відмовити</Button>
        </>}
    </div>}
  </Panel>;
}
