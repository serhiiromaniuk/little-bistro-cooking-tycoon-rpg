import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '../app/session';
import { NEEDED_PORTIONS, type SpendingReport } from '../core/day';
import { CASH_FLOOR_MINOR, LOAN_MINOR, REPAYMENT_MINOR } from '../core/ledger';
import type { GameState, HeroId } from '../core/state';
import { sectionsOf, type Hint, type NightTab, type Section, type Story } from '../core/story';
import type { SceneId } from '../content/story';
import type { SupplierId } from '../content/suppliers';
import { money } from '../content/money';
import { StoryLines } from './StoryLines';
import { HintCard } from './HintCard';
import { EMERGENCY_PORTIONS, type BasketLine } from '../core/stock';
import { LabTab } from './LabTab';
import { DayStockTab, StockTab } from './StockTab';
import { ShopTab } from './ShopTab';
import { DayMenuTab, MenuTab } from './MenuTab';
import { DecorTab } from './DecorTab';
import { Heroes, SkillTab } from './SkillTab';
import { BookTab } from './BookTab';
import { StaffTab } from './StaffTab';
import { ShiftTab } from './ShiftTab';
import { BuildTab } from './BuildTab';
import { UpdateNote } from './UpdateNote';
import { DistrictBulletin } from './DistrictBulletin';
import { finishedProjects } from '../core/works';
import { recipeCards } from '../core/newRecipes';
import { recipePath } from '../core/lab';
import { Icon } from './Icon';
import { Button, TabRail } from './parts';

export { money };
export type NightData = Pick<GameState, 'day' | 'seed' | 'batches' | 'deliveries' | 'items' | 'menu' | 'prices' | 'skills' | 'book' | 'regular' | 'criticPraiseDay' | 'dishwasher' | 'stations' | 'fitted' | 'mastery' | 'preps' | 'wroteOff' | 'shiftHours' | 'devShift' | 'breaks' | 'newRecipes' | 'reputation' | 'training' | 'assistantPrep' | 'familyDish' | 'lab' | 'patchTicks' | 'built' | 'works' | 'bistro'> & { dirtyWare: number; resaleMinor: number; debtMinor: number; loanPortions: number | null; suppliesPortions: number | null; sp: Record<HeroId, number>; basket: BasketLine[]; supplierId: SupplierId; pending: boolean; spending: SpendingReport | null; staff: Pick<GameState['staff'][number], 'id' | 'works' | 'xp' | 'level' | 'jobs'>[]; growth: GameState['growth']; reachedBuildMoney: boolean; opened: Story['opened'] };
/** The same by day, read-only: today's recipes and stock, so it says which phase it is (Playtest1 (a) 3). */
export type BistroData = NightData & Pick<GameState, 'phase'>;

const sectionNames: Record<NightTab, string> = { stock: 'Запаси', shop: 'Магазин', menu: 'Меню', staff: 'Персонал', shift: 'Зміна', build: 'Будівництво', decor: 'Декор', skills: 'Герої', book: 'Книга', lab: 'Лабораторія' };

/** The rail and the way out stay in place while the selected section scrolls. */
function BistroPanel({ sections, tab, hinted = null, select, viewing = false, title, status, action, children }: {
  sections: Section[];
  tab: NightTab;
  hinted?: NightTab | null;
  select: (id: NightTab) => void;
  viewing?: boolean;
  title: string;
  status: ReactNode;
  action: ReactNode;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  const bodyHadFocus = useRef(false);
  const titleId = viewing ? 'bistro-title' : 'night-title';
  useLayoutEffect(() => { heading.current?.focus(); }, []);
  useLayoutEffect(() => {
    if (bodyHadFocus.current && document.activeElement === document.body) {
      panel.current?.querySelector<HTMLButtonElement>('.night-tabs button[aria-pressed="true"]')?.focus();
    }
    bodyHadFocus.current = false;
  }, [tab]);
  const tabs = sections.map(section => ({
    ...section, name: sectionNames[section.id], icon: <Icon of="section" id={section.id} />,
  }));
  return <section ref={panel} className="strategy-screen night-screen" aria-labelledby={titleId}
    onFocusCapture={event => { bodyHadFocus.current = !!(event.target as HTMLElement).closest('.night-body'); }}>
    <div className="night-paper">
      <header className="night-content night-head night-title">
        <h2 ref={heading} id={titleId} tabIndex={-1}>{title}</h2>
        {action}
        <p>{status}</p>
      </header>
      <TabRail label={viewing ? 'Бістро' : 'Ніч'} tabs={tabs} active={tab} hinted={hinted} select={select} />
      {/* A new section starts from its top. */}
      <div className="night-content night-body" data-tab={tab} key={tab}>{children}</div>
    </div>
  </section>;
}

const salesForms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'продаж', few: 'продажі' };

