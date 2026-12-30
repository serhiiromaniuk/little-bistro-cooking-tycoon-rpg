import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { callCue, IDLE_CUES } from '../content/cues';
import { agree, findDish } from '../content/dishes';
import { heroRoles } from '../content/heroes';
import { findOperation } from '../content/operations';
import { starsText } from '../content/reviews';
import { START_REPUTATION } from '../core/reviews';
import type { HeroId, QueuedTask } from '../core/state';
import type { CookState, Kitchen, Queue } from '../app/session';
import { aggregateNotices, type Notice } from './notices';
import { OrdersPanel, OrderTickets, TicketPanel, TICKETS_SHOWN } from './OrderTickets';
import { TaskPanel, type ManualTask } from './TaskPanel';
import { HudPortrait, HudIcon } from './HudArt';
import { PrepPanel, type PrepChooser } from './PrepPanel';
import { ShiftPanel, type ShiftChooser } from './ShiftPanel';
import { RepairPanel, type RepairChooser } from './RepairPanel';
import { Button, Chip, IconButton, Panel, Toast } from './parts';
import { PlacesPanel, type Places } from './PlacesPanel';
import { money } from '../content/money';
import { useDishOf } from './familyBook';

const timeText = (time: number) => `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
/** A phone as small as 667×320 takes the compact form, as «Великий текст» does on any. */
const SMALL_SCREEN = '(max-width: 740px), (max-height: 360px)';
function watchSmallScreen(changed: () => void) {
  const query = matchMedia(SMALL_SCREEN);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
}
function watchSize(changed: () => void) {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
}
/** How many of `most` the screen has room for: one fewer while `fits` says no, and all again when `key` changes. */
function useFitting(most: number, key: string, fits: () => boolean) {
  const [fitted, setFitted] = useState({ key, count: most });
  const count = fitted.key === key ? fitted.count : most;
  useLayoutEffect(() => {
    const next = count > 1 && !fits() ? count - 1 : count;
    if (next !== count || fitted.key !== key) setFitted({ key, count: next });
  });
  return count;
}
const emptyKitchen: Kitchen = { tickets: [], hands: [null, null], pass: [], step: null, miraStep: null, shelve: null };
const emptyQueue: Queue = { queued: null, options: [] };
const NO_PLACES: Places = { subscribe: () => () => {}, snapshot: () => '[]', tap: () => {} };
const kitchenJobs: Partial<Record<string, { short: string; full: string }>> = {
  chop: { short: 'різати', full: 'нарізати' }, assemble: { short: 'стільниця', full: 'стати за стільницю' }, wash: { short: 'мити', full: 'помити посуд' },
};
/** A job as the queue buttons name it (D11, F09): short on the button, in full for a screen reader. */
const job = ({ operationId, targetId }: QueuedTask) => {
  const table = `стіл ${targetId.split('-')[1]}`;
  return operationId === 'board' ? { short: 'дошка', full: 'оновити дошку' } : kitchenJobs[operationId] ?? { short: table, full: `прибрати ${table}` };
};

/** The heading font has digits of unequal width, and a top line that breathes with the clock would nudge the room. */
const Even = ({ children }: { children: string }) => <span>{children.split(/(\d)/).map((part, i) => i % 2 ? <span key={i} className="digit">{part}</span> : part)}</span>;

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
  return <Button tone="main" className="open-bistro" onClick={open} disabled={paused || fresh}>Відкрити</Button>;
}

export function Hud({ served = 0, lost = 0, paused = false, clock: gameClock, openBistro, viewBistro, pause, selectHero, activeHero, toggleOverview, overview, switchPrompt, walking, status = '', rejection = null, message = null, notices = [], serviceEnd, stopList = [], task = null, cash = 0, reputation = START_REPUTATION, kitchen = emptyKitchen, refuseOrder = () => {}, prioritizeOrder = () => {}, warnGuest = () => {}, discardFood = () => {}, shelveAndTake = () => {}, queue = emptyQueue, queueTask = () => {}, cancelQueued = () => {}, cook = null, takeBreak = () => {}, prep = null, shift = null, repair = null, hintCard, story, largeText = false, places = NO_PLACES }: { places?: Places; served?: number; lost?: number; paused?: boolean; minute: number; clock: { day: number; phase: string; minute: number | null }; openBistro: () => void; viewBistro: () => void; pause: () => void; selectHero: (id: string) => void; activeHero: string; toggleOverview: () => void; overview: boolean; switchPrompt: HeroId | null; walking: string; status?: string; rejection?: string | null; message?: string | null; notices?: readonly Notice[]; serviceEnd?: number; stopList?: readonly string[]; task?: ManualTask | null; cash?: number; reputation?: number; kitchen?: Kitchen; refuseOrder?: (orderId: string) => void; prioritizeOrder?: (orderId: string) => void; warnGuest?: (orderId: string) => void; discardFood?: (heroId: string) => void; shelveAndTake?: () => void; queue?: Queue; queueTask?: (job: QueuedTask) => void; cancelQueued?: () => void; cook?: CookState | null; takeBreak?: () => void; prep?: PrepChooser | null; shift?: ShiftChooser | null; repair?: RepairChooser | null; hintCard?: ReactNode; story?: ReactNode; largeText?: boolean }) {
  const dishOf = useDishOf();
  const clock = gameClock.minute === null ? null : timeText(gameClock.minute);
  const alert = aggregateNotices(notices);
  const compact = useSyncExternalStore(watchSmallScreen, () => matchMedia(SMALL_SCREEN).matches, () => false) || largeText;
  const [panel, setPanel] = useState<'day' | 'places' | 'repair' | 'actions' | 'orders' | { orderId: string } | null>(null);
  const close = () => setPanel(null);
  function open(next: NonNullable<typeof panel>, button?: HTMLButtonElement) {
    // Touch in Safari does not focus the trigger by itself.
    button?.focus();
    setPanel(next);
  }
  const shiftOpen = panel === 'day' && !paused;
  const repairOpen = panel === 'repair' && !!repair && !paused;
  useEffect(() => { close(); }, [paused, gameClock.day, gameClock.phase]);

  // In a rush the first three stay within reach. The list always follows the live offers.
  const actions: ((full: boolean) => ReactNode)[] = [];
  const labels: string[] = [];
  function action(key: string, label: string, run: (button: HTMLButtonElement) => void, name = label, tone: 'quiet' | 'danger' = 'quiet') {
    labels.push(label);
    actions.push(full => <Button key={key} className={key} tone={tone} aria-label={name} disabled={paused}
      onClick={event => { close(); run(event.currentTarget); }}>{full ? name : label}</Button>);
  }
  if (kitchen.shelve) action('shelve', 'Відкласти й зняти', shelveAndTake);
  if (repair) action('repair-button', 'Ремонт', button => open('repair', button));
  if (cook?.offer && !cook.busy) action('break', 'Перерва', takeBreak);
  for (const [index, id] of (['hero-1', 'hero-2'] as const).entries()) {
    if (kitchen.hands[index] && !kitchen.noDiscard?.includes(id) && !(id === 'hero-1' && cook?.resting)) {
      const name = `Викинути з рук ${heroRoles[id].genitive}`;
      const label = kitchen.hands.every(Boolean) ? `Викинути · ${heroRoles[id].name}` : 'Викинути';
      action(`discard ${id}`, label, () => discardFood(id), name, 'danger');
    }
  }
  if (queue.queued) action('queue-button queued', `Далі: ${job(queue.queued).short} ✕`, cancelQueued, `Прибрати з черги: ${job(queue.queued).full}`);
  for (const option of queue.options) action(`queue-button ${option.targetId}`, `+ ${job(option).short}`, () => queueTask(option), `Потім: ${job(option).full}`);
  // With large text and safe edges a small phone has no room for the third action or ticket: it waits behind «+N».
  const root = useRef<HTMLDivElement>(null);
  const size = useSyncExternalStore(watchSize, () => `${innerWidth}x${innerHeight}`, () => '');
  const rect = (selector: string) => root.current!.querySelector(selector)?.getBoundingClientRect();
  // Lev's hours widen his portrait, so they count too.
  const inline = useFitting(3, [size, largeText, !!cook, ...labels].join(), () => !actions.length || rect('.hud-actions')!.left >= rect('.hud-bottom > :last-child')!.right + 4);
  const ticketKey = [size, largeText, ...kitchen.tickets.map(ticket => `${ticket.id} ${ticket.call?.words ?? ticket.next}`)].join();
  const shownTickets = useFitting(TICKETS_SHOWN, ticketKey, () => (rect('.tickets')?.bottom ?? 0) <= rect('.hud-bottom')!.top);
  const more = actions.length > inline;
  useEffect(() => {
    if ((!more && panel === 'actions') || (!repair && panel === 'repair')) close();
  }, [more, panel, repair]);
  const actionsOpen = panel === 'actions' && more && !paused;
  const ticket = typeof panel === 'object' && panel ? kitchen.tickets.find(({ id }) => id === panel.orderId) : undefined;
  const ordersOpen = panel === 'orders' && kitchen.tickets.length > shownTickets && !paused;
  // An order that is gone takes its panel with it.
  const gone = (typeof panel === 'object' && !!panel && !ticket) || (panel === 'orders' && kitchen.tickets.length <= shownTickets);
  useEffect(() => { if (gone) close(); }, [gone]);
  // A step is said once: the first ticket has it in full, so Lev's portrait does not repeat it cut short.
  const first = kitchen.tickets[0];
  const onTicket = first ? first.call?.words ?? first.next : null;
  // A full column sends the talk behind the top line: three tickets fill it, two with large text, where a hint counts as one.
  const storyInColumn = kitchen.tickets.length > 0 && kitchen.tickets.length < (largeText ? 2 : shownTickets);
  const rating = starsText(reputation);
  const day = `День ${gameClock.day}`;
  // The board's chooser is no part of the list, so the list makes way for it.
  useEffect(() => { if (prep && panel === 'places') close(); }, [!!prep]);
  // What the list says of the last tap, or else what the hero in front is on the way to do.
  const inFront = activeHero === 'hero-1' ? kitchen.step : kitchen.miraStep;
  const said = rejection || message || (inFront ? `${heroRoles[activeHero as HeroId].name}: ${inFront}` : '');
  const placesOpen = panel === 'places' && !paused;
  // One line at a time (RL (d)): an open panel first, then what a tap was answered, then the news, then the hint.
  const line = shiftOpen || actionsOpen || ordersOpen || repairOpen || placesOpen || (ticket && !paused) || (prep && !paused) ? null
    : rejection ? <Toast className="order-rejection">{rejection}</Toast>
    : switchPrompt ? <Toast className="switch-prompt">Це робота {heroRoles[switchPrompt].genitive}.<Button onClick={() => selectHero(switchPrompt)}>Перемкнути</Button></Toast>
    : message && !(kitchen.newsYields && hintCard && !task) ? <Toast className="order-message">{message}</Toast>
    : !task && hintCard;
  // The portrait to tap before anything in the room.
  const called = switchPrompt ?? kitchen.called;
  return <div ref={root} className="hud" data-compact={compact || undefined} aria-label="Ігрова панель">
    <div className="hud-top">
      <Button className="hud-info" aria-expanded={shiftOpen} disabled={paused} onClick={event => open('day', event.currentTarget)}
        aria-label={`${day}${clock ? `, ${clock}` : ''}. Каса: ${money(cash)}. Рейтинг: ${rating}`}>
        <Chip><Even>{`${day}${clock ? ` · ${clock}` : ''}`}</Even></Chip>
        <Chip><Even>{money(cash)}</Even></Chip><Chip>{rating}</Chip><span aria-hidden="true">▾</span>
      </Button>
      <div className="toasts">{line}</div>
      <div className="hud-buttons">
        {gameClock.phase === 'morning' && <OpenButton open={openBistro} paused={paused} />}
        <Button className="view-bistro" disabled={paused} onClick={viewBistro}>Бістро</Button>
        <IconButton label="Пауза" className="pause-button" onClick={pause}><i /></IconButton>
      </div>
    </div>
    <div className="hud-bottom">{(['hero-1', 'hero-2'] as const).map((id, index) => {
      const hero = heroRoles[id];
      const ready = agree(hero, 'готова', 'готовий');
      const moving = walking.split(',').includes(id);
      // The status of a hero at work names the operation.
      const operation = findOperation(status.split(',').find(part => part.startsWith(`${id}:`))?.split(':')[1] ?? '');
      const verb = operation?.verb;
      const waits = status.split(',').includes(`${id}:waiting`);
      const held = kitchen.hands[index] ? dishOf(kitchen.hands[index])!.name : null;
      const ware = kitchen.wareHands?.[index] ?? false;
      // Lev says his step with its dish, Mira where the ware in her hands goes.
      const step = id === 'hero-1' ? kitchen.step : kitchen.miraStep;
      const cue = step && ((id === 'hero-1' && kitchen.stepCue) || callCue(step));
      const description = step ?? (waits ? 'чекає місця' : moving ? 'у дорозі' : verb?.toLowerCase() ?? (ware ? 'з посудом' : ready));
      const strength = id === 'hero-1' && cook ? strengthText(cook) : null;
      const signal = alert?.reasons.find(reason => reason.hero ? reason.hero === id : id !== activeHero);
      const shortSignal = signal?.short ?? signal?.reason;
      // The picture on the face is what the hero is doing, also while the words warn of something elsewhere.
      const needed = id !== activeHero && (called === id || !!signal);
      const state = held || ware ? 'carrying' : moving ? 'moving' : id === 'hero-1' && cook?.left === 0 ? 'spent' : null;
      const doing = needed ? 'ready' : id === 'hero-1' && cook?.resting ? 'resting' : operation?.icon ?? operation?.id ?? state;
      // A family recipe has the player's own name, of any length: the portrait names its base.
      const food = kitchen.hands[index] ? findDish(kitchen.hands[index]!)! : null;
      const heldCue = food && findDish(food.base ?? food.id)!.name;
      const words = shortSignal ?? (id === 'hero-1' && cook?.resting ? IDLE_CUES.break : null) ?? verb ?? cue ?? heldCue ?? (waits ? IDLE_CUES.place : moving ? IDLE_CUES.walking : ware ? IDLE_CUES.ware : ready);
      const text = id === activeHero && !signal && !verb && step !== null && step === onTicket ? '' : words[0]!.toUpperCase() + words.slice(1);
      const statusClass = signal ? `hero-signal hero-signal-${signal.urgency}` : moving ? 'hero-moving' : 'hero-idle';
      return <div className="hero" key={id}>
        <Button data-called={called === id || undefined} onClick={() => selectHero(id)} aria-pressed={activeHero === id} aria-label={`${hero.name}, ${description}${held ? `, у руках: ${held}` : ware ? ', у руках: посуд' : ''}${strength ? `, ${strength.full}` : ''}${signal ? `, ${signal.reason}` : ''}`}>
          <span className="hero-face"><HudPortrait who={hero.frame} />{doing && <HudIcon of="status" id={doing} />}</span>
          <span className="hero-text">{hero.name}{strength && <span className="hero-strength" data-spent={cook!.left === 0 || undefined}> {strength.short}</span>}
            <small className={statusClass}>{step && !signal ? <span className="hero-step">{text}</span> : text}</small>
          </span>
        </Button>
      </div>;
    })}<Button onClick={toggleOverview} aria-pressed={overview}>Огляд</Button>
    </div>
    <div className="hud-actions">
      {actions.slice(0, inline).map(render => render(false))}
      {more && <Button className="more-actions" aria-label={`Ще дій: ${actions.length - inline}`} disabled={paused} aria-expanded={actionsOpen} onClick={event => open('actions', event.currentTarget)}>+{actions.length - inline}</Button>}
    </div>
    {actionsOpen && <Panel className="actions-panel" title="Дії" close={close}>{actions.map(render => render(true))}</Panel>}
    {/* Where the work panel opens, for the camera to leave free beforehand. */}
    <div className="panel-spot" />
    {/* The chooser takes the place of the hand work; a pause covers both. It takes the focus, which it can only once the list has gone. */}
    {prep && !paused && !placesOpen ? <PrepPanel {...prep} /> : task && <TaskPanel {...task} paused={paused} />}
    {shiftOpen && <ShiftPanel day={gameClock.day} serviceEnd={serviceEnd === undefined ? null : timeText(serviceEnd)} served={served} lost={lost} pass={kitchen.pass.length} stopList={stopList} notices={alert?.reasons ?? []} shift={shift} story={storyInColumn ? null : story} close={close} places={() => setPanel('places')} />}
    {placesOpen && <PlacesPanel places={places} activeHero={activeHero} selectHero={selectHero} said={said} switchPrompt={switchPrompt} shelve={kitchen.shelve ? shelveAndTake : null}
      close={() => { close(); requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.hud-info')?.focus()); }} />}
    {ticket && !paused && <TicketPanel key={ticket.id} ticket={ticket} refuse={refuseOrder} prioritize={prioritizeOrder} warn={warnGuest} close={close} />}
    {ordersOpen && <OrdersPanel tickets={kitchen.tickets} open={orderId => open({ orderId })} close={close} />}
    {repairOpen && <RepairPanel {...repair} close={close} />}
    <div className="side-column">
      {kitchen.tickets.length > 0 && <OrderTickets tickets={kitchen.tickets} shown={shownTickets} open={(orderId, button) => open({ orderId }, button)} showAll={button => open('orders', button)} />}
      {story && storyInColumn && <details className="compact-story"><summary>Розмова</summary>{story}</details>}
    </div>
    <div className="talk"><div className="toast-story">{(storyInColumn || !kitchen.tickets.length) && story}</div></div>
  </div>;
}
