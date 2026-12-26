import { money } from '../content/money';
import type { RepairOffer } from '../app/session';

export type RepairChooser = { offer: RepairOffer; pay: () => void };

/** Today's breakdown and its price (T36). It stays optional: the fault lasts only its day. */
export function RepairPanel({ offer, pay, close }: RepairChooser & { close: () => void }) {
  return <section className="repair-panel" aria-label="Ремонт">
    <h2>{offer.headline}</h2>
    <p>{offer.stillWorks}</p>
    <p>Після ремонту все працює одразу. Без нього поломка мине до завтра.</p>
    {!offer.affordable && <p>У касі бракує грошей.</p>}
    <div>
      <button type="button" disabled={!offer.affordable} onClick={pay}>Полагодити · {money(offer.costMinor)}</button>
      <button type="button" onClick={close}>Закрити</button>
    </div>
  </section>;
}