function payback({ equipmentMinor, paid, salesToCover }: SpendingReport): string {
  if (salesToCover === null) return paid ? 'Оцінити не можна: сьогодні продажі не перекрили собівартість.' : 'Оцінити не можна: сьогодні не було оплачених замовлень.';
  const count = `ще ${salesToCover} ${salesForms[new Intl.PluralRules('uk-UA').select(salesToCover)] ?? 'продажів'}`;
  return equipmentMinor ? `Щоб окупити сьогоднішнє обладнання: ${count}.` : `Обладнання сьогодні не купували: ${count}.`;
}

/** D06: where today's money went, and how long the equipment takes to pay for itself. */
function Spending({ spending }: { spending: SpendingReport }) {
  return <section className="night-spending" aria-label="Витрати за день">
    <p><strong>Витрати за день: {money(spending.totalMinor)}</strong> · запаси {money(spending.purchasesMinor)} · обладнання {money(spending.equipmentMinor)} · утримання {money(spending.upkeepMinor)}{spending.repairMinor > 0 && ` · ремонт ${money(spending.repairMinor)}`}{spending.wagesMinor > 0 && ` · зарплата ${money(spending.wagesMinor)}`}</p>
    <p>{payback(spending)}</p>
  </section>;
}

export function NightScreen({ day, cash, next, session, data, hint = null, scene = null, openTab = 'stock', openSkill = null }: { day: number; cash: number; next: () => void; session: Session; data: NightData; hint?: Hint | null; scene?: SceneId | null; openTab?: NightTab; openSkill?: string | null }) {
  // The tab the evening's choice asked for.
  const [chosen, setTab] = useState<NightTab>(openTab);
  // The skill the evening or another tab sent the player to.
  const [wanted, setWanted] = useState<string | null>(openSkill);
  const night = { ...data, phase: 'night' as const };
  const { sections, focus: tab } = sectionsOf({ ...night, story: { opened: data.opened } }, chosen);
  // A section a respec has hidden is left for good, so it does not take the screen back later.
  if (tab !== chosen) setTab(tab);
  const unseen = sections.some(section => section.id === tab && section.isNew);
  useEffect(() => { if (unseen) session.openSection(tab); }, [session, tab, unseen, data.pending]);
  // The hint leads one tap at a time: first to its tab, then to what to take there.
  const hintedTab = hint?.lessonId === 'shop' ? 'shop' : hint?.lessonId === 'stock' ? 'stock' : hint?.lessonId === 'skill' ? 'skills' : null;
  const hinted = (of: typeof tab) => hintedTab === of ? hint!.targetId : null;
  // The late shift is chosen far down its tab, and its card stands at the top.
  const card: string | undefined = hint?.lessonId;
  useEffect(() => {
    if (card === 'late-shift') document.querySelector('.night-body .hint-card')?.scrollIntoView({ block: 'nearest' });
  }, [card]);
  // The story and the day's spending lead their tabs, but in the shop they would push everything for sale off a low screen.
  const asides = <>
    {scene && <StoryLines sceneId={scene} />}
    {data.spending && (tab === 'stock' || tab === 'shop' || tab === 'decor') && <Spending spending={data.spending} />}
  </>;
  return <BistroPanel sections={sections} tab={tab} hinted={hintedTab} select={id => { setWanted(null); setTab(id); }}
    title={`Ніч · День ${day}`}
    status={<>Каса: {money(cash)}{data.debtMinor > 0 && ` · борг: ${money(data.debtMinor)}`}{data.dirtyWare > 0 && ` · брудний посуд: ${data.dirtyWare}`}</>}
    action={<Button tone="main" disabled={data.pending} onClick={event => { if (event.detail <= 1) next(); }}>Перейти до ранку</Button>}>
      <UpdateNote save={session.saveForUpdate} />
      {recipeCards(night).map(dish => { const { id, name } = dish; return <section className="night-loan night-recipe" key={id} aria-label={`Новий рецепт: ${name}`}>
        <Icon of="dish" id={id} />
        <p><strong>Новий рецепт: {name}</strong></p>
        <button type="button" aria-label={`Додати в меню й до кошика: ${name}`} disabled={data.pending} onClick={event => { if (event.detail > 1) return; session.acceptRecipe(id); setWanted(null); setTab('stock'); }}>Додати в меню й до кошика</button>
        <button type="button" aria-label={`Не зараз: ${name}`} disabled={data.pending} onClick={event => { if (event.detail <= 1) session.declineRecipe(id); }}>Не зараз</button>
        <small>Шлях: {recipePath(dish)}</small>
      </section>; })}
      <DistrictBulletin seed={data.seed} items={data.items} finished={finishedProjects(data)} day={day + 1} folded />
      {data.loanPortions !== null && <section className="night-loan" aria-label="Нічна позика">
        <p><strong>Каса мала, а запасів лише на {data.loanPortions} з {NEEDED_PORTIONS} порцій.</strong> Без відсотків, по {money(REPAYMENT_MINOR)} з третього дня; виплата не опустить касу нижче {money(CASH_FLOOR_MINOR)}.</p>
        <button type="button" disabled={data.pending} onClick={event => { if (event.detail <= 1) session.takeLoan(); }}>Позичити {money(LOAN_MINOR)}</button>
      </section>}
      {data.suppliesPortions !== null && <section className="night-loan" aria-label="Аварійне меню">
        <p><strong>Каса мала, а запасів лише на {data.suppliesPortions} з {NEEDED_PORTIONS} порцій, і позика зараз недоступна.</strong> Безкоштовні продукти на {EMERGENCY_PORTIONS} чаїв і {EMERGENCY_PORTIONS} тостів; залишок зникне після закриття.</p>
        <button type="button" disabled={data.pending} onClick={event => { if (event.detail <= 1) session.takeSupplies(); }}>Прийняти продукти</button>
      </section>}
      {hint && <HintCard hint={hint} activeHero="" skip={session.skipHint} returnFocus={() => document.querySelector<HTMLButtonElement>('.night-tabs button[aria-pressed="true"]')?.focus()} />}
      {tab !== 'shop' && asides}
      {tab === 'stock' && <StockTab data={data} cash={cash} session={session} hinted={hinted('stock')} />}
      {tab === 'shop' && <ShopTab data={data} cash={cash} session={session} hinted={hinted('shop')} />}
      {tab === 'decor' && <DecorTab data={data} cash={cash} session={session} hinted={null} />}
      {tab === 'menu' && <MenuTab data={data} session={session} />}
      {tab === 'lab' && <LabTab data={data} session={session} />}
      {tab === 'book' && <BookTab data={data} />}
      {tab === 'staff' && <StaffTab data={data} cash={cash} session={session} showSkill={(skillId) => { setWanted(skillId); setTab('skills'); }} showShift={() => setTab('shift')} />}
      {tab === 'shift' && <ShiftTab data={data} session={session} />}
      {tab === 'build' && <BuildTab data={data} cash={cash} session={session} />}
      {tab === 'skills' && <><Heroes data={data} /><SkillTab data={data} cash={cash} session={session} hinted={hinted('skills')} open={wanted} /></>}
      {tab === 'shop' && asides}
  </BistroPanel>;
}

