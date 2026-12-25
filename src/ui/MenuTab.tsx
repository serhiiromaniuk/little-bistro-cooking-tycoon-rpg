import { knownDishes } from '../core/items';
import { tagNames, type Step } from '../content/dishes';
import { ingredients } from '../content/ingredients';
import type { Session } from '../app/session';
import { money, type NightData } from './NightScreen';
const places: Record<Step, string> = { chop: 'дошка', assemble: 'стійка', heat: 'плита', plate: 'стійка' };
const nameOf = (id: string) => ingredients.find(i => i.id === id)!.name.toLowerCase();
export function MenuTab({ data, session }: { data: NightData; session: Session }) {
  return <div className="night-panel"><h3>Меню</h3>{knownDishes({ day: data.day, phase: 'night' }).map(dish => { const on = data.menu.includes(dish.id); const cost = dish.ingredients.reduce((sum, id) => sum + ingredients.find(i => i.id === id)!.unitCostMinor, 0); return <div className="night-row" key={dish.id}><span><strong>{dish.name}</strong>{dish.fromDay === data.day + 1 && <em> · новий рецепт</em>}<br />Ціна: {money(dish.priceMinor)} · Собівартість: {money(cost)}<br />Теги: {dish.tags.map(tag => tagNames[tag]).join(', ')}<br />Продукти: {dish.ingredients.map(nameOf).join(', ')}<br />Шлях: {dish.steps.map(step => places[step]).join(' → ')}</span><button aria-pressed={on} disabled={data.pending || (on && data.menu.length === 1)} onClick={() => session.setMenu(on ? data.menu.filter(id => id !== dish.id) : [...data.menu, dish.id])}>{on ? `Прибрати: ${dish.name}` : `Додати: ${dish.name}`}</button></div>; })}<p>У меню має залишитися хоча б одна страва.</p></div>;
}
