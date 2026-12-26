import './SkillTab.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { heroRoles } from '../content/heroes';
import { BREAKS_NEEDED, findSkill, payersOf, skills, type Skill } from '../content/skills';
import { items } from '../content/items';
import { findWorker } from '../content/staff';
import { money } from '../content/money';
import type { Session } from '../app/session';
import { RESPEC_MINOR, respecQuote, type RespecHold, type RespecQuote } from '../core/respec';
import { hasHappened, isShown, type Unlocks } from '../core/skills';
import type { HeroId } from '../core/state';
import type { NightData } from './NightScreen';

/** At the smallest a node is still 44 px high (TR §5.2). */
export const ZOOMS = [0.85, 1, 1.3, 1.7] as const;
/** The map at zoom 1, in CSS px: one cell of the grid and the node in it. */
const CELL = { width: 164, height: 82 };
export const NODE = { width: 154, height: 70 };
/** The heroes start left of their own nodes; `y` is the middle of their rows. */
const starts: Record<HeroId, { x: number; y: number }> = { 'hero-1': { x: -1, y: 0.5 }, 'hero-2': { x: -1, y: 3.5 } };
const columns = Math.max(...skills.map(skill => skill.position.x)) + 2;
const rows = Math.max(...skills.map(skill => skill.position.y)) + 1;
/** The middle of a grid place at zoom 1. */
const middle = ({ x, y }: { x: number; y: number }) => ({ x: (x + 1.5) * CELL.width, y: (y + 0.5) * CELL.height });

export type SkillState = 'owned' | 'available' | 'locked';
export const skillState = (skill: Skill, owned: readonly string[], unlocks: Unlocks): SkillState => owned.includes(skill.id) ? 'owned'
  : skill.prerequisites.every(id => owned.includes(id)) && hasHappened(skill, unlocks) && !skill.comingSoon ? 'available' : 'locked';
/** What the map says on the node itself of a skill that asks for more than SP. */
export function toll(skill: Skill, owned: readonly string[], breaks: number): string {
  if (owned.includes(skill.id)) return '';
  return [skill.owner === 'joint' && payersOf(skill).map(hero => heroRoles[hero].name).join(' + '), skill.costMinor && money(skill.costMinor), skill.unlock === 'breaks' && `перерв ${Math.min(breaks, BREAKS_NEEDED)}/${BREAKS_NEEDED}`].filter(Boolean).join(' · ');
}
function StateMark({ state }: { state: SkillState }) {
  return <svg className="skill-mark" viewBox="0 0 24 24" aria-hidden="true">
    {state === 'owned' ? <><circle cx="12" cy="12" r="10" /><path d="m7 12 3 3 7-7" /></>
      : state === 'available' ? <><path d="M12 2 22 12 12 22 2 12Z" /><path d="M12 7v10M7 12h10" /></>
        : <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>}
  </svg>;
}
const states: Record<SkillState, string> = { owned: 'вивчено', available: 'доступно', locked: 'замкнено' };

/** Why the skill cannot be taken yet, one line for each reason. */
export function missing(skill: Skill, owned: readonly string[], sp: Record<HeroId, number>, { wroteOff, breaks }: Omit<Unlocks, 'day'>, cash: number): string[] {
  if (owned.includes(skill.id)) return [];
  const lines = skill.prerequisites.filter(id => !owned.includes(id)).map(id => `Спершу вивчи «${findSkill(id)!.name}».`);
  if (skill.unlock === 'write-off' && !wroteOff) lines.push('Відкриється після першого списання продуктів або страви.');
  if (skill.unlock === 'breaks' && breaks < BREAKS_NEEDED) lines.push(`Потрібні ${BREAKS_NEEDED} зміни з перервою, було: ${breaks}.`);
  if (skill.comingSoon) lines.push('Ще готується: вивчити можна буде пізніше.');
  if (skill.costMinor && cash < skill.costMinor) lines.push(`Ще бракує ${money(skill.costMinor - cash)}.`);
  for (const hero of payersOf(skill)) {
    if (sp[hero] >= skill.costSp) continue;
    const whose = skill.owner === 'joint' ? ` у ${heroRoles[hero].genitive}` : '';
    lines.push(`Бракує очок навичок${whose}: ${skill.costSp - sp[hero]}. Нове очко дає новий рівень.`);
  }
  return lines;
}

