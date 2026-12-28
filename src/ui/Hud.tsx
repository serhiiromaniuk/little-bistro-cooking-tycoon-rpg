import { useEffect, useState, type ReactNode } from 'react';
import { agree } from '../content/dishes';
import { HERO_STATES, heroRoles } from '../content/heroes';
import { findOperation } from '../content/operations';
import { starsText } from '../content/reviews';
import { START_REPUTATION } from '../core/reviews';
import { PASS_PLACES, type HeroId, type QueuedTask } from '../core/state';
import type { CookState, Kitchen, Queue } from '../app/session';
import { aggregateNotices, type Notice } from './notices';
import { OrderTickets } from './OrderTickets';
import { TaskPanel, type ManualTask } from './TaskPanel';
import { HudPortrait } from './HudArt';
import { HudIcon } from './HudArt';
import { PrepPanel, type PrepChooser } from './PrepPanel';
import { ShiftPanel, type ShiftChooser } from './ShiftPanel';
import { RepairPanel, type RepairChooser } from './RepairPanel';
import { useDishOf } from './familyBook';

const emptyKitchen: Kitchen = { tickets: [], hands: [null, null], pass: [], step: null, aside: { put: false, take: null } };
const emptyQueue: Queue = { queued: null, options: [] };
const kitchenJobs: Partial<Record<string, { short: string; full: string }>> = {
  chop: { short: 'різати', full: 'нарізати' }, assemble: { short: 'стільниця', full: 'стати за стільницю' }, wash: { short: 'мити', full: 'помити посуд' },
};
/** A job as the queue buttons name it (D11, F09): short on the button, in full for a screen reader. */
const job = ({ operationId, targetId }: QueuedTask) => {
  const table = `стіл ${targetId.split('-')[1]}`;
  return operationId === 'board' ? { short: 'дошка', full: 'оновити дошку' } : kitchenJobs[operationId] ?? { short: table, full: `прибрати ${table}` };
};

/** What is left of Lev's budget, or of his break: short beside his name, in full for a screen reader. */
const strengthText = ({ left, resting }: CookState) => {
  if (resting) return { short: `☕ ${resting} хв`, full: `перерва ще ${resting} хв` };
  if (left === null) return null;
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return { short: `⏳ ${time}`, full: left ? `сил лишилося на ${time}` : 'відпрацював своє' };
};

/** The morning brings it up under the finger that tapped «Перейти до ранку», so a double tap must not open the day. */
const OPEN_AFTER_MS = 500;
function OpenButton({ open, paused }: { open: () => void; paused: boolean }) {
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setFresh(false), OPEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return <button className="open-bistro" type="button" onClick={open} disabled={paused || fresh}>Відкрити</button>;
}

