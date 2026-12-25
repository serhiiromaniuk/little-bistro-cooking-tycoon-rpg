import './SkillTab.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { heroRoles } from '../content/heroes';
import { BREAKS_NEEDED, findSkill, skills, type Skill } from '../content/skills';
import { money } from '../content/money';
import type { Session } from '../app/session';
import type { HeroId } from '../core/state';
import type { NightData } from './NightScreen';

/** At the smallest a node is still 44 px high (TR §5.2). */
export const ZOOMS = [0.85, 1, 1.3, 1.7] as const;
/** The map at zoom 1, in CSS px: one cell of the grid and the node in it. */
const CELL = { width: 164, height: 82 };
export const NODE = { width: 154, height: 70 };
/** The heroes start left of their own nodes; `y` is the middle of their rows. */
const starts: Record<HeroId, { x: number; y: number }> = { 'hero-1': { x: -1, y: 0.5 }, 'hero-2': { x: -1, y: 2.5 } };
const columns = Math.max(...skills.map(skill => skill.position.x)) + 2;
const rows = Math.max(...skills.map(skill => skill.position.y)) + 1;
/** The middle of a grid place at zoom 1. */
const middle = ({ x, y }: { x: number; y: number }) => ({ x: (x + 1.5) * CELL.width, y: (y + 0.5) * CELL.height });

export type SkillState = 'owned' | 'available' | 'locked';
/** What of the run a skill may wait for: a write-off for F07, shifts with a break for F12. */
export type Unlocks = Pick<NightData, 'wroteOff' | 'breaks'>;
const unlocked = ({ unlock }: Skill, { wroteOff, breaks }: Unlocks) =>
  unlock === 'write-off' ? wroteOff : unlock === 'breaks' ? breaks >= BREAKS_NEEDED : true;
export const skillState = (skill: Skill, owned: readonly string[], unlocks: Unlocks): SkillState => owned.includes(skill.id) ? 'owned'
  : skill.prerequisites.every(id => owned.includes(id)) && unlocked(skill, unlocks) ? 'available' : 'locked';
/** What the map says on the node itself of a skill that asks for more than SP. */
export function toll(skill: Skill, owned: readonly string[], breaks: number): string {
  if (owned.includes(skill.id)) return '';
  return [skill.costMinor && money(skill.costMinor), skill.unlock === 'breaks' && `перерв ${Math.min(breaks, BREAKS_NEEDED)}/${BREAKS_NEEDED}`].filter(Boolean).join(' · ');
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
export function missing(skill: Skill, owned: readonly string[], sp: number, { wroteOff, breaks }: Unlocks, cash: number): string[] {
  if (owned.includes(skill.id)) return [];
  const lines = skill.prerequisites.filter(id => !owned.includes(id)).map(id => `Спершу вивчи «${findSkill(id)!.name}».`);
  if (skill.unlock === 'write-off' && !wroteOff) lines.push('Відкриється після першого списання продуктів або страви.');
  if (skill.unlock === 'breaks' && breaks < BREAKS_NEEDED) lines.push(`Потрібні ${BREAKS_NEEDED} зміни з перервою, було: ${breaks}.`);
  if (skill.costMinor && cash < skill.costMinor) lines.push(`Ще бракує ${money(skill.costMinor - cash)}.`);
  if (sp < skill.costSp) lines.push(`Бракує очок навичок: ${skill.costSp - sp}. Нове очко дає новий рівень.`);
  return lines;
}

export function SkillDetails({ skill, data, cash, hinted, learn, close }: { skill: Skill; data: NightData; cash: number; hinted: boolean; learn: () => void; close: () => void }) {
  const { name } = heroRoles[skill.owner];
  const state = skillState(skill, data.skills, data);
  const lacks = missing(skill, data.skills, data.sp[skill.owner], data, cash);
  // The buttons stay at the top, where they are whatever the length of the text below.
  return <aside className="skill-details" aria-label={skill.name}>
    <div className="skill-actions">
      {state !== 'owned' && <button type="button" className="skill-learn" data-hinted={hinted || undefined} disabled={data.pending || lacks.length > 0}
        onClick={event => { if (event.detail <= 1) learn(); }}>{state === 'locked' ? 'Замкнено' : 'Вивчити'}</button>}
      <button type="button" aria-label="Закрити" onClick={close}>✕</button>
    </div>
    <div className="skill-text" aria-live="polite">
      <h3>{skill.name}</h3>
      <p>{skill.text}</p>
      <p>{name} · ціна в очках навичок: {skill.costSp} · є: {data.sp[skill.owner]}</p>
      {skill.costMinor !== undefined && <p>І ще {money(skill.costMinor)} з каси.</p>}
      {state === 'owned' ? <p><strong>✓ Вивчено</strong></p> : lacks.map(line => <p key={line}><strong>{line}</strong></p>)}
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
  const skill = selected ? findSkill(selected) : undefined;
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
        <svg width="100%" height="100%" aria-hidden="true">{skills.flatMap(node => (node.prerequisites.length ? node.prerequisites.map(id => findSkill(id)!.position) : [starts[node.owner]]).map((from, index) => {
          const a = at(from), b = at(node.position);
          return <line key={`${node.id}-${index}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-owned={data.skills.includes(node.id) || undefined} />;
        }))}</svg>
        {(Object.keys(starts) as HeroId[]).map(id => { const { x, y } = at(starts[id]); const size = NODE.height * scale * 1.2; return <div className="skill-start" key={id} style={{ left: x, top: y, width: size, height: size, ...font }}>
          {heroRoles[id].name}<small>очок: {data.sp[id]}</small>
        </div>; })}
        {skills.map(node => { const { x, y } = at(node.position); const state = skillState(node, data.skills, data); const asks = toll(node, data.skills, data.breaks); return <button type="button" className="skill-node" key={node.id}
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
    {skill ? <SkillDetails skill={skill} data={data} cash={cash} hinted={hinted === skill.id} learn={() => session.learnSkill(skill.id)} close={() => setSelected(null)} />
      : <aside className="skill-details"><div className="skill-text"><p>Торкнися вузла, щоб побачити, що він дає.</p><div className="skill-legend">{(['owned', 'available', 'locked'] as const).map(state => <span key={state}><StateMark state={state} /> {states[state]}</span>)}</div></div></aside>}
  </div>;
}