/** «1 очко Лева і 1 очко Міри». */
const points = (skill: Skill) => payersOf(skill).map(hero => `${skill.costSp} очко ${heroRoles[hero].genitive}`).join(' і ');
const named = (names: readonly string[]) => names.join(', ');
const quoted = (ids: readonly string[]) => named(ids.map(id => `«${findSkill(id)!.name}»`));

const holdLines: Record<RespecHold, string> = {
  lessons: 'Кухар уже вчить або знає нові страви, і ці уроки тримаються на цій навичці. Віддати її вже не можна.',
  priorities: 'Спершу поверни в «Персоналі» звичайний порядок справ.',
  fittings: 'Спершу зніми всі доробки в «Будівництві».',
  patches: 'Сьогодні вже платили за тимчасовий ремонт: віддати можна іншої ночі.',
  preps: 'У контейнерах є заготовки ще на два дні: дочекайся, доки їх використають або лишиться один день.',
  dish: 'Спершу прибери сімейну страву в «Персоналі».',
};

/** What stands in the way of giving a node back, one line for each kind. */
export function inTheWay({ neededBy, holds, priceMinor }: RespecQuote, cash: number): string[] {
  return [
    neededBy.skills.length && `Спершу віддай: ${quoted(neededBy.skills)}.`,
    neededBy.items.length && `Спершу продай у «Магазині»: ${named(neededBy.items.map(id => items.find(item => item.id === id)!.name))}.`,
    neededBy.workers.length && `Спершу звільни в «Персоналі»: ${named(neededBy.workers.map(id => findWorker(id)!.name))}.`,
    ...holds.map(hold => holdLines[hold]),
    cash < priceMinor && `Ще бракує ${money(priceMinor - cash)}.`,
  ].filter((line): line is string => !!line);
}

type Details = { skill: Skill; data: NightData; cash: number; hinted: boolean; learn: () => void; refund: () => void; close: () => void };

export function SkillDetails({ skill, data, cash, hinted, learn, refund, close }: Details) {
  const [confirming, setConfirming] = useState(false);
  const state = skillState(skill, data.skills, data);
  const owned = state === 'owned';
  const lacks = missing(skill, data.skills, data.sp, data, cash);
  const quote = owned ? respecQuote({ ...data, phase: 'night' }, skill.id) as RespecQuote : null;
  const blocks = quote ? inTheWay(quote, cash) : [];
  const shoes = skill.costMinor !== undefined;
  const follow = skills.filter(node => node.prerequisites.includes(skill.id) && isShown(node, data));
  const once = (act: () => void) => (event: { detail: number }) => { if (event.detail <= 1) act(); };
  const action = owned ? { label: 'Віддати', blocked: blocks.length > 0, ask: true, act: refund }
    : { label: state === 'locked' ? 'Замкнено' : 'Вивчити', blocked: lacks.length > 0, ask: !!skill.large, act: learn };
  // The buttons stay at the top, where they are whatever the length of the text below.
  return <aside className="skill-details" aria-label={skill.name}>
    <div className="skill-actions">
      {confirming ? <>
        <button type="button" className="skill-learn" disabled={data.pending || action.blocked} onClick={once(action.act)}>{owned ? 'Так, віддати' : 'Так, вивчити'}</button>
        <button type="button" onClick={once(() => setConfirming(false))}>Ні</button>
      </> : <button type="button" className="skill-learn" data-hinted={hinted || undefined} disabled={data.pending || action.blocked}
        onClick={once(action.ask ? () => setConfirming(true) : action.act)}>{action.label}</button>}
      <button type="button" aria-label="Закрити" onClick={close}>✕</button>
    </div>
    {confirming && <p className="skill-confirm" role="alert">{owned
      ? `Віддати за ${money(RESPEC_MINOR)}? Повернеться ${points(skill)}.${shoes ? ' Гроші за взуття не повернуться.' : ''}`
      : `Вивчити? Спишеться ${points(skill)}${skill.costMinor ? ` і ${money(skill.costMinor)}` : ''}.`}</p>}
    <div className="skill-text" aria-live="polite">
      <h3>{skill.name}</h3>
      {quote && <>
        <p><strong>✓ Вивчено</strong></p>
        <p>Віддати: {money(quote.priceMinor)} з каси, повернеться {points(skill)}.{shoes && ' Гроші за взуття не повертаються.'}</p>
        {blocks.map(line => <p key={line}><strong>{line}</strong></p>)}
      </>}
      <p>{skill.text}</p>
      <p>{skill.owner === 'joint' ? `Спільна: по ${skill.costSp} очку ${payersOf(skill).map(hero => `${heroRoles[hero].genitive} (є: ${data.sp[hero]})`).join(' і ')}`
        : `${heroRoles[skill.owner].name} · ціна в очках навичок: ${skill.costSp} · є: ${data.sp[skill.owner]}`}</p>
      {skill.costMinor !== undefined && !owned && <p>І ще {money(skill.costMinor)} з каси.</p>}
      {lacks.map(line => <p key={line}><strong>{line}</strong></p>)}
      {skill.prerequisites.length > 0 && <p>Стоїть на: {quoted(skill.prerequisites)}.</p>}
      {follow.length > 0 && <p>Веде далі: {quoted(follow.map(node => node.id))}.</p>}
    </div>
  </aside>;
}