export function Hud({ served = 0, lost = 0, paused = false, clock: gameClock, openBistro, viewBistro, pause, selectHero, activeHero, toggleOverview, overview, switchPrompt, walking, status = '', rejection = null, message = null, notices = [], task = null, cash = 0, reputation = START_REPUTATION, kitchen = emptyKitchen, refuseOrder = () => {}, prioritizeOrder = () => {}, warnGuest = () => {}, discardFood = () => {}, setAside = () => {}, takeBack = () => {}, queue = emptyQueue, queueTask = () => {}, cancelQueued = () => {}, cook = null, takeBreak = () => {}, prep = null, shift = null, repair = null, hintCard, story }: { served?: number; lost?: number; paused?: boolean; minute: number; clock: { day: number; phase: string; minute: number | null }; openBistro: () => void; viewBistro: () => void; pause: () => void; selectHero: (id: string) => void; activeHero: string; toggleOverview: () => void; overview: boolean; switchPrompt: HeroId | null; walking: string; status?: string; rejection?: string | null; message?: string | null; notices?: readonly Notice[]; task?: ManualTask | null; cash?: number; reputation?: number; kitchen?: Kitchen; refuseOrder?: (orderId: string) => void; prioritizeOrder?: (orderId: string) => void; warnGuest?: (orderId: string) => void; discardFood?: (heroId: string) => void; setAside?: () => void; takeBack?: () => void; queue?: Queue; queueTask?: (job: QueuedTask) => void; cancelQueued?: () => void; cook?: CookState | null; takeBreak?: () => void; prep?: PrepChooser | null; shift?: ShiftChooser | null; repair?: RepairChooser | null; hintCard?: ReactNode; story?: ReactNode }) {
  const dishOf = useDishOf();
  const time = gameClock.minute ?? 0;
  const clock = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
  const alert = aggregateNotices(notices);
  // The day whose clock was tapped, so that the choice does not come back open the next morning.
  const [shiftDay, setShiftDay] = useState<number | null>(null);
  const shiftOpen = shift !== null && shiftDay === gameClock.day && !paused;
  const [repairDay, setRepairDay] = useState<number | null>(null);
  const repairOpen = repair !== null && repairDay === gameClock.day && !paused;
  const info = <>День {gameClock.day}{gameClock.minute !== null && ` · ${clock}`}{shift && ' ▾'}{kitchen.pass.length > 0 && ` · Видача ${kitchen.pass.length}/${PASS_PLACES}`}<br />Каса: {String(cash / 100).replace('.', ',')} ₴ · Рейтинг: {starsText(reputation)}<br />Сьогодні: {served} обслужено · {lost} пішло</>;
  return <div className="hud" aria-label="Ігрова панель">
    <div className="hud-top">{shift ? <button type="button" className="hud-info" aria-expanded={shiftOpen} disabled={paused} onClick={() => { setRepairDay(null); setShiftDay(shiftOpen ? null : gameClock.day); }}>{info}</button> : <div className="hud-info">{info}</div>}<div>{repair && <button type="button" className="repair-button" aria-expanded={repairOpen} disabled={paused} onClick={() => { setShiftDay(null); setRepairDay(repairOpen ? null : gameClock.day); }}>⚠ Ремонт</button>}{gameClock.phase === 'morning' && <OpenButton open={openBistro} paused={paused} />}<button className="view-bistro" type="button" disabled={paused} onClick={viewBistro}>Бістро</button><button type="button" onClick={pause}>Пауза</button></div></div>
    <div className="hud-bottom">{(['hero-1', 'hero-2'] as const).map((id, index) => {
      const hero = heroRoles[id];
      const ready = agree(hero, 'готова', 'готовий');
      const moving = walking.split(',').includes(id);
      // The status of a hero at work names the operation.
      const operation = findOperation(status.split(',').find(part => part.startsWith(`${id}:`))?.split(':')[1] ?? '');
      const verb = operation?.verb;
      const waits = status.split(',').includes(`${id}:waiting`);
      const held = kitchen.hands[index] ? dishOf(kitchen.hands[index])!.name : null;
      // Lev says his step with its dish.
      const step = id === 'hero-1' ? kitchen.step : null;
      const description = step ?? (waits ? 'чекає місця' : moving ? 'у дорозі' : verb?.toLowerCase() ?? ready);
      const strength = id === 'hero-1' && cook ? strengthText(cook) : null;
      const signal = id !== activeHero && !overview ? alert?.reasons[0] : undefined;
      const symbol = signal?.urgency === 'critical' ? '▲' : signal?.urgency === 'warning' ? '◆' : '●';
      // The picture on the face is what the hero is doing, also while the words warn of something elsewhere.
      const state: (typeof HERO_STATES)[number] = held ? 'carrying' : moving ? 'moving' : id === 'hero-1' && cook?.left === 0 ? 'spent' : 'ready';
      const doing = id === 'hero-1' && cook?.resting ? 'resting' : operation?.icon ?? operation?.id ?? state;
      // The place at the counter is Lev's.
      const aside = id === 'hero-1' ? kitchen.aside : null;
      return <div className="hero" key={id}>
        <button type="button" onClick={() => selectHero(id)} aria-pressed={activeHero === id} aria-label={`${hero.name}, ${description}${held ? `, у руках: ${held}` : ''}${strength ? `, ${strength.full}` : ''}${signal ? `, ${signal.reason}` : ''}`}><span className="hero-face"><HudPortrait who={hero.frame} /><HudIcon of="status" id={doing} /></span><span className="hero-text">{hero.name}{strength && <span className="hero-strength" data-spent={cook!.left === 0 || undefined}> {strength.short}</span>}<br />{signal ? <small className={`hero-signal hero-signal-${signal.urgency}`}><span aria-hidden="true">{symbol}</span> {signal.reason}</small> : <small className={moving ? 'hero-moving' : 'hero-idle'}><span aria-hidden="true">{moving ? '➜' : '●'}</span> {step ? <span className="hero-step">{step}</span> : held ?? (waits ? 'Чекає місця' : moving ? 'У дорозі' : verb ?? `${ready[0]!.toUpperCase()}${ready.slice(1)}`)}</small>}</span></button>
        {id === 'hero-1' && cook?.offer && <button type="button" className="break" disabled={paused || cook.busy} onClick={takeBreak}>Перерва</button>}
        {held && <button type="button" className="discard" onClick={() => discardFood(id)} aria-label={`Викинути з рук ${hero.genitive}`}>Викинути</button>}
        {aside?.put && <button type="button" className="aside" disabled={paused || !!cook?.resting} onClick={setAside}>Відкласти</button>}
        {aside?.take && <button type="button" className="aside" disabled={paused || !!cook?.resting} onClick={takeBack}>Забрати: {dishOf(aside.take)!.name}</button>}
      </div>;
    })}<button type="button" onClick={toggleOverview} aria-pressed={overview}>Огляд</button>
      {queue.queued && <button type="button" className="queue-button queued" disabled={paused} onClick={cancelQueued} aria-label={`Прибрати з черги: ${job(queue.queued).full}`}>Далі: {job(queue.queued).short} ✕</button>}
      {queue.options.map(option => <button type="button" className="queue-button" key={`${option.operationId}:${option.targetId}`} disabled={paused} onClick={() => queueTask(option)} aria-label={`Потім: ${job(option).full}`}>+ {job(option).short}</button>)}
    </div>
    {/* The chooser takes the place of the hand work; a pause covers both. */}
    {prep && !paused ? <PrepPanel {...prep} /> : task && <TaskPanel {...task} paused={paused} />}
    {shiftOpen && <ShiftPanel {...shift} close={() => setShiftDay(null)} />}
    {repairOpen && <RepairPanel {...repair} close={() => setRepairDay(null)} />}
    {/* Always here, so an opened notice stays open while tickets come and go. */}
    <div className="side-column">
      {kitchen.tickets.length > 0 && <OrderTickets tickets={kitchen.tickets} refuse={refuseOrder} prioritize={prioritizeOrder} warn={warnGuest} />}
      {/* With tickets the camera frames the room beside this column; without them the room leaves the right edge free.
          Two orders fill the column by themselves, so then the hint waits. */}
      {kitchen.tickets.length === 1 && hintCard}
      {story && kitchen.tickets.length > 0 && <details className="compact-story"><summary>Розмова</summary>{story}</details>}
      {alert && <details className={`notice notice-${alert.urgency}`}><summary><span aria-hidden="true">⚠</span> {alert.urgency === 'critical' ? 'Терміново' : alert.urgency === 'warning' ? 'Увага' : 'Повідомлення'} · {alert.reasons.length}</summary><ul>{alert.reasons.map(({ id, reason }) => <li key={id}>{reason}</li>)}</ul></details>}
    </div>
    {kitchen.tickets.length === 0 && hintCard}
    <div className="toasts">
      {(rejection || message) && <div className={rejection ? "order-rejection" : "order-message"} role="status">{rejection || message}</div>}
      {switchPrompt && <div className="switch-prompt" role="status">Це робота {heroRoles[switchPrompt].genitive}.<button type="button" onClick={() => selectHero(switchPrompt)}>Перемкнути</button></div>}
      <div className="toast-story">{story}</div>
    </div>
  </div>;
}
