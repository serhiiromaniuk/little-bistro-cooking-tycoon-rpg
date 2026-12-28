import { nameBistro, paintHall, type DecorEvent, type DecorRejection } from './decor.ts';
import { tryVariant, nameVariant, type LabEvent, type LabRejection } from './lab.ts';
import { changeFitting, type ModificationRejection, type FixRejection } from './modifications.ts';
import { handsHoldWare, sinkJob, startDishwasher, type WareEvent } from './wares.ts';
import type { ModStation } from '../content/modifications.ts';
import { isOut } from './breakdowns.ts';
import { patch, repair, type RepairEvent, type RepairRejection } from './repair.ts';
import { allocateSkill, type SkillEvent, type SkillRejection } from './skills.ts';
import { respecSkill, type RespecRejection } from './respec.ts';
import { buyItem, sellItem, setMenu, setPrice, type ItemEvent, type ItemRejection } from './items.ts';
import { acceptRecipe, declineRecipe, type AnnounceEvent } from './newRecipes.ts';
import { isTimedPhase, openBistro } from './clock.ts';
import { closeEarly, countEvents, goToNight, setSeating, startNextDay, takeLoan, takeSupplies, type DayEvent, type ShiftEvent, type ShiftRejection, type LoanEvent, type LoanRejection, type SuppliesEvent, type SuppliesRejection } from './day.ts';
import type { BooksEvent } from './ledger.ts';
import type { GrowthEvent } from './growth.ts';
import { closeComic, learn, openSection, seeScene, setHints, skipHint, type StoryEvent } from './story.ts';
import { type BasketLine } from './stock.ts';
import { buyStock, type PurchaseEvent, type PurchaseRejection } from './suppliers.ts';
import type { SupplierId } from '../content/suppliers.ts';
import type { StoveSlot } from '../content/layout.ts';
import type { HeatEvent } from './heat.ts';
import { ASIDE_ID, discardFood, ENTRANCE_ID, offersShelf, refuseOrder, shelveAndReturn, prioritizeOrder, useRejection, useTarget, type OrderEvent, type UseRejection } from './orders.ts';
import type { GuestEvent } from './guests.ts';
import { withRoutes } from './crowd.ts';
import { cancelWalk, orderWalk, type WalkRejection } from './movement.ts';
import { breakLeftTicks, setShiftHours, takeBreak, type BreakEvent, type BreakRejection, type ShiftHoursEvent, type ShiftHoursRejection } from './shift.ts';
import { startProject, type ProjectEvent, type ProjectRejection } from './works.ts';
import { dismissWorker, hireWorker, setShift, setWorkerJobs, setAssistantPrep, setFamilyDish, teachDish, type LessonRejection, type StaffEvent, type StaffRejection } from './staff.ts';
import { TAKE_ID, type PrepRejection, type RecipeEvent } from './recipes.ts';
import { heroRoles } from '../content/heroes.ts';
import { addPauseReason, isPaused, resume, type PauseController } from './pause.ts';
import type { GameState, HeroId, View } from './state.ts';
import { assignPrep, assignTask, cancelQueued, cancelTask, followFocus, queueTask, redirectPickup, setPassive, startQueued, startSinkJob, stroke, takeToRack, type QueueRejection, type TaskEvent, type TaskRejection } from './tasks.ts';

