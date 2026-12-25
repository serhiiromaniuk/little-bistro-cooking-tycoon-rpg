import { useState } from 'react';
import type { Session } from '../app/session';
import type { GameState } from '../core/state';
import type { BasketLine } from '../core/stock';
import { StockTab } from './StockTab';
import { ShopTab } from './ShopTab';
import { MenuTab } from './MenuTab';

export const money = (minor: number) => `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(minor / 100)} ₴`;
export type NightData = Pick<GameState, 'batches' | 'items' | 'menu'> & { basket: BasketLine[]; pending: boolean };

export function NightScreen({ day, cash, next, session, data }: { day: number; cash: number; next: () => void; session: Session; data: NightData }) {
  const [tab, setTab] = useState<'stock' | 'shop' | 'menu'>('stock');
  return <section className="strategy-screen" aria-labelledby="night-title"><div className="strategy-content night-content">
    <h2 id="night-title">Ніч · День {day}</h2>
    <p>Каса: {money(cash)}</p>
    <nav className="night-tabs" aria-label="Ніч"><button type="button" aria-pressed={tab === 'stock'} onClick={() => setTab('stock')}>Запаси</button><button type="button" aria-pressed={tab === 'shop'} onClick={() => setTab('shop')}>Магазин</button><button type="button" aria-pressed={tab === 'menu'} onClick={() => setTab('menu')}>Меню</button></nav>
    {tab === 'stock' && <StockTab data={data} cash={cash} session={session} />}
    {tab === 'shop' && <ShopTab data={data} cash={cash} session={session} />}
    {tab === 'menu' && <MenuTab data={data} session={session} />}
    <button type="button" disabled={data.pending} onClick={event => { if (event.detail <= 1) next(); }}>Перейти до ранку</button>
  </div></section>;
}
