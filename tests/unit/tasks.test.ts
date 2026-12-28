import { describe, expect, it } from 'vitest';
import { step } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type HeroId } from '../../src/core/state';
import { fullPatience, type Guest } from '../../src/core/guests';
import { awaitEggs, raw } from './waiting';
import { startQueued, type TaskEvent } from '../../src/core/tasks';
import { levCall, miraCall } from '../../src/core/orders';

/** A new game. hero-1 starts in the kitchen, two cells of walking from the cutting board. */
function game() {
  const state = awaitEggs(createGameState(0));
  state.characters[0]!.carrying = raw('salad');
  const pause = createPauseController();
  const events: (DomainEvent | TaskEvent)[] = [];
  const send = (command: Command) => {
    const before = structuredClone(state);
    const result = dispatch(state, pause, command);
    if (!result.accepted) expect(state).toEqual(before);
    events.push(...result.events);
    return result;
  };
  const tick = (count: number) => {
    for (let i = 0; i < count; i += 1) step(state, pause, events as TaskEvent[]);
  };
  const hero = (id: HeroId = 'hero-1') => state.characters.find((character) => character.id === id)!;
  const assign = (characterId: HeroId = 'hero-1') => send({ type: 'ASSIGN_TASK', characterId, operationId: 'chop' });
  const stroke = (characterId: HeroId = 'hero-1') => send({ type: 'GESTURE_PROGRESS', characterId });
  const select = (characterId: HeroId) => send({ type: 'SELECT_CHARACTER', characterId });
  /** Ticks until the hero stands at the board with work ahead. */
  const arrive = (id: HeroId = 'hero-1') => {
    while (hero(id).task?.stage === 'walking') tick(1);
    expect(hero(id).task).toMatchObject({ stage: 'working', progress: 0 });
  };
  const completions = () => events.filter(({ type }) => type === 'TASK_COMPLETED');
  return { state, pause, events, send, tick, hero, assign, stroke, select, arrive, completions };
}

const walkTo = (targetId: string, characterId: HeroId = 'hero-1'): Command => ({ type: 'WALK', characterId, targetId });

describe('assigning the chop', () => {
  it('reserves the board, walks there and starts by hand on arrival', () => {
    const { hero, assign, tick } = game();

    expect(assign()).toEqual({ accepted: true, changed: true, events: [{ type: 'TASK_ASSIGNED', characterId: 'hero-1', operationId: 'chop' }] });
    expect(hero().walk?.targetId).toBe('cutting-board');
    expect(hero().task).toEqual({ operationId: 'chop', targetId: 'cutting-board', stage: 'walking', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: 'salad' });

    tick(hero().walk!.path.length * 3);
    expect(hero()).toMatchObject({ cell: { x: 2, y: 1 }, walk: null, task: { stage: 'working', mode: 'manual', progress: 0 } });
    tick(1);
    expect(hero().task!.progress).toBe(3);
  });

  it('starts at once when the hero already stands at the board', () => {
    const { hero, send, tick, assign } = game();
    send(walkTo('cutting-board'));
    tick(30);

    assign();

    expect(hero()).toMatchObject({ walk: null, task: { stage: 'working', mode: 'manual' } });
  });

  it('takes over a walk already heading to the board', () => {
    const { hero, send, tick, assign } = game();
    send(walkTo('cutting-board'));
    tick(4);
    const walk = structuredClone(hero().walk);

    expect(assign().accepted).toBe(true);

    expect(hero().walk).toEqual(walk);
    expect(hero().task!.stage).toBe('walking');
  });

  it('arrives passive for a hero who is not in front of the player', () => {
    const { hero, assign, select, arrive } = game();
    assign();
    select('hero-2');

    arrive();

    expect(hero().task!.mode).toBe('passive');
  });

  it('rejects unknown heroes and operations, paused orders and a frozen phase', () => {
    const { state, pause, send, assign } = game();
    expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-3', operationId: 'chop' })).toMatchObject({ accepted: false, reason: 'unknown-character' });
    expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'juggle' })).toMatchObject({ accepted: false, reason: 'unknown-operation' });
    state.phase = 'evening';
    expect(assign()).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    state.phase = 'service';
    send({ type: 'PAUSE' });
    for (const type of ['GESTURE_PROGRESS', 'SET_PASSIVE', 'CANCEL_TASK'] as const) {
      expect(send({ type, characterId: 'hero-1' })).toMatchObject({ accepted: false, reason: 'paused' });
    }
    expect(assign()).toMatchObject({ accepted: false, reason: 'paused' });
    expect(pause.latched).toBe(true);
  });

  it('repeats nothing when the same hero is asked again', () => {
    const { hero, assign, tick, arrive } = game();
    assign();
    expect(assign()).toEqual({ accepted: true, changed: false, events: [] });
    arrive();
    tick(10);

    expect(assign()).toEqual({ accepted: true, changed: false, events: [] });
    expect(hero().task!.progress).toBe(36);
  });
});