export type Command =
  | { type: 'SELECT_CHARACTER'; characterId: string }
  | { type: 'TOGGLE_OVERVIEW' }
  | { type: 'WALK'; characterId: string; targetId: string }
  | { type: 'PICKUP'; characterId: string; targetId: string }
  | { type: 'CANCEL_WALK'; characterId: string }
  /** `targetId` picks the station of an operation that has several, like the table to clear. */
  | { type: 'ASSIGN_TASK'; characterId: string; operationId: string; targetId?: string }
  /** Cuts portions of a dish ahead, with or without an order (TR §3.3 «T25 prep»). */
  | { type: 'PREP'; characterId: string; dishId: string; portions: number }
  /** Lines up one more job behind the current task (D11). */
  | { type: 'QUEUE_TASK'; characterId: string; operationId: string; targetId: string }
  | { type: 'CANCEL_QUEUED'; characterId: string }
  /** One good stroke by the hero working by hand. */
  | { type: 'GESTURE_PROGRESS'; characterId: string }
  | { type: 'START_DISHWASHER' }
  /** D09 at night: fits a modification to a station, or takes it off with null. */
  | { type: 'FIT_STATION'; station: ModStation; id: string | null }
  /** Pays to end today's breakdown (T36). */
  | { type: 'REPAIR' }
  | { type: 'PATCH' }
  | { type: 'SET_PASSIVE'; characterId: string }
  | { type: 'CANCEL_TASK'; characterId: string }
  | { type: 'REFUSE_ORDER'; orderId: string }
  | { type: 'PRIORITIZE_ORDER'; orderId: string }
  /** Throws away what the hero holds, wherever they are. */
  | { type: 'DISCARD_FOOD'; characterId: string }
  /** «Відкласти й зняти»: Lev leaves his load on the shelf and comes back for the pan at `targetId`. */
  | { type: 'SHELVE_AND_TAKE'; characterId: string; targetId: StoveSlot }
  /** The night's basket from one supplier, bought whole or not at all. */
  | { type: 'BUY_STOCK'; supplierId: SupplierId; lines: BasketLine[] }
  /** At night: the name over the door, and the hall's colours. */
  | { type: 'SET_BISTRO_NAME'; name: string }
  | { type: 'PAINT_HALL'; floor: string; wall: string }
  | { type: 'TRY_VARIANT'; variantId: string; sequence: number }
  | { type: 'NAME_VARIANT'; sequence: number; name: string }
  | { type: 'ALLOCATE_SKILL'; skillId: string }
  /** Gives a learned node back for money. */
  | { type: 'RESPEC_SKILL'; skillId: string }
  /** J02 at night: the dish the cook and the waiter take first, or null. */
  | { type: 'SET_FAMILY_DISH'; dishId: string | null }
  | { type: 'BUY_ITEM'; itemId: string }
  /** Gives equipment back for half its price. */
  | { type: 'SELL_ITEM'; itemId: string }
  /** The night loan, when it is offered. */
  | { type: 'TAKE_LOAN' }
  /** The free emergency menu, when no loan can be had. */
  | { type: 'TAKE_SUPPLIES' }
  | { type: 'SET_MENU'; dishIds: string[] }
  | { type: 'SET_PRICE'; dishId: string; priceMinor: number }
  /** The answer to a new recipe's card: into the menu, or «Не зараз». */
  | { type: 'ACCEPT_RECIPE' | 'DECLINE_RECIPE'; dishId: string }
  /** Building works, paid at once at night (T27). */
  | { type: 'START_PROJECT'; projectId: string }
  | { type: 'HIRE_WORKER'; workerId: string }
  | { type: 'DISMISS_WORKER'; workerId: string }
  /** Whether a hired worker is on the next shift. */
  | { type: 'SET_SHIFT'; workerId: string; works: boolean }
  | { type: 'SET_WORKER_JOBS'; workerId: string; jobs: import('../content/staff.ts').WorkerJob[] }
  /** A lesson for the hired cook, one dish at a time. */
  | { type: 'SET_ASSISTANT_PREP'; dishId: string | null; count: number }
  | { type: 'TEACH_DISH'; dishId: string }
  /** The length of the days that follow, chosen at night. */
  | { type: 'SET_SHIFT_HOURS'; hours: number }
  /** F11: Lev's one break of the shift. */
  | { type: 'TAKE_BREAK' }
  | { type: 'OPEN_BISTRO' }
  /** D05: «Повна посадка» on or off. */
  | { type: 'SET_SEATING'; stopped: boolean }
  /** D05: «Зачинити раніше». */
  | { type: 'CLOSE_EARLY' }
  /** From the evening report. */
  | { type: 'GO_TO_NIGHT' }
  /** From the night, into the next morning. */
  | { type: 'START_NEXT_DAY'; devShift?: GameState['devShift'] }
  /** «Зрозуміло» on the hint card. */
  | { type: 'SKIP_HINT'; lessonId: string }
  /** Also from the pause screen. */
  | { type: 'SET_HINTS'; on: boolean }
  /** A scene of the story is on screen. */
  | { type: 'SEE_SCENE'; sceneId: string }
  /** A section of the night was opened, which ends its «Нове». */
  | { type: 'OPEN_SECTION'; section: string }
  | { type: 'CLOSE_COMIC' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' };

export type DomainEvent =
  | { type: 'CHARACTER_SELECTED'; characterId: HeroId }
  | { type: 'VIEW_CHANGED'; view: View }
  | { type: 'WALK_ORDERED'; characterId: HeroId; targetId: string }
  | { type: 'WALK_CANCELLED'; characterId: HeroId; targetId: string }
  | { type: 'ORDER_PRIORITIZED'; orderId: string }
  /** Work already begun at a station was lost to another order or a cancel. */
  | { type: 'STEP_DROPPED'; characterId: HeroId; operationId: string }
  | { type: 'BISTRO_OPENED' }
  | { type: 'DISHWASHER_STARTED' }
  | { type: 'STATION_FITTED'; station: ModStation }
  | { type: 'PAUSED'; reason: 'manual' }
  | { type: 'RESUMED' }
  | DecorEvent | LabEvent | RepairEvent | ProjectEvent | SkillEvent | TaskEvent | ShiftEvent | ShiftHoursEvent | BreakEvent
  | WareEvent | HeatEvent | RecipeEvent | AnnounceEvent | OrderEvent | GuestEvent | PurchaseEvent | BooksEvent | DayEvent | ItemEvent | LoanEvent | SuppliesEvent | GrowthEvent | StoryEvent | StaffEvent;

export interface TickResult {
  changed: boolean;
  events: DomainEvent[];
}

export type CommandResult =
  | (TickResult & { accepted: true })
  | (TickResult & { accepted: false; reason: RejectionReason });

export type RejectionReason =
  | DecorRejection | LabRejection | ModificationRejection | FixRejection | 'not-fitted' | RepairRejection | ProjectRejection | SkillRejection | ShiftRejection | ShiftHoursRejection | BreakRejection | 'on-break' | PrepRejection | 'dishwasher-unavailable' | 'unknown-order' | 'empty-hands' | 'paused' | 'wrong-phase' | 'unknown-character' | 'not-walking' | 'resume-blocked' | 'not-paused' | WalkRejection | TaskRejection | QueueRejection | 'nothing-queued' | UseRejection | PurchaseRejection | ItemRejection | LoanRejection | SuppliesRejection | 'unknown-hint' | 'unknown-scene' | 'closed-section' | StaffRejection | LessonRejection | RespecRejection;

const rejected = (reason: RejectionReason): CommandResult => ({ accepted: false, reason, changed: false, events: [] });
const accepted = (events: DomainEvent[]): CommandResult => ({ accepted: true, changed: events.length > 0, events });
/** Lev takes no work while he rests. */
const resting = (state: GameState, heroId: HeroId) => heroId === 'hero-1' && breakLeftTicks(state) > 0;

/** The orders a hero can be given that take them off their work. Throwing food away says so itself. */
const DROPS: ReadonlySet<Command['type']> = new Set<Command['type']>(['WALK', 'CANCEL_WALK', 'PICKUP', 'ASSIGN_TASK', 'PREP', 'CANCEL_TASK', 'SHELVE_AND_TAKE']);

/** Applies a command atomically to the game and session pause controller. */
export function dispatch(state: GameState, pause: PauseController, command: Command): CommandResult {
  const tasks = state.characters.map(({ task }) => task);
  const result = withRoutes(state, () => apply(state, pause, command));
  if (DROPS.has(command.type)) state.characters.forEach(({ id, task }, i) => {
    const before = tasks[i];
    if (before && before !== task && before.progress > 0) result.events.push({ type: 'STEP_DROPPED', characterId: id, operationId: before.operationId });
  });
  countEvents(state.tally, result.events);
  learn(state.story, result.events);
  return result;
}

function apply(state: GameState, pause: PauseController, command: Command): CommandResult {
  // Once the ingredients leave stock, the trip finishes before any new order can replace it.
  if ('characterId' in command && (DROPS.has(command.type) || command.type === 'DISCARD_FOOD')) {
    const hero = state.characters.find(h => h.id === command.characterId);
    if (hero?.task?.operationId === TAKE_ID && hero.carrying && !isPaused(pause)) return rejected('hero-busy');
  }
  switch (command.type) {
    case 'SET_BISTRO_NAME':
    case 'PAINT_HALL': {
      if (isPaused(pause)) return rejected('paused');
      const result = command.type === 'SET_BISTRO_NAME' ? nameBistro(state, command.name) : paintHall(state, command.floor, command.wall);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'TRY_VARIANT':
    case 'NAME_VARIANT': {
      if (isPaused(pause)) return rejected('paused');
      const result = command.type === 'TRY_VARIANT' ? tryVariant(state, command.variantId, command.sequence) : nameVariant(state, command.sequence, command.name);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'SELECT_CHARACTER': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return { accepted: false, reason: 'unknown-character', changed: false, events: [] };
      const events: DomainEvent[] = [];
      if (state.activeCharacterId !== character.id) {
        state.activeCharacterId = character.id;
        events.push({ type: 'CHARACTER_SELECTED', characterId: character.id });
      }
      // Any portrait tap returns to focus, also on the hero who is already active.
      if (state.view !== 'focus') {
        state.view = 'focus';
        events.push({ type: 'VIEW_CHANGED', view: state.view });
      }
      // A repeated tap on the hero in front changes nothing, so a task left passive stays so.
      if (events.length > 0) events.push(...followFocus(state));
      return accepted(events);
    }
    case 'TOGGLE_OVERVIEW': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      state.view = state.view === 'overview' ? 'focus' : 'overview';
      return accepted([{ type: 'VIEW_CHANGED', view: state.view }, ...followFocus(state)]);
    }
    case 'WALK': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      // A walk ordered while ticks are frozen would hold its target without ever arriving.
      if (!isTimedPhase(state.phase)) return { accepted: false, reason: 'wrong-phase', changed: false, events: [] };
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return { accepted: false, reason: 'unknown-character', changed: false, events: [] };
      if (resting(state, character.id)) return rejected('on-break');
      // A tap on the shelf on the way to the bin beside it keeps the load after all.
      if (character.walk?.bin && command.targetId === ASIDE_ID) {
        delete character.walk.bin;
        return accepted([{ type: 'WALK_ORDERED', characterId: character.id, targetId: ASIDE_ID }]);
      }
      // Finish an interrupted sink job before collecting another load.
      if (character.id === 'hero-1' && command.targetId === 'rack' && !character.carrying && !character.load && sinkJob(state, character)) {
        const events = assignTask(state, character, 'wash');
        return typeof events === 'string' ? rejected(events) : accepted(events);
      }
      // The walk to a station is the tap on it, so a tap that could do nothing moves nobody.
      const unusable = useRejection(state, character, command.targetId);
      if (unusable) return rejected(unusable);
      const changed = orderWalk(state, character, command.targetId);
      if (typeof changed === 'string') return { accepted: false, reason: changed, changed: false, events: [] };
      const events: DomainEvent[] = changed ? [{ type: 'WALK_ORDERED', characterId: character.id, targetId: command.targetId }] : [];
      // An order to anywhere else replaces the task. Its walk has just been replaced above.
      // A dish brought to the table she is warning is served, so the tap ends the warning too.
      const { task } = character;
      if (task && (task.targetId !== command.targetId || (task.guestId && character.carrying))) {
        character.task = null;
        delete character.queued;
        delete character.stops;
        events.push({ type: 'TASK_CANCELLED', characterId: character.id, operationId: task.operationId });
      }
      // A hero already standing there has arrived; otherwise the step that arrives acts.
      if (!character.walk) events.push(...useTarget(state, character, command.targetId));
      events.push(...startQueued(state));
      return accepted(events);
    }
    case 'PRIORITIZE_ORDER': {
      if (isPaused(pause)) return rejected('paused');
      const changed = prioritizeOrder(state, command.orderId);
      return changed === 'unknown-order' ? rejected(changed) : accepted(changed ? [{ type: 'ORDER_PRIORITIZED', orderId: command.orderId }, ...redirectPickup(state)] : []);
    }
    case 'REFUSE_ORDER': {
      if (isPaused(pause)) return rejected('paused');
      const events = refuseOrder(state, command.orderId);
      // A refused guest is not warned any more, which can free the hero for the next job.
      return typeof events === 'string' ? rejected(events) : accepted([...events, ...startQueued(state)]);
    }
    case 'SHELVE_AND_TAKE': {
      if (isPaused(pause)) return rejected('paused');
      if (!isTimedPhase(state.phase)) return rejected('wrong-phase');
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return rejected('unknown-character');
      if (resting(state, character.id)) return rejected('on-break');
      // The pan may have burnt or the shelf filled since the button was shown.
      if (!offersShelf(state, character, command.targetId)) return rejected(useRejection(state, character, command.targetId) ?? 'nothing-to-set-aside');
      if (character.walk?.targetId !== ASIDE_ID) {
        const ordered = orderWalk(state, character, ASIDE_ID);
        if (typeof ordered === 'string') return rejected(ordered);
      }
      const events: DomainEvent[] = [];
      const { task } = character;
      if (task) {
        character.task = null;
        delete character.queued;
        events.push({ type: 'TASK_CANCELLED', characterId: character.id, operationId: task.operationId });
      }
      if (!character.walk) return accepted([...events, ...shelveAndReturn(state, character, command.targetId)]);
      delete character.walk.bin;
      character.walk.back = command.targetId;
      return accepted([...events, { type: 'WALK_ORDERED', characterId: character.id, targetId: ASIDE_ID }]);
    }
    case 'DISCARD_FOOD': {
      if (isPaused(pause)) return rejected('paused');
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return rejected('unknown-character');
      if (!character.carrying) return rejected('empty-hands');
      // The bin is beside the shelf, so Lev takes his load there first.
      if (heroRoles[character.id].zone === 'kitchen' && isTimedPhase(state.phase)) {
        if (resting(state, character.id)) return rejected('on-break');
        if (character.walk?.targetId !== ASIDE_ID) {
          const ordered = orderWalk(state, character, ASIDE_ID);
          if (typeof ordered === 'string') return rejected(ordered);
        }
        const events: DomainEvent[] = [];
        const { task } = character;
        if (task) {
          character.task = null;
          delete character.queued;
          events.push({ type: 'TASK_CANCELLED', characterId: character.id, operationId: task.operationId });
        }
        if (!character.walk) {
          const binned = discardFood(state, character);
          return accepted([...events, ...(typeof binned === 'string' ? [] : binned)]);
        }
        character.walk.bin = true;
        return accepted([...events, { type: 'WALK_ORDERED', characterId: character.id, targetId: ASIDE_ID }]);
      }
      // The hall has no bin: Mira scrapes it off where she is and carries the plate to the rack herself.
      const events = discardFood(state, character);
      if (typeof events === 'string') return rejected(events);
      if (!handsHoldWare(character) || !isTimedPhase(state.phase)) return accepted(events);
      return accepted([...events, ...(character.task ? cancelTask(state, character) : takeToRack(state, character))]);
    }
    case 'ALLOCATE_SKILL': {
      if (isPaused(pause)) return rejected('paused');
      const result = allocateSkill(state, command.skillId);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'RESPEC_SKILL': {
      if (isPaused(pause)) return rejected('paused');
      const result = respecSkill(state, command.skillId);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'SET_FAMILY_DISH': {
      if (isPaused(pause)) return rejected('paused');
      const result = setFamilyDish(state, command.dishId);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'FIT_STATION': {
      if (isPaused(pause)) return rejected('paused');
      const reason = changeFitting(state, command.station, command.id);
      return reason ? rejected(reason) : accepted([{ type: 'STATION_FITTED', station: command.station }]);
    }
    case 'BUY_ITEM': {
      if (isPaused(pause)) return rejected('paused');
      const result = buyItem(state, command.itemId);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'SELL_ITEM': {
      if (isPaused(pause)) return rejected('paused');
      const result = sellItem(state, command.itemId);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'TAKE_LOAN': {
      if (isPaused(pause)) return rejected('paused');
      const result = takeLoan(state);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'TAKE_SUPPLIES': {
      if (isPaused(pause)) return rejected('paused');
      const result = takeSupplies(state);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'SET_PRICE': {
      if (isPaused(pause)) return rejected('paused');
      const result = setPrice(state, command.dishId, command.priceMinor);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'SET_MENU': {
      if (isPaused(pause)) return rejected('paused');
      const result = setMenu(state, command.dishIds);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'ACCEPT_RECIPE':
    case 'DECLINE_RECIPE': {
      if (isPaused(pause)) return rejected('paused');
      const result = command.type === 'ACCEPT_RECIPE' ? acceptRecipe(state, command.dishId) : declineRecipe(state, command.dishId);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'START_PROJECT': {
      if (isPaused(pause)) return rejected('paused');
      const result = startProject(state, command.projectId);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'HIRE_WORKER':
    case 'DISMISS_WORKER':
    case 'SET_SHIFT': {
      if (isPaused(pause)) return rejected('paused');
      const result = command.type === 'HIRE_WORKER' ? hireWorker(state, command.workerId)
        : command.type === 'DISMISS_WORKER' ? dismissWorker(state, command.workerId) : setShift(state, command.workerId, command.works);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'SET_WORKER_JOBS': {
      if (isPaused(pause)) return rejected('paused');
      const result = setWorkerJobs(state, command.workerId, command.jobs);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'SET_ASSISTANT_PREP': {
      if (isPaused(pause)) return rejected('paused');
      const result = setAssistantPrep(state, command.dishId, command.count);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'TEACH_DISH': {
      if (isPaused(pause)) return rejected('paused');
      const result = teachDish(state, command.dishId);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'BUY_STOCK': {
      if (isPaused(pause)) return rejected('paused');
      const events = buyStock(state, command.supplierId, command.lines);
      if (typeof events === 'string') return rejected(events);
      state.newRecipes.unbought = false;
      return accepted(events);
    }
    case 'CANCEL_WALK': {
      if (isPaused(pause)) return { accepted: false, reason: 'paused', changed: false, events: [] };
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return { accepted: false, reason: 'unknown-character', changed: false, events: [] };
      const targetId = cancelWalk(state, character);
      if (targetId === null) return { accepted: false, reason: 'not-walking', changed: false, events: [] };
      const events: DomainEvent[] = [{ type: 'WALK_CANCELLED', characterId: character.id, targetId }];
      // A task still on its way cannot go on without the walk.
      if (character.task?.stage === 'walking') events.push(...cancelTask(state, character));
      return accepted(events);
    }
    case 'PICKUP':
      return apply(state, pause, { ...command, type: 'ASSIGN_TASK', operationId: TAKE_ID });
    case 'ASSIGN_TASK':
    case 'PREP':
    case 'QUEUE_TASK':
    case 'CANCEL_QUEUED':
    case 'GESTURE_PROGRESS':
    case 'SET_PASSIVE':
    case 'CANCEL_TASK': {
      if (isPaused(pause)) return rejected('paused');
      // Releasing a station or letting go of it is fine when ticks are frozen; new work is not.
      if ((command.type === 'ASSIGN_TASK' || command.type === 'PREP' || command.type === 'QUEUE_TASK' || command.type === 'GESTURE_PROGRESS') && !isTimedPhase(state.phase)) return rejected('wrong-phase');
      const character = state.characters.find(({ id }) => id === command.characterId);
      if (!character) return rejected('unknown-character');
      if ((command.type === 'ASSIGN_TASK' || command.type === 'PREP') && resting(state, character.id)) return rejected('on-break');
      if (command.type !== 'ASSIGN_TASK' && command.type !== 'PREP' && command.type !== 'QUEUE_TASK' && !character.task
        // A job lined up behind clearing is still there on the way to the rack.
        && !(command.type === 'CANCEL_QUEUED' && character.queued)) return rejected('no-task');
      const events = command.type === 'ASSIGN_TASK' ? assignTask(state, character, command.operationId, command.targetId)
        : command.type === 'PREP' ? assignPrep(state, character, command.dishId, command.portions)
        : command.type === 'QUEUE_TASK' ? queueTask(state, character, command.operationId, command.targetId)
        : command.type === 'CANCEL_QUEUED' ? cancelQueued(character)
        : command.type === 'GESTURE_PROGRESS' ? stroke(character, state)
          : command.type === 'SET_PASSIVE' ? setPassive(character)
            : cancelTask(state, character);
      if (typeof events === 'string') return rejected(events);
      // Sent to write the board where they already stand, a hero has arrived at the door all the same.
      const atDoor = command.type === 'ASSIGN_TASK' && character.task?.targetId === ENTRANCE_ID && !character.walk;
      return accepted(atDoor ? [...events, ...useTarget(state, character, ENTRANCE_ID)] : events);
    }
    case 'START_DISHWASHER': {
      if (isPaused(pause)) return rejected('paused');
      if (!isTimedPhase(state.phase)) return rejected('wrong-phase');
      if (isOut(state, 'dishwasher')) return rejected('broken');
      if (!startDishwasher(state)) return rejected('dishwasher-unavailable');
      // With the sink emptied into the machine, what was washed by hand is still to be stacked.
      const lev = state.characters.find(({ id }) => id === 'hero-1')!;
      return accepted([{ type: 'DISHWASHER_STARTED' }, ...sinkJob(state, lev) === 'stack' ? startSinkJob(state, lev) : []]);
    }
    case 'PATCH': {
      if (isPaused(pause)) return rejected('paused');
      const result = patch(state);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'REPAIR': {
      if (isPaused(pause)) return rejected('paused');
      const result = repair(state);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'SET_SHIFT_HOURS': {
      if (isPaused(pause)) return rejected('paused');
      const result = setShiftHours(state, command.hours);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'TAKE_BREAK': {
      if (isPaused(pause)) return rejected('paused');
      const result = takeBreak(state);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'OPEN_BISTRO': {
      if (isPaused(pause)) return rejected('paused');
      if (!openBistro(state)) return rejected('wrong-phase');
      return accepted([{ type: 'BISTRO_OPENED' }]);
    }
    case 'SET_SEATING': {
      if (isPaused(pause)) return rejected('paused');
      const result = setSeating(state, command.stopped);
      return typeof result === 'string' ? rejected(result) : accepted(result);
    }
    case 'CLOSE_EARLY': {
      if (isPaused(pause)) return rejected('paused');
      const events: (DayEvent | GuestEvent)[] = [];
      const refused = closeEarly(state, events);
      return refused ? rejected(refused) : accepted(events);
    }
    case 'GO_TO_NIGHT': {
      if (isPaused(pause)) return rejected('paused');
      const events: GrowthEvent[] = [];
      return goToNight(state, events) ? accepted([{ type: 'NIGHT_STARTED' }, ...events]) : rejected('wrong-phase');
    }
    case 'START_NEXT_DAY': {
      if (isPaused(pause)) return rejected('paused');
      return startNextDay(state, command.devShift) ? accepted([{ type: 'DAY_STARTED' }]) : rejected('wrong-phase');
    }
    case 'SKIP_HINT': {
      if (isPaused(pause)) return rejected('paused');
      const events = skipHint(state, command.lessonId);
      return typeof events === 'string' ? rejected(events) : accepted(events);
    }
    // Allowed while paused: the pause screen has the switch.
    case 'SET_HINTS': return accepted(setHints(state, command.on));
    // Also while paused: a loaded game waits on the pause screen with its scene already under it.
    case 'SEE_SCENE': {
      const events = seeScene(state, command.sceneId);
      return typeof events === 'string' ? rejected(events) : accepted(events);
    }
    case 'OPEN_SECTION': {
      const events = openSection(state, command.section);
      return typeof events === 'string' ? rejected(events) : accepted(events);
    }
    case 'CLOSE_COMIC': return accepted(closeComic(state));
    case 'PAUSE': {
      const changed = addPauseReason(pause, 'manual');
      return { accepted: true, changed, events: changed ? [{ type: 'PAUSED', reason: 'manual' }] : [] };
    }
    case 'RESUME': {
      if (!isPaused(pause)) return { accepted: false, reason: 'not-paused', changed: false, events: [] };
      if (!resume(pause)) return { accepted: false, reason: 'resume-blocked', changed: false, events: [] };
      return { accepted: true, changed: true, events: [{ type: 'RESUMED' }] };
    }
  }
}
