import { useEffect, useRef } from 'react';
import { useDishOf } from './familyBook';
import { trapTab } from './parts';
import { money } from '../content/money';
import type { PrepOffer } from '../app/session';
import { portionSwapTexts } from './swaps';
import { HudIcon } from './HudArt';

export type PrepChooser = { offer: PrepOffer; choose: (dishId: string) => void; change: (delta: number) => void; confirm: () => void; close: () => void };

const portionForms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'порцію', few: 'порції' };
const counted = (count: number) => `${count} ${portionForms[new Intl.PluralRules('uk-UA').select(count)] ?? 'порцій'}`;
const seconds = (value: number) => `${value.toLocaleString('uk-UA')}\u00a0с`;

/** The board's chooser (TR §3.3 «T25 prep»): which dish to prepare ahead, how many and at what price. */
export function PrepPanel({ offer, choose, change, confirm, close }: PrepChooser) {
  const dishOf = useDishOf();
  const root = useRef<HTMLElement>(null);
  useEffect(() => { root.current!.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!.focus(); }, []);
  const { dishes, dishId, portions, freePlaces, more, costMinor, handSeconds, lastDay, refusal, swapped } = offer;
  return <section ref={root} className="prep-panel" role="dialog" aria-label="Заготовка" onKeyDown={event => {
    if (event.key === 'Escape') close();
    trapTab(event);
  }}>
    <div className="prep-dishes">
      <h2>Нарізати наперед</h2>
      {dishes.map(id => <button type="button" key={id} aria-pressed={id === dishId} onClick={() => choose(id)}><HudIcon of="dish" id={id} />{dishOf(id)!.name}</button>)}
    </div>
    <div className="prep-quote">
      {freePlaces === null ? <p className="prep-count">1 порція — в руки Лева</p> : <div className="prep-count">
        <button type="button" aria-label="Менше порцій" disabled={portions <= 1} onClick={() => change(-1)}>−</button>
        <span aria-live="polite">{counted(portions)}<small>вільно місць: {freePlaces}</small></span>
        <button type="button" aria-label="Більше порцій" disabled={!more} onClick={() => change(1)}>+</button>
      </div>}
      <div className="prep-facts">
        {costMinor !== null && <p>Продукти: {money(costMinor)}</p>}
        {portionSwapTexts(swapped).map(text => <p key={text} className="prep-swap">Заміна {text}</p>)}
        <p>Нарізати: {seconds(offer.seconds)}, руками {seconds(handSeconds)}</p>
        {lastDay !== null && <p>Зберігати до Дня {lastDay}</p>}
        {refusal && <p className="prep-refusal" role="status">{refusal}</p>}
      </div>
      <div className="prep-actions">
        <button type="button" disabled={!!refusal} onClick={event => { if (event.detail <= 1) confirm(); }}>Нарізати {counted(portions)}</button>
        <button type="button" aria-label="Закрити заготовку" onClick={close}>✕</button>
      </div>
    </div>
  </section>;
}
