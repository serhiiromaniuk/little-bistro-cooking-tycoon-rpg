import { useState } from 'react';
import { items, PREP_TIP, type Item } from '../content/items';
import { startLayout } from '../content/layout';
import { findOperation } from '../content/operations';
import { decorCategories } from '../content/decor';
import { findSkill } from '../content/skills';
import type { Session } from '../app/session';
import { ticksToActiveMs } from '../core/clock';
import { resalePrice, saleBlock } from '../core/items';
import { atmosphereOf } from '../core/reviews';
import { workOf } from '../core/tasks';
import { stationChange, workTicks, type Fitted } from '../core/modifications';
import { stoveSlots } from '../core/state';
import { Icon } from './Icon';
import { money, type NightData } from './NightScreen';

const about: Record<string, string> = {
  'breakfast-book': 'Рецепт млинців',
  'italian-book': 'Чотири рецепти: салат капрезе, брускета, паста з грибами, піца Маргарита',
  containers: `До 6 порцій заготовок. Подай страву із заготовки за ${ticksToActiveMs(PREP_TIP.ticks) / 1000} с від замовлення й отримай ${money(PREP_TIP.minor)} чайових`,
  chalkboard: 'Дошка для списку відсутніх страв',
  'auto-stop-list': 'Автоматично показує доступні страви з урахуванням замовлень і запасів',
  'comfy-chairs': 'Терпіння гостя за столом +15%',
  'pro-knife': 'Час нарізання на 20% менший',
  dishwasher: 'Миє до шести предметів сама за 12 с',
  'second-burner': 'Дві страви гріються водночас',
  'e-queue': 'Гість замовляє сам, щойно сяде. Вітати й подавати — за Мірою',
};

const blocks = {
  'item-busy': 'Спершу посуд має домитися',
  fitted: 'Спершу зніми доробку на вкладці «Будівництво»',
  'containers-busy': 'Спершу контейнери мають спорожніти',
  'empty-menu': 'Спершу додай у меню страву не з цієї книги',
};

const describe = (item: Item) => item.category
  ? `${decorCategories.find(({ id }) => id === item.category)!.name} +${item.atmosphere}`
  : about[item.id];

/** The figure an item changes, without it and with it. */
function change(item: Item, owned: string[], fitted: Fitted, skills: readonly string[]): string | null {
  const without = owned.filter(id => id !== item.id), both = [without, [...without, item.id]];
  if (item.atmosphere) {
    const [base, result] = both.map(atmosphereOf);
    const full = base === result ? ' · стеля категорії вже досягнута' : '';
    return `Атмосфера залу: без прикраси ${base}, з нею ${result}${full}`;
  }
  if (startLayout.entries.some(entry => entry.item === item.id)) {
    const [base, result] = both.map(list => stoveSlots(list).length);
    return `Страв на вогні водночас: без неї ${base}, з нею ${result}`;
  }
  if (!item.chopCutPercent) return null;
  const { passiveRate, boostRate } = findOperation('chop')!;
  const seconds = (list: string[], rate: number, boosted: boolean) => `${(ticksToActiveMs(workTicks(fitted, 'cutting-board', workOf('chop', list), rate, boosted, stationChange(skills))) / 1000).toLocaleString('uk-UA')}\u00a0с`;
  return `Нарізання без нього → з ним: саме ${seconds(both[0]!, passiveRate, false)} → ${seconds(both[1]!, passiveRate, false)}, руками ${seconds(both[0]!, boostRate, true)} → ${seconds(both[1]!, boostRate, true)}`;
}

/** Without a session a section is the daytime one: it shows and changes nothing (Playtest1 (a) 3). */
interface Props { data: NightData; cash: number; session?: Session | undefined; hinted?: string | null }

/** By day what the bistro already has comes first. */
export const ownedFirst = (list: readonly Item[], owned: readonly string[]) => [...list].sort((a, b) => Number(owned.includes(b.id)) - Number(owned.includes(a.id)));

/** One thing to buy at night, or to sell once it is owned: the shop's equipment and the hall's decorations. */
export function ItemRow({ item, data, cash, session, hinted }: Props & { item: Item }) {
  const [open, setOpen] = useState(false);
  const owned = data.items.includes(item.id), locked = !!item.requires && !data.skills.includes(item.requires), figures = change(item, data.items, data.fitted, data.skills);
  const blocked = owned ? saleBlock(data, item.id) : null, back = money(resalePrice(item));
  return <details className="item-card night-item-card" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary data-hinted={(hinted === item.id && !open && !owned) || undefined}><Icon of="item" id={item.id} /><span><strong>{item.name}</strong> · {money(item.priceMinor)}{owned && ' · ✓ Куплено'}<br />{describe(item)}</span></summary>
    <div className="item-details">
      <p>{item.requires ? `Потрібна навичка «${findSkill(item.requires)!.name}»` : 'Без умов'}{locked && ' · навичку ще не вивчено'}{!owned && cash < item.priceMinor && ` · бракує ${money(item.priceMinor - cash)}`}</p>
      {figures && <p>{figures}</p>}
      <p>Продаж: {back}</p>
      {owned && session && <><button aria-label={`Продати за ${back}: ${item.name}`} disabled={data.pending || !!blocked} onClick={event => { if (event.detail <= 1) { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); session.sellItem(item.id); } }}>Продати за {back}</button>{(blocked === 'item-busy' || blocked === 'fitted' || blocked === 'empty-menu') && <p>{blocks[item.id === 'containers' && blocked === 'item-busy' ? 'containers-busy' : blocked]}</p>}</>}
      {session && <button aria-label={owned ? `Куплено: ${item.name}` : undefined} data-hinted={(hinted === item.id && open && !owned) || undefined} disabled={data.pending || locked || owned || cash < item.priceMinor} onClick={event => { if (event.detail <= 1) { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); session.buyItem(item.id); } }}>{owned ? 'Куплено' : `Купити: ${item.name}`}</button>}
    </div>
  </details>;
}

export function ShopTab(props: Props) {
  // Decorations are bought on their own tab.
  const wares = items.filter(item => !item.category);
  return <div className="night-panel"><h3>Магазин</h3>
    {props.data.resaleMinor > 0 && <p role="status">Продано обладнання сьогодні: +{money(props.data.resaleMinor)}</p>}
    {(props.session ? wares : ownedFirst(wares, props.data.items)).map(item => <ItemRow key={item.id} {...props} item={item} />)}
  </div>;
}
