import { knownDishes } from '../core/items';
import { masteryOf, tagNames } from '../content/dishes';
import { recipePath } from '../core/lab';
import { ingredients } from '../content/ingredients';
import { BULK_COUNT, EMERGENCY_DISHES, holdsSupplies, unitPrice } from '../core/stock';
import type { Session } from '../app/session';
import { Icon } from './Icon';
import { money, type BistroData, type NightData } from './NightScreen';
const nameOf = (id: string) => ingredients.find(i => i.id === id)!.name.toLowerCase();
const servingForms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'подача', few: 'подачі' };
/** The stage of a dish, what it adds, and how far the next one is. */
function mastery(servings?: number): string {
  const { name, bonus, next } = masteryOf(servings);
  const ahead = next ? `ще ${next.servings} ${servingForms[new Intl.PluralRules('uk-UA').select(next.servings)] ?? 'подач'} — і ${next.name}` : 'найвищий ступінь';
  return `${name}, +${bonus} до якості · ${ahead}`;
}
export function MenuTab({ data, session }: { data: NightData; session: Session }) {
  const aid = holdsSupplies(data.batches);
  return <div className="night-panel"><h3>Меню</h3>{knownDishes({ ...data, phase: 'night' }).map(dish => {
    const on = data.menu.includes(dish.id);
    const cost = dish.ingredients.reduce((sum, id) => sum + ingredients.find(i => i.id === id)!.unitCostMinor, 0);
    return <details className="item-card" key={dish.id}><summary><Icon of="dish" id={dish.id} /><span><strong>{dish.name}</strong>{dish.fromDay === data.day + 1 && <em> · новий рецепт</em>}{dish.base && <em> · сімейна книга</em>}<br />Ціна: {money(data.prices[dish.id]!)} · {on ? 'У меню' : 'Не в меню'}</span></summary>
      <div className="item-details">Рекомендована: {money(dish.priceMinor)} · Собівартість: {money(cost)}{data.skills.includes('D07') && <> (оптом від {BULK_COUNT} шт.: {money(dish.ingredients.reduce((sum, id) => sum + unitPrice(id, BULK_COUNT, data.skills), 0))})</>} · Маржа: {money(data.prices[dish.id]! - cost)} ({Math.round(100 * (data.prices[dish.id]! - cost) / data.prices[dish.id]!)}%)<br />
      <button aria-label={`Зменшити ціну: ${dish.name}`} disabled={data.pending || data.prices[dish.id]! - 100 < dish.priceMinor * 0.8} onClick={event => { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); session.setPrice(dish.id, data.prices[dish.id]! - 100); }}>−</button> <button aria-label={`Збільшити ціну: ${dish.name}`} disabled={data.pending || data.prices[dish.id]! + 100 > dish.priceMinor * 1.5} onClick={event => { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); session.setPrice(dish.id, data.prices[dish.id]! + 100); }}>+</button><br />
      Майстерність: {mastery(data.mastery[dish.id])}<br />Теги: {dish.tags.map(tag => tagNames[tag]).join(', ')}<br />Продукти: {dish.ingredients.map(nameOf).join(', ')}<br />Шлях: {recipePath(dish)}<br />
      <button aria-pressed={on} disabled={data.pending || (on && (data.menu.length === 1 || (aid && EMERGENCY_DISHES.includes(dish.id))))} onClick={() => session.setMenu(on ? data.menu.filter(id => id !== dish.id) : [...data.menu, dish.id])}>{on ? `Прибрати: ${dish.name}` : `Додати: ${dish.name}`}</button></div></details>;
  })}<p>У меню має залишитися хоча б одна страва.{aid && ' Чай і тост — аварійне меню, їх не прибрати до ранку.'}</p></div>;
}

/** Today's menu, without the nighttime price and menu controls. */
export function DayMenuTab({ data }: { data: BistroData }) {
  return <div className="night-panel"><h3>Сьогоднішнє меню</h3>{knownDishes(data).filter(dish => data.menu.includes(dish.id)).map(dish => {
    const cost = dish.ingredients.reduce((sum, id) => sum + ingredients.find(i => i.id === id)!.unitCostMinor, 0);
    return <details className="item-card" key={dish.id}><summary><Icon of="dish" id={dish.id} /><span><strong>{dish.name}</strong>{dish.base && <em> · сімейна книга</em>}<br />Ціна: {money(data.prices[dish.id]!)} · У меню</span></summary><div className="item-details">
      Рекомендована: {money(dish.priceMinor)} · Собівартість: {money(cost)}<br />Майстерність: {mastery(data.mastery[dish.id])}<br />Теги: {dish.tags.map(tag => tagNames[tag]).join(', ')}<br />Продукти: {dish.ingredients.map(nameOf).join(', ')}<br />Шлях: {recipePath(dish)}</div></details>;
  })}</div>;
}