describe('progress', () => {
  it('finishes in exactly 50 passive ticks and completes once', () => {
    const { hero, assign, send, tick, arrive, events, completions } = game();
    assign();
    arrive();
    send({ type: 'SET_PASSIVE', characterId: 'hero-1' });

    tick(49);
    expect(hero().task!.progress).toBe(176);
    expect(completions()).toEqual([]);
    tick(1);
    expect(hero().task).toBeNull();
    tick(100);
    expect(completions()).toEqual([{ type: 'TASK_COMPLETED', characterId: 'hero-1', operationId: 'chop' }]);
    expect(events.filter(({ type }) => type === 'TASK_ASSIGNED')).toHaveLength(1);
  });

  it('finishes in exactly 25 ticks with five spaced strokes', () => {
    const { hero, assign, stroke, tick, arrive, completions } = game();
    assign();
    arrive();

    for (let i = 0; i < 5; i += 1) {
      expect(stroke().accepted).toBe(true);
      tick(i === 4 ? 4 : 5);
      expect(hero().task).not.toBeNull();
      if (i === 4) tick(1);
    }

    expect(hero().task).toBeNull();
    expect(completions()).toHaveLength(1);
  });

  it('does not stack strokes', () => {
    const { hero, assign, stroke, tick, arrive } = game();
    assign();
    arrive();

    expect(stroke().changed).toBe(true);
    expect(stroke()).toEqual({ accepted: true, changed: false, events: [] });
    tick(7);

    expect(hero().task).toMatchObject({ progress: 47, boostTicks: 0 });
  });

  it('leaves exactly the remaining passive time after work by hand', () => {
    const { hero, assign, stroke, send, tick, arrive, completions } = game();
    assign();
    arrive();
    for (const ticks of [6, 6, 3]) {
      stroke();
      tick(ticks);
    }
    expect(hero().task).toMatchObject({ progress: 108, boostTicks: 3 });

    send({ type: 'SET_PASSIVE', characterId: 'hero-1' });

    expect(hero().task).toMatchObject({ mode: 'passive', progress: 108, boostTicks: 0 });
    tick(19);
    expect(completions()).toEqual([]);
    tick(1);
    expect(completions()).toHaveLength(1);
    expect(hero().task).toBeNull();
  });

  it('takes strokes only from a hero working by hand', () => {
    const { assign, stroke, send, arrive } = game();
    expect(stroke()).toMatchObject({ accepted: false, reason: 'no-task' });
    assign();
    expect(stroke()).toMatchObject({ accepted: false, reason: 'not-manual' });
    arrive();
    send({ type: 'SET_PASSIVE', characterId: 'hero-1' });
    expect(stroke()).toMatchObject({ accepted: false, reason: 'not-manual' });
  });

  it('stands still while paused and in the evening', () => {
    const { state, hero, assign, send, tick, arrive } = game();
    assign();
    arrive();
    tick(2);
    send({ type: 'PAUSE' });
    tick(100);
    expect(hero().task!.progress).toBe(7);
    send({ type: 'RESUME' });

    Object.assign(state, { phase: 'evening', phaseStartTick: state.tick });
    tick(10);
    expect(hero().task!.progress).toBe(7);
    expect(send({ type: 'GESTURE_PROGRESS', characterId: 'hero-1' })).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    expect(send({ type: 'CANCEL_TASK', characterId: 'hero-1' }).accepted).toBe(true);
  });
});