/** `open` is the node whose details show at the start. */
export function SkillTab({ data, cash, session, hinted, open = null }: { data: NightData; cash: number; session: Session; hinted: string | null; open?: string | null }) {
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<string | null>(open);
  const map = useRef<HTMLDivElement>(null);
  const shown = useRef(zoom);
  const scale = ZOOMS[zoom]!;
  const shownSkills = skills.filter(node => isShown(node, data));
  const skill = shownSkills.find(node => node.id === selected);
  // Zooming keeps the middle of the view where it was.
  useLayoutEffect(() => {
    const view = map.current, ratio = scale / ZOOMS[shown.current]!;
    shown.current = zoom;
    if (!view || ratio === 1) return;
    view.scrollLeft = (view.scrollLeft + view.clientWidth / 2) * ratio - view.clientWidth / 2;
    view.scrollTop = (view.scrollTop + view.clientHeight / 2) * ratio - view.clientHeight / 2;
  }, [zoom, scale]);
  const at = (place: { x: number; y: number }) => { const { x, y } = middle(place); return { x: x * scale, y: y * scale }; };
  const font = { fontSize: `${Math.max(12, 13 * scale)}px` };
  return <div className="skill-tab">
    <div className="skill-map" ref={map} role="group" aria-label="Карта навичок">
      <div className="skill-canvas" style={{ width: columns * CELL.width * scale, height: rows * CELL.height * scale }}>
        <svg width="100%" height="100%" aria-hidden="true">{shownSkills.flatMap(node => (node.prerequisites.length ? node.prerequisites.flatMap(id => shownSkills.find(other => other.id === id)?.position ?? []) : payersOf(node).map(id => starts[id])).map((from, index) => {
          const a = at(from), b = at(node.position);
          return <line key={`${node.id}-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-owned={data.skills.includes(node.id) || undefined} />;
        }))}</svg>
        {(Object.keys(starts) as HeroId[]).map(id => { const { x, y } = at(starts[id]); const size = NODE.height * scale * 1.2; return <div className="skill-start" key={id} style={{ left: x, top: y, width: size, height: size, ...font }}>
          {heroRoles[id].name}<small>очок: {data.sp[id]}</small>
        </div>; })}
        {shownSkills.map(node => { const { x, y } = at(node.position); const state = skillState(node, data.skills, data); const asks = toll(node, data.skills, data.breaks); return <button type="button" className="skill-node" key={node.id}
          style={{ left: x, top: y, width: NODE.width * scale, height: NODE.height * scale, ...font }} data-state={state} data-hinted={(hinted === node.id && selected !== node.id) || undefined}
          aria-label={`${node.name}, ${states[state]}${asks ? `, ${asks}` : ''}`} aria-pressed={selected === node.id} onClick={() => setSelected(selected === node.id ? null : node.id)}>
          <StateMark state={state} /><span>{node.name}{asks && <small className="skill-toll">{asks}</small>}</span>
        </button>; })}
      </div>
    </div>
    <div className="skill-zoom">
      <button type="button" aria-label="Збільшити" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
      <button type="button" aria-label="Зменшити" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
    </div>
    {/* Another node, or the same one bought or given back, asks nothing that was asked before. */}
    {skill ? <SkillDetails key={`${skill.id}:${data.skills.includes(skill.id)}`} skill={skill} data={data} cash={cash} hinted={hinted === skill.id}
      learn={() => session.learnSkill(skill.id)} refund={() => session.refundSkill(skill.id)} close={() => setSelected(null)} />
      : <aside className="skill-details"><div className="skill-text"><p>Торкнися вузла, щоб побачити, що він дає.</p><div className="skill-legend">{(['owned', 'available', 'locked'] as const).map(state => <span key={state}><StateMark state={state} /> {states[state]}</span>)}</div></div></aside>}
  </div>;
}
