import { money } from '../content/money';
import type { RepairOffer } from '../app/session';
import { Button, Card, Panel } from './parts';

export type RepairChooser = { offer: RepairOffer; pay: () => void; patch: () => void };

/** Today's breakdown and its price (T36). It stays optional: the fault lasts only its day. */
export function RepairPanel({ offer, pay, patch, close }: RepairChooser & { close: () => void }) {
  return <Panel className="repair-panel" title="Ремонт" close={close}>
    <Card>
      <strong>{offer.headline}</strong>
      <p>{offer.stillWorks}</p>
      {offer.kept && <p>{offer.kept}</p>}
      <p>Після ремонту все працює одразу. Без нього поломка мине до завтра.</p>
      {!offer.affordable && <p>У касі бракує грошей.</p>}
    </Card>
    <Button tone="main" disabled={!offer.affordable} onClick={pay}>Полагодити · {money(offer.costMinor)}</Button>
    {offer.patch && <Button disabled={!offer.patch.affordable || offer.patch.left > 0} onClick={patch}>Тимчасово · {money(offer.patch.costMinor)}{offer.patch.left > 0 ? ` · залишилось ${offer.patch.left} хв` : ' · на 2 години'}</Button>}
  </Panel>;
}
