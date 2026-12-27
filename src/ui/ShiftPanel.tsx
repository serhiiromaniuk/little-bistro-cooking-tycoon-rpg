import { TICKS_PER_GAME_MINUTE } from '../core/clock';
import { CLOSING_TICKS } from '../core/day';
import { EARLY_CLOSE_SCORE } from '../core/reviews';
import type { ShiftOffer } from '../app/session';

export interface ShiftChooser { offer: ShiftOffer; setSeating: (stopped: boolean) => void; closeEarly: () => void }

/** D05: Mira's two ways to end the rush, each with its price above the button. */
export function ShiftPanel({ offer: { stopped, leaving, orders }, setSeating, closeEarly, close }: ShiftChooser & { close: () => void }) {
  return <section className="shift-panel" aria-label="Кінець зміни">
    <div className="shift-head"><h2>Дайте мені п’ять хвилин</h2><button type="button" aria-label="Закрити" onClick={close}>✕</button></div>
    <div className="shift-choice">
      <div className="shift-price"><p><strong>Повна посадка.</strong> Нові гості читають табличку й ідуть без відгуку, але й без оплати. Її можна зняти будь-коли.</p></div>
      {/* The button changes under the finger, so the second half of a double tap must not undo the first. */}
      <button type="button" aria-pressed={stopped} onClick={event => { if (event.detail <= 1) setSeating(!stopped); }}>{stopped ? 'Зняти табличку' : 'Повісити табличку'}</button>
    </div>
    <div className="shift-choice">
      <div className="shift-price"><p><strong>Відгук про надійність: {EARLY_CLOSE_SCORE} зі 100</strong>, рейтинг упаде. Без замовлення підуть: {leaving}. Прийняті замовлення ({orders}) ще можна віддати за {CLOSING_TICKS / TICKS_PER_GAME_MINUTE} хв.</p></div>
      <button type="button" onClick={event => { if (event.detail <= 1) closeEarly(); }}>Зачинити раніше</button>
    </div>
  </section>;
}
