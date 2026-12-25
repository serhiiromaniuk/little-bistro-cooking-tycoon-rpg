import { items } from '../content/items';
import type { Session } from '../app/session';
import { money, type NightData } from './NightScreen';
export function ShopTab({ data, cash, session }: { data: NightData; cash: number; session: Session }) {
  return <div className="night-panel"><h3>Магазин</h3>{items.map(item => <div className="night-row" key={item.id}><span><strong>{item.name}</strong> · {money(item.priceMinor)}<br />{item.id === 'chalkboard' ? 'Дошка для списку відсутніх страв' : 'Терпіння гостя за столом +15%'}</span><button disabled={data.pending || data.items.includes(item.id) || cash < item.priceMinor} onClick={() => session.buyItem(item.id)}>{data.items.includes(item.id) ? 'Куплено' : `Купити: ${item.name}`}</button></div>)}</div>;
}
