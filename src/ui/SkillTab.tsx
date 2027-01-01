import './SkillTab.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { heroRoles } from '../content/heroes';
import { BREAKS_NEEDED, competingKeystone, findSkill, payersOf, skills, type Skill } from '../content/skills';
import { items } from '../content/items';
import { levelCost } from '../core/growth';
import { findWorker } from '../content/staff';
import { money } from '../content/money';
import type { Session } from '../app/session';
import { RESPEC_MINOR, respecQuote, type RespecHold, type RespecQuote } from '../core/respec';
import { hasHappened, isShown, STABLE_SERVINGS, type Unlocks } from '../core/skills';
import type { HeroId } from '../core/state';
import type { NightData } from './NightScreen';
import { Icon } from './Icon';
import { Portrait } from './Portrait';

/** At the smallest a node is still 44 px high (TR §5.2). */
export const ZOOMS = [0.85, 1, 1.3, 1.7] as const;
/** The map at zoom 1, in CSS px: one cell of the grid and the node in it. */
const CELL = { width: 164, height: 112 };
export const NODE = { width: 154, height: 100 };
/** The heroes start left of their own nodes; `y` is the middle of their rows. */
const starts: Record<HeroId, { x: number; y: number }> = { 'hero-1': { x: -1, y: 0.5 }, 'hero-2': { x: -1, y: 3.5 } };
const columns = Math.max(...skills.map(skill => skill.position.x)) + 2;
const rows = Math.max(...skills.map(skill => skill.position.y)) + 1;
/** The middle of a grid place at zoom 1. */
const middle = ({ x, y }: { x: number; y: number }) => ({ x: (x + 1.5) * CELL.width, y: (y + 0.5) * CELL.height });

