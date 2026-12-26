import { items, PREP_TIP, type Item } from '../content/items';
import { startLayout } from '../content/layout';
import { findOperation } from '../content/operations';
import { MAX_ATMOSPHERE } from '../content/reviews';
import { findSkill } from '../content/skills';
import type { Session } from '../app/session';
import { ticksToActiveMs } from '../core/clock';
import { resalePrice, saleBlock } from '../core/items';
import { atmosphereOf } from '../core/reviews';
import { workOf } from '../core/tasks';
import { workTicks, type Fitted } from '../core/modifications';
import { stoveSlots } from '../core/state';
import { money, type NightData } from './NightScreen';

const about: Record<string, string> = {
  'breakfast-book': 'Рецепт млинців',
  'italian-book': 'Чотири рецепти: салат капрезе, брускета, паста з грибами, піца Маргарита',
  containers: `До 6 порцій заготовок. Подай страву із заготовки за ${ticksToActiveMs(PREP_TIP.ticks) / 1000} с від замовлення й отримай ${money(PREP_TIP.minor)} чайових`,
  chalkboard: 'Дошка для списку відсутніх страв',
  'auto-stop-list': 'Автоматично показує доступні страви з урахуванням замовлень і запасів',
  'comfy-chairs': 'Терпіння гостя за столом +15%',
  plant: 'Прикраса залу',
  lamp: 'Прикраса залу',
  'record-player': 'Прикраса залу',
  'pro-knife': 'Нарізання на 20% швидше',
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

/** The figure an item changes, without it and with it. */
function change(item: Item, owned: string[], fitted: Fitted): string | null {
  const without = owned.filter(id => id !== item.id), both = [without, [...without, item.id]];
  if (item.atmosphere) {
    const [base, result] = both.map(atmosphereOf);
    return `Атмосфера: без неї ${base}, з нею ${result} (стеля ${MAX_ATMOSPHERE})`;
  }
  if (startLayout.entries.some(entry => entry.item === item.id)) {
    const [base, result] = both.map(list => stoveSlots(list).length);
    return `Страв на вогні водночас: без неї ${base}, з нею ${result}`;
  }
  if (!item.chopCutPercent) return null;
  const { passiveRate, boostRate } = findOperation('chop')!;
  const seconds = (list: string[], rate: number, boosted: boolean) => `${(ticksToActiveMs(workTicks(fitted, 'cutting-board', workOf('chop', list), rate, boosted)) / 1000).toLocaleString('uk-UA')}\u00a0с`;
  return `Нарізання без нього → з ним: саме ${seconds(both[0]!, passiveRate, false)} → ${seconds(both[1]!, passiveRate, false)}, руками ${seconds(both[0]!, boostRate, true)} → ${seconds(both[1]!, boostRate, true)}`;
}

export function ShopTab({ data, cash, session, hinted }: { data: NightData; cash: number; session: Session; hinted: string | null }) {
  return <div className="night-panel"><h3>Магазин</h3>
    {data.resaleMinor > 0 && <p role="status">Продано обладнання сьогодні: +{money(data.resaleMinor)}</p>}
    {items.map(item => {
    const owned = data.items.includes(item.id), locked = !!item.requires && !data.skills.includes(item.requires), figures = change(item, data.items, data.fitted);
    const blocked = owned ? saleBlock(data, item.id) : null, back = money(resalePrice(item));
    return <div className="night-row" key={item.id}>
      <span><strong>{item.name}</strong> · {money(item.priceMinor)}<br />{about[item.id]}{item.requires ? ` · потрібна навичка «${findSkill(item.requires)!.name}»` : ' · без умов'}{figures && <><br />{figures}</>}
        {owned && <><br /><button aria-label={`Продати за ${back}: ${item.name}`} disabled={data.pending || !!blocked} onClick={event => { if (event.detail <= 1) session.sellItem(item.id); }}>Продати за {back}</button>{(blocked === 'item-busy' || blocked === 'fitted' || blocked === 'empty-menu') && <> {blocks[item.id === 'containers' && blocked === 'item-busy' ? 'containers-busy' : blocked]}</>}</>}</span>
      <button data-hinted={hinted === item.id || undefined} disabled={data.pending || locked || owned || cash < item.priceMinor} onClick={event => { if (event.detail <= 1) session.buyItem(item.id); }}>{owned ? 'Куплено' : `Купити: ${item.name}`}</button>
    </div>;
  })}</div>;
}
