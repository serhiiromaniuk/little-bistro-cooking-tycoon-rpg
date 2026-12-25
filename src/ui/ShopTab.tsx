import { items } from '../content/items';
import type { Session } from '../app/session';
import { money, type NightData } from './NightScreen';
export function ShopTab({ data, cash, session, hinted }: { data: NightData; cash: number; session: Session; hinted: string | null }) {
  return <div className="night-panel"><h3>Магазин</h3>{items.map(item => <div className="night-row" key={item.id}><span><strong>{item.name}</strong> · {money(item.priceMinor)}<br />{item.id === 'breakfast-book' ? 'Рецепт млинців · потрібна навичка «Кулінарні спогади»' : item.id === 'chalkboard' ? 'Дошка для списку відсутніх страв' : 'Терпіння гостя за столом +15%'}</span><button data-hinted={hinted === item.id || undefined} disabled={data.pending || (item.id === 'breakfast-book' && !data.skills.includes('F05')) || data.items.includes(item.id) || cash < item.priceMinor} onClick={event => { if (event.detail <= 1) session.buyItem(item.id); }}>{data.items.includes(item.id) ? 'Куплено' : `Купити: ${item.name}`}</button></div>)}</div>;
}