export type SkillState = 'owned' | 'available' | 'locked';
export const skillState = (skill: Skill, owned: readonly string[], unlocks: Unlocks): SkillState => owned.includes(skill.id) ? 'owned'
  : !competingKeystone(skill.id, owned) && skill.prerequisites.every(id => owned.includes(id)) && hasHappened(skill, unlocks) && !skill.comingSoon ? 'available' : 'locked';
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
export function missing(skill: Skill, owned: readonly string[], sp: Record<HeroId, number>, { wroteOff, breaks, mastery }: Omit<Unlocks, 'day'>, cash: number): string[] {
  if (owned.includes(skill.id)) return [];
  const lines = skill.prerequisites.filter(id => !owned.includes(id)).map(id => `Спершу вивчи «${findSkill(id)!.name}».`);
  const rival = competingKeystone(skill.id, owned);
  if (rival) lines.push(`Спершу віддай «${findSkill(rival)!.name}» через перерозподіл.`);
  const best = Math.max(0, ...Object.values(mastery));
  if (skill.unlock === 'stable-dish' && best < STABLE_SERVINGS) lines.push(`Лев має довести одну страву до «стабільності»: ${STABLE_SERVINGS} власних подач, зараз найбільше ${best}.`);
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

/** What of the skill's prerequisites is still to be learned, each after what it stands on. */
export function missingRoute(skill: Skill, owned: readonly string[], unlocks: Unlocks): Skill[] {
  const route = new Set<Skill>();
  const walk = (node: Skill) => {
    for (const id of node.prerequisites) {
      const before = findSkill(id)!;
      if (owned.includes(id) || route.has(before) || !isShown(before, unlocks)) continue;
      walk(before);
      route.add(before);
    }
  };
  walk(skill);
  return [...route];
}
/** Phones type the apostrophe in several ways, or leave it out. */
const spelled = (text: string) => text.toLocaleLowerCase('uk').replace(/['’ʼ`]/g, '').trim();
/** The skills on the map with that in their name. */
export function findByName(query: string, unlocks: Unlocks): Skill[] {
  const wanted = spelled(query);
  return wanted ? skills.filter(skill => isShown(skill, unlocks) && spelled(skill.name).includes(wanted)) : [];
}
/** What the whole route costs, the skill at its end included: «Лев 4 · Міра 4». */
function price(route: readonly Skill[]) {
  const sp: Record<HeroId, number> = { 'hero-1': 0, 'hero-2': 0 };
  for (const node of route) for (const hero of payersOf(node)) sp[hero] += node.costSp;
  const cash = route.reduce((sum, node) => sum + (node.costMinor ?? 0), 0);
  return [...(Object.keys(sp) as HeroId[]).filter(hero => sp[hero]).map(hero => `${heroRoles[hero].name} ${sp[hero]}`), cash && money(cash)].filter(Boolean).join(' · ');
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
  lab: 'У сімейній лабораторії зберігаються проби й рецепти.',
  dish: 'Спершу прибери сімейну страву в «Персоналі».',
};

/** What stands in the way of giving a node back, one line for each kind. */
export function inTheWay({ neededBy, holds, priceMinor }: RespecQuote, cash: number): string[] {
  return [
    neededBy.skills.length && `Спершу віддай: ${quoted(neededBy.skills)}.`,
    neededBy.items.length && `Спершу продай ${neededBy.items.every(id => items.find(item => item.id === id)!.category) ? 'в «Декорі»' : 'у «Магазині» чи «Декорі»'}: ${named(neededBy.items.map(id => items.find(item => item.id === id)!.name))}.`,
    neededBy.workers.length && `Спершу звільни в «Персоналі»: ${named(neededBy.workers.map(id => findWorker(id)!.name))}.`,
    ...holds.map(hold => holdLines[hold]),
    cash < priceMinor && `Ще бракує ${money(priceMinor - cash)}.`,
  ].filter((line): line is string => !!line);
}

const once = (act: () => void) => (event: { detail: number }) => { if (event.detail <= 1) act(); };

/** A named skill to tap: the map turns to it and its details open. */
function SkillLink({ skill, data, follow }: { skill: Skill; data: NightData; follow: (id: string) => void }) {
  const state = skillState(skill, data.skills, data);
  return <button type="button" className="skill-link" aria-label={`Перейти: ${skill.name}, ${states[state]}`} onClick={once(() => follow(skill.id))}>
    <StateMark state={state} /><Icon of="skill" id={skill.id} /><span>«{skill.name}»</span>
  </button>;
}

/** Without `learn` and `refund` the details only tell. */
type Details = { skill: Skill; data: NightData; cash: number; hinted: boolean; learn?: (() => void) | undefined; refund?: (() => void) | undefined; close: (keyboard: boolean) => void; follow: (id: string) => void; back?: (() => void) | undefined };

export function SkillDetails({ skill, data, cash, hinted, learn, refund, close, follow, back }: Details) {
  const [confirming, setConfirming] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);
  useLayoutEffect(() => {
    if (returnFocus.current) actions.current?.querySelector<HTMLButtonElement>('.skill-learn')?.focus();
    returnFocus.current = false;
  }, [confirming]);
  const state = skillState(skill, data.skills, data);
  const owned = state === 'owned';
  const lacks = missing(skill, data.skills, data.sp, data, cash);
  const quote = owned && refund ? respecQuote({ ...data, phase: 'night' }, skill.id) as RespecQuote : null;
  const blocks = quote ? inTheWay(quote, cash) : [];
  const shoes = skill.costMinor !== undefined;
  const before = skill.prerequisites.map(id => findSkill(id)!);
  const after = skills.filter(node => node.prerequisites.includes(skill.id) && isShown(node, data));
  const route = owned ? [] : missingRoute(skill, data.skills, data);
  const links = (title: string, nodes: readonly Skill[]) => nodes.length > 0 && <div className="skill-links" role="group" aria-label={title}>
    <p>{title}:</p>
    {nodes.map(node => <SkillLink key={node.id} skill={node} data={data} follow={follow} />)}
  </div>;
  const action = !learn || !refund ? null : owned ? { label: 'Віддати', blocked: blocks.length > 0, ask: true, act: refund }
    : { label: state === 'locked' ? 'Замкнено' : 'Вивчити', blocked: lacks.length > 0, ask: !!skill.large, act: learn };
  // The buttons stay at the top, where they are whatever the length of the text below.
  return <aside className="skill-details" aria-label={skill.name}>
    <div className="skill-actions" ref={actions}>
      {action && (confirming ? <>
        <button type="button" className="skill-learn" disabled={data.pending || action.blocked} onClick={once(action.act)}>{owned ? 'Так, віддати' : 'Так, вивчити'}</button>
        <button type="button" onClick={event => { if (event.detail <= 1) { returnFocus.current = event.detail === 0; setConfirming(false); } }}>Ні</button>
      </> : <button type="button" className="skill-learn" data-hinted={hinted || undefined} disabled={data.pending || action.blocked}
        onClick={event => { if (event.detail <= 1) { if (action.ask) { returnFocus.current = event.detail === 0; setConfirming(true); } else action.act(); } }}>{action.label}</button>)}
      {/* While it asks, the answers need the whole row; «Ні» leads back to these. */}
      {!confirming && <>
        {/* Tapped again and again it goes further back, so it takes a quick second tap too. */}
        {back && <button type="button" aria-label="До попередньої навички" onClick={back}>←</button>}
        <button type="button" aria-label="Закрити" onClick={event => close(event.detail === 0)}>✕</button>
      </>}
    </div>
    <div className="skill-text" aria-live="polite">
    {action && confirming && <p className="skill-confirm" role="alert">{owned
      ? `Віддати за ${money(RESPEC_MINOR)}? Повернеться ${points(skill)}.${shoes ? ' Гроші за взуття не повернуться.' : ''}`
      : `Вивчити? Спишеться ${points(skill)}${skill.costMinor ? ` і ${money(skill.costMinor)}` : ''}.${skill.gains ? ` ${skill.gains}` : ''}${skill.upkeepMinor ? ` Утримання подорожчає на ${money(skill.upkeepMinor)} за день.` : ''}`}</p>}
      <h3><Icon of="skill" id={skill.id} />{skill.name}</h3>
      {owned && <p><strong>✓ Вивчено</strong></p>}
      {quote && <>
        <p>Віддати: {money(quote.priceMinor)} з каси, повернеться {points(skill)}.{shoes && ' Гроші за взуття не повертаються.'}</p>
        {blocks.map(line => <p key={line}><strong>{line}</strong></p>)}
      </>}
      <p>{skill.text}</p>
      <p>{skill.owner === 'joint' ? `Спільна: по ${skill.costSp} очку ${payersOf(skill).map(hero => `${heroRoles[hero].genitive} (є: ${data.sp[hero]})`).join(' і ')}`
        : `${heroRoles[skill.owner].name} · ціна в очках навичок: ${skill.costSp} · є: ${data.sp[skill.owner]}`}</p>
      {skill.costMinor !== undefined && !owned && <p>І ще {money(skill.costMinor)} з каси.</p>}
      {lacks.map(line => <p key={line}><strong>{line}</strong></p>)}
      {route.length > 0 && <div className="skill-links" role="group" aria-label="Шлях">
        <p>Шлях, ще вивчити по черзі:</p>
        <ol>{route.map(node => <li key={node.id}><SkillLink skill={node} data={data} follow={follow} /></li>)}</ol>
        <p>Очки разом із цією: {price([...route, skill])}.</p>
      </div>}
      {links('Стоїть на', before)}
      {links('Веде далі', after)}
    </div>
  </aside>;
}

/** Who the heroes are by now, above the map: each one's level, experience, points and learned skills. */
export function Heroes({ data }: { data: Pick<NightData, 'growth' | 'sp' | 'skills'> }) {
  return <div className="heroes">{(Object.keys(starts) as HeroId[]).map(id => {
    const { level, xp } = data.growth[id];
    // A joint skill was paid by both, so both have it.
    const learned = data.skills.map(skill => findSkill(skill)!).filter(skill => payersOf(skill).includes(id));
    return <section key={id} aria-label={heroRoles[id].name}>
      <div className="hero-overview"><Portrait who={heroRoles[id].frame} /><p><strong>{heroRoles[id].name} · рівень {level}</strong><br />досвід {xp} з {levelCost(level)} · очок: {data.sp[id]}</p></div>
      {learned.length ? <details>
        <summary>Вивчено: {learned.map(skill => skill.name).join(', ')}</summary>
        <ul>{learned.map(skill => <li key={skill.id}><Icon of="skill" id={skill.id} /><span><strong>{skill.name}.</strong> {skill.text}</span></li>)}</ul>
      </details> : <p>Навичок ще немає.</p>}
    </section>;
  })}</div>;
}

/** `open` is the node whose details show at the start. */
export function SkillTab({ data, cash, session, hinted = null, open = null }: { data: NightData; cash: number; session?: Session | undefined; hinted?: string | null; open?: string | null }) {
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<string | null>(open);
  /** The skills the links led away from, for the way back. */
  const [trail, setTrail] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const map = useRef<HTMLDivElement>(null);
  const focusFollowed = useRef(open !== null);
  const [textScale, setTextScale] = useState(1);
  useLayoutEffect(() => {
    setTextScale(Number(getComputedStyle(map.current!).getPropertyValue('--text-scale')) || 1);
  }, []);
  const scale = ZOOMS[zoom]! * textScale;
  const shown = useRef(scale);
  const shownSkills = skills.filter(node => isShown(node, data));
  const skill = shownSkills.find(node => node.id === selected);
  useLayoutEffect(() => {
    if (!focusFollowed.current) return;
    focusFollowed.current = false;
    const view = map.current;
    const node = view?.querySelector<HTMLButtonElement>('.skill-node[aria-pressed="true"]');
    if (!view || !node) return;
    view.scrollIntoView({ block: 'nearest' });
    view.scrollTo(node.offsetLeft - view.clientWidth / 2, node.offsetTop - view.clientHeight / 2);
    node.focus({ preventScroll: true });
  }, [selected]);
  // Zooming keeps the middle of the view where it was.
  useLayoutEffect(() => {
    const view = map.current, ratio = scale / shown.current;
    shown.current = scale;
    if (!view || ratio === 1) return;
    view.scrollLeft = (view.scrollLeft + view.clientWidth / 2) * ratio - view.clientWidth / 2;
    view.scrollTop = (view.scrollTop + view.clientHeight / 2) * ratio - view.clientHeight / 2;
  }, [zoom, scale]);
  const at = (place: { x: number; y: number }) => { const { x, y } = middle(place); return { x: x * scale, y: y * scale }; };
  const font = { fontSize: `${13 * Math.max(textScale, scale)}px` };
  const route = skill && !data.skills.includes(skill.id) ? missingRoute(skill, data.skills, data).map(node => node.id) : null;
  /** Puts the node in the middle of the view, as far as the edges of the board allow. */
  const show = (id: string, way: string[]) => {
    const view = map.current!, { x, y } = at(findSkill(id)!.position);
    // The map stands below the heroes: all of it comes on screen first.
    view.scrollIntoView({ block: 'nearest' });
    view.scrollTo(x - view.clientWidth / 2, y - view.clientHeight / 2);
    focusFollowed.current = true;
    setSelected(id);
    setTrail(way);
  };
  const select = (id: string | null) => { setSelected(id); setTrail([]); };
  return <div className="skill-tab">
    <div className="skill-map" ref={map} role="group" aria-label="Карта навичок">
      <div className="skill-canvas" style={{ width: columns * CELL.width * scale, height: rows * CELL.height * scale }}>
        <svg width="100%" height="100%" aria-hidden="true">{shownSkills.flatMap(node => (node.prerequisites.length ? node.prerequisites.flatMap(id => shownSkills.find(other => other.id === id)?.position ?? []) : payersOf(node).map(id => starts[id])).map((from, index) => {
          const a = at(from), b = at(node.position);
          return <line key={`${node.id}-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-owned={data.skills.includes(node.id) || undefined}
            data-route={(route && (node.id === selected || route.includes(node.id))) || undefined} />;
        }))}</svg>
        {(Object.keys(starts) as HeroId[]).map(id => { const { x, y } = at(starts[id]); const size = NODE.height * scale * 1.2; return <div className="skill-start" key={id} style={{ left: x, top: y, width: size, height: size, ...font }}>
          {heroRoles[id].name}<small>очок: {data.sp[id]}</small>
        </div>; })}
        {shownSkills.map(node => { const { x, y } = at(node.position); const state = skillState(node, data.skills, data); const asks = toll(node, data.skills, data.breaks); const onRoute = route?.includes(node.id); return <button type="button" className="skill-node" key={node.id}
          style={{ left: x, top: y, width: NODE.width * Math.min(scale, textScale), height: NODE.height * scale, ...font }} data-state={state} data-hinted={(hinted === node.id && selected !== node.id) || undefined}
          data-route={onRoute || undefined} aria-label={`${node.name}, ${states[state]}${asks ? `, ${asks}` : ''}${onRoute ? ', на шляху' : ''}`} aria-pressed={selected === node.id} onClick={() => select(selected === node.id ? null : node.id)}>
          <span className="skill-pictures"><Icon of="skill" id={node.id} /><StateMark state={state} /></span><span>{node.name}{asks && <small className="skill-toll">{asks}</small>}</span>
        </button>; })}
      </div>
    </div>
    <div className="skill-zoom">
      <button type="button" aria-label="Збільшити" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
      <button type="button" aria-label="Зменшити" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
    </div>
    {/* Another node, or the same one bought or given back, asks nothing that was asked before. */}
    {skill ? <SkillDetails key={`${skill.id}:${data.skills.includes(skill.id)}`} skill={skill} data={data} cash={cash} hinted={hinted === skill.id}
      learn={session && (() => session.learnSkill(skill.id))} refund={session && (() => session.refundSkill(skill.id))} close={keyboard => { if (keyboard) map.current?.querySelector<HTMLButtonElement>('.skill-node[aria-pressed="true"]')?.focus(); select(null); }}
      follow={id => show(id, [...trail, skill.id])} back={trail.length ? () => show(trail.at(-1)!, trail.slice(0, -1)) : undefined} />
      : <aside className="skill-details">
        {/* The keyboard's own key puts it away, so the results can be seen. */}
        <input type="search" className="skill-search" aria-label="Пошук навички" placeholder="Пошук" autoComplete="off" enterKeyHint="search"
          value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        <div className="skill-text" aria-live="polite">
          {query.trim() ? <div className="skill-links">
            {findByName(query, data).map(node => <SkillLink key={node.id} skill={node} data={data} follow={id => show(id, [])} />)}
            {findByName(query, data).length === 0 && <p>Такої навички на карті немає.</p>}
          </div> : <>
            <p>Торкнися вузла, щоб побачити, що він дає.</p>
            <div className="skill-legend">{(['owned', 'available', 'locked'] as const).map(state => <span key={state}><StateMark state={state} /> {states[state]}</span>)}</div>
          </>}
        </div>
      </aside>}
  </div>;
}