/** The same available sections during the day, with navigation but no game-changing controls. */
export function BistroScreen({ data, cash, session }: { data: BistroData; cash: number; session: Session }) {
  const [chosen, setTab] = useState<NightTab>('skills');
  const [wanted, setWanted] = useState<string | null>(null);
  const { sections, focus: tab } = sectionsOf({ ...data, story: { opened: data.opened } }, chosen);
  const unseen = sections.some(section => section.id === tab && section.isNew);
  useEffect(() => { if (unseen) session.openSection(tab); }, [session, tab, unseen]);
  return <BistroPanel viewing sections={sections} tab={tab} select={id => { setWanted(null); setTab(id); }}
    title={`Бістро · День ${data.day} · перегляд`}
    status={<>Змінити можна вночі · Каса: {money(cash)}{data.debtMinor > 0 && ` · борг за позикою: ${money(data.debtMinor)}`}</>}
    action={<Button tone="main" onClick={session.closeBistroView}>Закрити</Button>}>
      {tab === 'stock' && <DayStockTab data={data} cash={cash} />}
      {tab === 'menu' && <DayMenuTab data={data} />}
      {tab === 'shop' && <ShopTab data={data} cash={cash} />}
      {tab === 'decor' && <DecorTab data={data} cash={cash} />}
      {tab === 'lab' && <LabTab data={data} />}
      {tab === 'book' && <BookTab data={data} />}
      {tab === 'staff' && <StaffTab data={data} cash={cash} showSkill={id => { setWanted(id); setTab('skills'); }} showShift={() => setTab('shift')} />}
      {tab === 'shift' && <ShiftTab data={data} />}
      {tab === 'build' && <BuildTab data={data} cash={cash} />}
      {tab === 'skills' && <><Heroes data={data} /><SkillTab data={data} cash={cash} open={wanted} /></>}
  </BistroPanel>;
}