describe('manual and passive', () => {
  function working() {
    const session = game();
    session.assign();
    session.arrive();
    session.stroke();
    return session;
  }
  const passive = { mode: 'passive', boostTicks: 0 };

  it('hands over on a portrait switch and back on the return, keeping the progress', () => {
    const { hero, select, tick } = working();
    tick(2);

    expect(select('hero-2').events).toEqual([
      { type: 'CHARACTER_SELECTED', characterId: 'hero-2' },
      { type: 'TASK_MODE_CHANGED', characterId: 'hero-1', mode: 'passive' },
    ]);
    expect(hero().task).toMatchObject({ ...passive, progress: 14 });
    tick(2);
    expect(select('hero-1').events).toContainEqual({ type: 'TASK_MODE_CHANGED', characterId: 'hero-1', mode: 'manual' });
    expect(hero().task).toMatchObject({ mode: 'manual', progress: 21 });
  });

  it('is passive in overview and manual again in focus', () => {
    const { hero, send } = working();

    send({ type: 'TOGGLE_OVERVIEW' });
    expect(hero().task).toMatchObject(passive);
    send({ type: 'TOGGLE_OVERVIEW' });
    expect(hero().task!.mode).toBe('manual');
    send({ type: 'TOGGLE_OVERVIEW' });
    send({ type: 'SELECT_CHARACTER', characterId: 'hero-1' });
    expect(hero().task!.mode).toBe('manual');
  });

  it('stays passive after SET_PASSIVE until the hero taps the board again', () => {
    const { hero, send, select, assign } = working();
    send({ type: 'SET_PASSIVE', characterId: 'hero-1' });

    expect(select('hero-1').changed).toBe(false);
    expect(hero().task).toMatchObject(passive);
    expect(assign().events).toEqual([{ type: 'TASK_MODE_CHANGED', characterId: 'hero-1', mode: 'manual' }]);
    expect(hero().task!.mode).toBe('manual');
  });

  it('does not let a tap in overview take the task by hand', () => {
    const { hero, send, assign } = working();
    send({ type: 'TOGGLE_OVERVIEW' });

    expect(assign()).toEqual({ accepted: true, changed: false, events: [] });
    expect(hero().task).toMatchObject(passive);
  });
});

describe('the other hero\'s station (TR «T19 roles»)', () => {
  it.each([['idle', false], ['taken', true]])('is refused to the daughter while %s, changing nothing', (_, taken) => {
    const { hero, assign, send, arrive } = game();
    if (taken) {
      assign('hero-1');
      arrive();
    }
    expect(assign('hero-2')).toMatchObject({ accepted: false, reason: 'other-hero' });
    expect(send(walkTo('cutting-board', 'hero-2'))).toMatchObject({ accepted: false, reason: 'other-hero' });
    expect(hero('hero-2')).toMatchObject({ walk: null, task: null });
  });
});

describe('ending a task early', () => {
  it.each<[string, Command]>([
    ['CANCEL_TASK', { type: 'CANCEL_TASK', characterId: 'hero-1' }],
    ['CANCEL_WALK', { type: 'CANCEL_WALK', characterId: 'hero-1' }],
  ])('%s on the way drops the task and finishes only the begun step', (_, command) => {
    const { hero, assign, tick, send, completions } = game();
    assign();
    tick(1);

    const result = send(command);

    expect(result.events).toContainEqual({ type: 'TASK_CANCELLED', characterId: 'hero-1', operationId: 'chop' });
    expect(hero()).toMatchObject({ task: null, walk: { targetId: null } });
    tick(100);
    expect(hero().walk).toBeNull();
    expect(completions()).toEqual([]);
  });

  it('replaces the task with a new order and loses its progress', () => {
    const { hero, assign, tick, send, arrive } = game();
    assign();
    arrive();
    tick(5);

    expect(send(walkTo('fridge')).events).toEqual([
      { type: 'WALK_ORDERED', characterId: 'hero-1', targetId: 'fridge' },
      { type: 'TASK_CANCELLED', characterId: 'hero-1', operationId: 'chop' },
      { type: 'STEP_DROPPED', characterId: 'hero-1', operationId: 'chop' },
    ]);
    expect(hero().task).toBeNull();
    assign();
    arrive();
    expect(hero().task!.progress).toBe(0);
  });

  it('keeps the task when the new order is rejected or aims at the board itself', () => {
    const { hero, assign, tick, send, arrive } = game();
    assign();
    arrive();
    tick(5);

    expect(send(walkTo('table-1')).accepted).toBe(false);
    expect(send(walkTo('cutting-board'))).toEqual({ accepted: true, changed: false, events: [] });
    expect(send({ type: 'CANCEL_WALK', characterId: 'hero-1' })).toMatchObject({ accepted: false, reason: 'not-walking' });
    expect(hero().task!.progress).toBe(18);
  });

  it('reports no task to cancel or set aside', () => {
    const { send } = game();
    for (const type of ['CANCEL_TASK', 'SET_PASSIVE'] as const) {
      expect(send({ type, characterId: 'hero-1' })).toMatchObject({ accepted: false, reason: 'no-task' });
    }
  });
});

