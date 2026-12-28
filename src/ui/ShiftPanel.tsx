import { TICKS_PER_GAME_MINUTE } from '../core/clock';
import { CLOSING_TICKS } from '../core/day';
import { EARLY_CLOSE_SCORE } from '../core/reviews';
import { PASS_PLACES } from '../core/state';
import type { ReactNode } from 'react';
import type { ShiftOffer } from '../app/session';
import type { Notice } from './notices';
import { Button, Card, Chip, Panel } from './parts';
import { useDishOf } from './familyBook';

export interface ShiftChooser { offer: ShiftOffer; setSeating: (stopped: boolean) => void; closeEarly: () => void }

/** D05: Mira's two ways to end the rush, each with its price above the button. */
function ShiftChoices({ offer: { stopped, leaving, orders }, setSeating, closeEarly }: ShiftChooser) {
  return <section className="shift-choices" aria-label="Кінець зміни">
    <div className="shift-choice">
      <p><strong>Повна посадка.</strong> Нові гості читають табличку й ідуть без відгуку, але й без оплати. Її можна зняти будь-коли.</p>
      {/* The button changes under the finger, so the second half of a double tap must not undo the first. */}
      <Button aria-pressed={stopped} onClick={event => { if (event.detail <= 1) setSeating(!stopped); }}>{stopped ? 'Зняти табличку' : 'Повісити табличку'}</Button>
    </div>
    <div className="shift-choice">
      <p><strong>Відгук про надійність: {EARLY_CLOSE_SCORE} зі 100</strong>, рейтинг упаде. Без замовлення підуть: {leaving}. Прийняті замовлення ({orders}) ще можна віддати за {CLOSING_TICKS / TICKS_PER_GAME_MINUTE} хв.</p>
      <Button tone="danger" onClick={event => { if (event.detail <= 1) closeEarly(); }}>Зачинити раніше</Button>
    </div>
  </section>;
}

export function ShiftPanel({ day, serviceEnd, served, lost, pass, stopList, notices, shift, story, close, places }: {
  day: number; serviceEnd: string | null; served: number; lost: number; pass: number; stopList: readonly string[];
  notices: readonly Notice[]; shift: ShiftChooser | null; story?: ReactNode; close: () => void; places: () => void;
}) {
  const dishOf = useDishOf();
  return <Panel title={`День ${day}`} className="shift-panel" close={close}>
    <Card>
      {serviceEnd && <p><strong>Зміна</strong> · 09:00–{serviceEnd}</p>}
      <div className="day-stats"><Chip>{served} обслужено</Chip><Chip>{lost} пішло</Chip><Chip>Видача {pass}/{PASS_PLACES}</Chip></div>
      <p><strong>Стоп-лист</strong> · {stopList.map(id => dishOf(id)!.name).join(', ') || 'Порожній'}</p>
    </Card>
    {notices.length > 0 && <Card>
      <ul className="day-notices">{notices.map(({ id, urgency, reason }) => <li key={id}>
        {urgency === 'critical' && <strong>Терміново · </strong>}{reason}
      </li>)}</ul>
    </Card>}
    <Button onClick={places}>Місця й дії</Button>
    {shift && <ShiftChoices {...shift} />}
    {story}
  </Panel>;
}
