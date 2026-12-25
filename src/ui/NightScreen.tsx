import { useState } from 'react';
import type { Session } from '../app/session';
import type { GameState } from '../core/state';
import type { Hint } from '../core/story';
import { HintCard } from './HintCard';
import type { BasketLine } from '../core/stock';
import { StockTab } from './StockTab';
import { ShopTab } from './ShopTab';
import { MenuTab } from './MenuTab';

export const money = (minor: number) => `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(minor / 100)} ₴`;
export type NightData = Pick<GameState, 'batches' | 'items' | 'menu'> & { basket: BasketLine[]; pending: boolean };

export function NightScreen({ day, cash, next, session, data, hint = null }: { day: number; cash: number; next: () => void; session: Session; data: NightData; hint?: Hint | null }) {
  const [tab, setTab] = useState<'stock' | 'shop' | 'menu'>('stock');
  // The hint leads one tap at a time: first to its tab, then to what to buy there.
  const hintedTab = hint?.lessonId === 'shop' ? 'shop' : hint?.lessonId === 'stock' ? 'stock' : null;
  const hinted = (of: typeof tab) => hintedTab === of ? hint!.targetId : null;
  const tabButton = (id: typeof tab, label: string) => <button type="button" aria-pressed={tab === id} data-hinted={(hintedTab === id && tab !== id) || undefined} onClick={() => setTab(id)}>{label}</button>;
  return <section className="strategy-screen" aria-labelledby="night-title"><div className="strategy-content night-content">
    <h2 id="night-title">Ніч · День {day}</h2>
    <p>Каса: {money(cash)}</p>
    {hint && <HintCard hint={hint} activeHero="" skip={session.skipHint} turnOff={() => session.setHints(false)} />}
    <nav className="night-tabs" aria-label="Ніч">{tabButton('stock', 'Запаси')}{tabButton('shop', 'Магазин')}{tabButton('menu', 'Меню')}</nav>
    {tab === 'stock' && <StockTab data={data} cash={cash} session={session} hinted={hinted('stock')} />}
    {tab === 'shop' && <ShopTab data={data} cash={cash} session={session} hinted={hinted('shop')} />}
    {tab === 'menu' && <MenuTab data={data} session={session} />}
    <button type="button" disabled={data.pending} onClick={event => { if (event.detail <= 1) next(); }}>Перейти до ранку</button>
  </div></section>;
}