describe('the professional knife', () => {
  /** A game where the board is at work on the salad, or about to be. */
  const chopping = (knife: boolean, mode: 'manual' | 'passive') => {
    const one = game();
    if (knife) Object.assign(one.state, { items: ['pro-knife'], skills: ['F01'] });
    one.assign();
    if (mode === 'passive') one.send({ type: 'SET_PASSIVE', characterId: 'hero-1' });
    one.arrive();
    return one;
  };
  /** Ticks of work until the chop is done, with a stroke before every tick when by hand. */
  const ticksOfWork = (one: ReturnType<typeof game>, byHand: boolean) => {
    let ticks = 0;
    for (; one.hero().task; ticks += 1) {
      if (byHand) one.stroke();
      one.tick(1);
    }
    return ticks;
  };

  it.each([['passive', 50, 40], ['manual', 25, 20]] as const)('cuts the %s chop by 20%%: %i ticks become %i', (mode, bare, sharp) => {
    expect(ticksOfWork(chopping(false, mode), mode === 'manual')).toBe(bare);
    expect(ticksOfWork(chopping(true, mode), mode === 'manual')).toBe(sharp);
  });

  it('keeps the share done of a chop left over from before the purchase', () => {
    const one = chopping(false, 'passive');
    one.tick(40);
    expect(one.hero().task!.progress).toBe(144);
    Object.assign(one.state, { phase: 'night', skills: ['F01'] });
    expect(one.send({ type: 'BUY_ITEM', itemId: 'pro-knife' }).accepted).toBe(true);
    expect(one.hero().task!.progress).toBe(115);
  });
});

describe('the daughter’s queue (D11)', () => {
  /** The daughter in front, with a dirty table-1, a board and the skill. */
  const hall = () => {
    const one = game();
    Object.assign(one.state, { skills: ['D03', 'D11'], items: ['chalkboard'] });
    Object.assign(one.state.tableWares, { 'table-1': 'plate', 'table-2': 'cup' });
    one.select('hero-2');
    const daughter = () => one.hero('hero-2');
    const clear = (targetId = 'table-1') => one.send({ type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'clear', targetId });
    const queue = (operationId = 'board', targetId = 'entrance', characterId: HeroId = 'hero-2') => one.send({ type: 'QUEUE_TASK', characterId, operationId, targetId });
    /** Ticks until the daughter has nothing left to do. */
    const finish = () => {
      for (let ticks = 0; daughter().task || daughter().load; ticks += 1) {
        expect(ticks).toBeLessThan(500);
        one.tick(1);
      }
    };
    return { ...one, daughter, clear, queue, finish };
  };
  const done = (one: ReturnType<typeof hall>) => one.completions().map(event => (event as { operationId: string }).operationId);

  it('does both jobs once, one after the other, with the cook in front', () => {
    const one = hall();
    one.clear();
    expect(one.queue()).toMatchObject({ accepted: true, events: [{ type: 'TASK_QUEUED', characterId: 'hero-2', operationId: 'board' }] });
    one.select('hero-1');
    one.finish();
    expect(done(one)).toEqual(['clear', 'board']);
    expect(one.daughter()).not.toHaveProperty('queued');
    one.tick(200);
    expect(done(one)).toEqual(['clear', 'board']);
  });

  it('takes only hall work, one job deep, for a busy daughter who has the skill', () => {
    const one = hall();
    expect(one.queue()).toMatchObject({ accepted: false, reason: 'no-task' });
    one.clear();
    for (const [operationId, targetId] of [['wash', 'sink'], ['assemble', 'counter'], ['warn', 'table-2']]) {
      expect(one.queue(operationId, targetId)).toMatchObject({ accepted: false, reason: 'not-hall-work' });
    }
    expect(one.queue('board', 'sink')).toMatchObject({ accepted: false, reason: 'unknown-target' });
    expect(one.queue('clear', 'table-1')).toMatchObject({ accepted: false, reason: 'duplicate-task' });
    expect(one.queue('board', 'entrance', 'hero-1')).toMatchObject({ accepted: false, reason: 'other-hero' });
    one.state.skills = ['D03'];
    expect(one.queue()).toMatchObject({ accepted: false, reason: 'skill-locked' });
    one.state.skills = ['D03', 'D11'];
    expect(one.queue().accepted).toBe(true);
    expect(one.queue('clear', 'table-2')).toMatchObject({ accepted: false, reason: 'queue-full' });
  });

  it('drops a job that has nothing left to do by the time it could start', () => {
    const one = hall();
    one.send({ type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'board', targetId: 'entrance' });
    one.queue('clear', 'table-2');
    one.state.tableWares['table-2'] = null;
    one.finish();
    expect(done(one)).toEqual(['board']);
    expect(one.daughter()).toMatchObject({ walk: null, task: null });
    expect(one.daughter()).not.toHaveProperty('queued');
  });

  it.each([
    ['cancelling the queued job', { type: 'CANCEL_QUEUED', characterId: 'hero-2' }, true],
    ['cancelling the task', { type: 'CANCEL_TASK', characterId: 'hero-2' }, false],
    ['cancelling the walk to it', { type: 'CANCEL_WALK', characterId: 'hero-2' }, false],
    ['other work', { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'board', targetId: 'entrance' }, false],
    ['a walk elsewhere', { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' }, false],
  ] as const)('clears the queue on %s', (_, command, keepsTask) => {
    const one = hall();
    one.clear();
    one.queue();
    expect(one.send(command).accepted).toBe(true);
    expect(one.daughter()).not.toHaveProperty('queued');
    expect(!!one.daughter().task).toBe(keepsTask || command.type === 'ASSIGN_TASK');
  });

  it('keeps the queue when the same job is asked for again', () => {
    const one = hall();
    one.clear();
    one.queue();
    one.clear();
    expect(one.daughter().queued).toEqual({ operationId: 'board', targetId: 'entrance' });
  });

  it('starts the job when the guest she was to warn is gone', () => {
    const one = hall();
    Object.assign(one.state, { skills: ['D03', 'D04', 'D11'], phase: 'service' });
    one.state.tableWares['table-1'] = null;
    one.state.guests.push({ id: 'g1-1', type: 'student', budgetMinor: 100_000, tick: 0, returnsDishes: false, substituted: false, greeted: true, warned: false, patience: fullPatience('student', 1), phase: 'waiting-food', sinceTick: 0, quality: null, ware: null, tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0 } as Guest);
    one.state.orders.push({ id: 'g1-1', guestId: 'g1-1', dishId: 'toast', priceMinor: 5500 });
    expect(one.send({ type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'warn', targetId: 'table-1' }).accepted).toBe(true);
    one.queue();
    expect(one.send({ type: 'REFUSE_ORDER', orderId: 'g1-1' }).accepted).toBe(true);
    expect(one.daughter().task).toMatchObject({ operationId: 'board' });
    expect(one.daughter()).not.toHaveProperty('queued');
  });

  it('drops both jobs when the evening begins', () => {
    const one = hall();
    Object.assign(one.state, { phase: 'closing', phaseStartTick: 0, guests: [], orders: [] });
    one.clear();
    one.queue();
    one.tick(1);
    expect(one.state.phase).toBe('evening');
    expect(one.daughter()).toMatchObject({ task: null });
    expect(one.daughter()).not.toHaveProperty('queued');
    expect(one.queue()).toMatchObject({ accepted: false, reason: 'wrong-phase' });
  });
});

describe('what a waiting person says (T58)', () => {
  /** Lev with work behind him, a job lined up and nothing to do yet, and Olya at a station. */
  const lined = (operationId: string, targetId: string) => {
    const state = createGameState(0);
    state.phase = 'service';
    state.characters[0]!.queued = { operationId, targetId };
    state.staff.push({ id: 'assistant-1', works: true, xp: 0, level: 1, jobs: ['chop', 'wash'], cell: { x: 3, y: 5 }, walk: null, carrying: null,
      task: { operationId: 'chop', targetId: operationId === 'wash' ? 'drainer' : targetId === 'counter' ? 'counter' : 'cutting-board', stage: 'working', progress: 0 } });
    return state;
  };

  it('drops counter work lined up for empty hands instead of waiting for the counter', () => {
    const state = lined('assemble', 'counter');
    expect(startQueued(state)).toEqual([{ type: 'TASK_QUEUE_SKIPPED', characterId: 'hero-1', targetId: 'counter', reason: 'take-first' }]);
    expect(state.characters[0]).not.toHaveProperty('queued');
  });

  it('keeps it for food that needs the counter, and says why', () => {
    const state = lined('assemble', 'counter');
    state.characters[0]!.carrying = raw('toast');
    state.characters[0]!.carrying.stepsDone = 1;
    expect(startQueued(state)).toEqual([]);
    expect(state.characters[0]).toHaveProperty('queued');
    expect(levCall(state)).toBe('Стільниця зайнята');
  });

  it('says that washing waits for the drainer a helper is at', () => {
    const state = lined('wash', 'sink');
    state.drainer.plate = 1;
    state.wares.plate.clean -= 1;
    expect([startQueued(state), levCall(state)]).toEqual([[], 'Мийка зайнята']);
  });

  it('tells where the ware left in Mira’s hands goes', () => {
    const state = createGameState(0);
    state.phase = 'service';
    expect(miraCall(state)).toBeNull();
    state.characters[1]!.load = ['plate'];
    expect(miraCall(state)).toBe('Віднеси посуд на стійку');
  });
});
