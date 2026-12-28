import { describe, expect, it } from 'vitest';
import { breakdownOf } from '../../src/core/breakdowns';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState, type HeroId, WARE_SUPPLY } from '../../src/core/state';
import { drawInt } from '../../src/core/rng';
import { hintOf } from '../../src/core/story';
import { setOut, standApart } from '../../src/core/movement';
import { RACK_ENTRY_ID } from '../../src/content/heroes';
import { startLayout } from '../../src/content/layout';
import { wareSpare } from '../../src/core/recipes';
import { nextAtSink, wareCount, washAtSink, waresInUse, waresWhole } from '../../src/core/wares';
import { kitchenMove } from '../../src/core/orders';
import { budgetTicks, isSpent } from '../../src/core/shift';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { raw, awaitEggs, cooked, plated, takeWares, binLoad } from './waiting';

function kitchen(state = createGameState(0)) {
  const pause = createPauseController();
  const send = (command: Command) => dispatch(state, pause, command);
  const run = (done: () => boolean) => {
    for (let i = 0; !done(); i++) {
      if (i > 2000) throw new Error('never done');
      step(state, pause);
      expect(wareCount(state)).toEqual(WARE_SUPPLY);
    }
  };
  const walk = (characterId: HeroId, targetId: string) => {
    expect(send({ type: 'WALK', characterId, targetId }).accepted).toBe(true);
    run(() => !state.characters.find(hero => hero.id === characterId)!.walk);
  };
  const assign = (characterId: HeroId, operationId: string, targetId?: string) => send({ type: 'ASSIGN_TASK', characterId, operationId, targetId });
  const work = (characterId: HeroId, operationId: string, targetId?: string) => {
    expect(assign(characterId, operationId, targetId).accepted).toBe(true);
    run(() => !state.characters.find(hero => hero.id === characterId)!.task);
  };
  return { state, pause, send, run, walk, assign, work };
}

it('holds a plated salad on one plate, and none while it is only cut', () => {
  const state = createGameState(0);
  state.characters[0]!.carrying = { ...plated(100, 'salad'), stepsDone: 2, doneness: null, platedTick: null, worked: 240 };
  expect(waresInUse(state)).toEqual({ plate: 0, cup: 0 });
  state.characters[0]!.carrying = { ...plated(100, 'salad'), doneness: null };
  expect(waresInUse(state)).toEqual({ plate: 1, cup: 0 });
});

describe('washing wares', () => {
  it('names the kind it is about to wash', () => {
    const state = createGameState(0);
    expect(nextAtSink(state)).toBeNull();
    washAtSink(state);
    expect(state.drainer).toEqual({ plate: 0, cup: 0 });
    for (const [plate, cup, next] of [
      [{ clean: 4, dirty: 2 }, { clean: 1, dirty: 1 }, 'plate'],
      [{ clean: 4, dirty: 2 }, { clean: 0, dirty: 2 }, 'cup'],
      [{ clean: 6, dirty: 0 }, { clean: 1, dirty: 1 }, 'cup'],
    ] as const) {
      state.wares = { plate: { ...plate }, cup: { ...cup } };
      expect(nextAtSink(state)).toBe(next);
      washAtSink(state);
      expect(state.wares[next].dirty).toBe({ plate, cup }[next].dirty - 1);
    }
  });
  it('rejects an empty sink and washes with both heroes carrying food', () => {
    const state = createGameState(0), pause = createPauseController();
    const wash = () => dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
    expect(wash()).toMatchObject({ accepted: false, reason: 'nothing-to-wash' });
    state.wares.plate = { clean: 0, dirty: 6 };
    state.characters.forEach(hero => { hero.carrying = plated(); });
    expect(wash().accepted).toBe(true);
    while (state.characters[0]!.task?.stage === 'walking') step(state, pause);
    for (let i = 0; i < 60; i++) step(state, pause);
    expect([state.wares.plate, state.drainer.plate]).toEqual([{ clean: 0, dirty: 5 }, 1]);
    expect(state.characters.every(hero => hero.carrying)).toBe(true);
  });
  it('announces each automatically continued wash', () => {
    const state = createGameState(0), pause = createPauseController();
    state.wares.plate = { clean: 4, dirty: 2 };
    dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
    const events: StepEvent[] = [];
    while (state.wares.plate.dirty === 2) step(state, pause, events);
    expect(events.filter(event => event.type === 'TASK_COMPLETED' || event.type === 'TASK_ASSIGNED')).toEqual([
      { type: 'TASK_COMPLETED', characterId: 'hero-1', operationId: 'wash' },
      { type: 'TASK_ASSIGNED', characterId: 'hero-1', operationId: 'wash' },
    ]);
  });
  it('does not move a ware when cancelled, and resumes a saved wash', () => {
    const state = createGameState(0), pause = createPauseController();
    state.wares.plate = { clean: 5, dirty: 1 };
    const assign = () => dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
    assign();
    while (state.characters[0]!.task?.stage === 'walking') step(state, pause);
    for (let i = 0; i < 10; i++) step(state, pause);
    dispatch(state, pause, { type: 'CANCEL_TASK', characterId: 'hero-1' });
    expect(state.wares.plate).toEqual({ clean: 5, dirty: 1 });
    assign();
    for (let i = 0; i < 10; i++) step(state, pause);
    const read = readSnapshot(createSnapshot(state, 1));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    for (let i = 0; i < 50; i++) step(read.snapshot.state, pause);
    expect([read.snapshot.state.wares.plate, read.snapshot.state.drainer.plate]).toEqual([{ clean: 5, dirty: 0 }, 1]);
  });
  it('finishes with four boosted strokes in 20 ticks', () => {
    const state = createGameState(0), pause = createPauseController();
    state.wares.plate = { clean: 5, dirty: 1 };
    dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
    while (state.characters[0]!.task?.stage === 'walking') step(state, pause);
    for (let i = 0; i < 20; i++) {
      if (i % 5 === 0) dispatch(state, pause, { type: 'GESTURE_PROGRESS', characterId: 'hero-1' });
      step(state, pause);
    }
    expect([state.wares.plate, state.drainer.plate]).toEqual([{ clean: 5, dirty: 0 }, 1]);
  });
  it('prioritizes a dirty cup when none are clean, otherwise a plate', () => {
    const state = createGameState(0), pause = createPauseController();
    state.wares.plate = { clean: 5, dirty: 1 };
    state.wares.cup = { clean: 0, dirty: 2 };
    dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
    const washed: string[] = [];
    while (state.characters[0]!.task) {
      step(state, pause);
      const drained = `${state.drainer.plate} ${state.drainer.cup}`;
      if (washed.at(-1) !== drained) washed.push(drained);
    }
    // No cup is clean until the stacking, so both go before the plate.
    expect(washed).toEqual(['0 0', '0 1', '0 2', '1 2', '0 0']);
    expect(state.wares).toEqual({ plate: { clean: 6, dirty: 0 }, cup: { clean: 2, dirty: 0 } });
  });
});

describe('wares in use', () => {
  it('takes a plate when plating finishes, and none when it is cancelled', () => {
    const { state, send, assign, work, run } = kitchen();
    state.characters[0]!.carrying = cooked();
    assign('hero-1', 'assemble');
    run(() => (state.characters[0]!.task?.progress ?? 0) > 100);
    send({ type: 'CANCEL_TASK', characterId: 'hero-1' });
    expect(state.wares.plate).toEqual({ clean: 6, dirty: 0 });
    work('hero-1', 'assemble');
    expect(state.wares.plate).toEqual({ clean: 5, dirty: 0 });
    expect(waresInUse(state)).toEqual({ plate: 1, cup: 0 });
  });

  it('refuses to plate without a clean ware of the dish, moving nobody', () => {
    const { state, assign } = kitchen();
    state.characters[0]!.carrying = cooked();
    state.wares.plate = { clean: 0, dirty: 6 };
    expect(assign('hero-1', 'assemble')).toMatchObject({ accepted: false, reason: 'no-plate' });
    expect(state.characters[0]).toMatchObject({ walk: null, task: null });
    // Clean plates are no use for tea.
    state.wares = { plate: { clean: 6, dirty: 0 }, cup: { clean: 0, dirty: 2 } };
    state.characters[0]!.carrying = { ...plated(100, 'tea'), stepsDone: 2, worked: 0, platedTick: null };
    expect(assign('hero-1', 'assemble')).toMatchObject({ accepted: false, reason: 'no-cup' });
  });

  it('leaves the ware of discarded plated food in the hands, and none of food not plated yet', () => {
    const { state, send } = kitchen();
    state.characters[0]!.carrying = plated(100, 'tea');
    state.characters[1]!.carrying = cooked();
    takeWares(state);
    binLoad(state);
    binLoad(state, 'hero-2');
    expect(state.characters.map(({ load }) => load)).toEqual([['cup'], undefined]);
    expect([state.wares.plate, state.wares.cup, state.rack]).toEqual([{ clean: 6, dirty: 0 }, { clean: 1, dirty: 0 }, { plate: 0, cup: 0 }]);
    expect(waresWhole(state)).toBe(true);
  });

  /** A guest about to be served eggs by hero 1, who stands near the table. */
  function serve(returnsDishes: boolean) {
    const game = kitchen(awaitEggs(createGameState(0)));
    const { state, walk } = game;
    state.phase = 'service';
    Object.assign(state.guests[0]!, { returnsDishes });
    state.characters[1]!.carrying = plated();
    takeWares(state);
    walk('hero-2', 'table-1');
    expect(state.guests[0]).toMatchObject({ phase: 'eating', ware: 'plate' });
    expect(state.wares.plate).toEqual({ clean: 5, dirty: 0 });
    return game;
  }

  it('takes the dish of a guest who returns it to the rack on the way to the desk', () => {
    const { state, run } = serve(true);
    run(() => state.guests[0]!.phase === 'to-desk');
    expect(state.tableWares['table-1']).toBeNull();
    expect(state.guests[0]!.ware).toBe('plate');
    const read = readSnapshot(createSnapshot(state, 1));
    expect(read.ok && read.snapshot.state).toEqual(state);
    run(() => state.rack.plate === 1);
    expect(state.guests[0]).toMatchObject({ phase: 'to-desk', ware: null, cell: { x: 6, y: 4 } });
    run(() => state.guests[0]!.phase === 'paying');
    expect(state.guests[0]!.cell).toEqual({ x: 9, y: 6 });
  });

  it('reserves the rack and till through reload while two guests and Mira return ware', () => {
    const game = serve(true);
    const { state, run } = game;
    const first = state.guests[0]!;
    state.guests.push({ ...structuredClone(first), id: 'g1-2', tableId: 'table-2', cell: { ...startLayout.guestCells.seats['table-2']! } });
    state.orders.push({ ...state.orders[0]!, id: 'g1-2', guestId: 'g1-2' });
    state.wares.plate.clean -= 2;
    state.characters[1]!.load = ['plate'];
    run(() => first.phase === 'to-desk');
    expect(state.guests[1]!.phase).toBe('eating');
    expect(setOut(state, state.characters[1]!, RACK_ENTRY_ID)).toBe(true);
    expect(state.characters[1]!.walk?.since).toBeDefined();
    expect(standApart(state)).toBe(true);
    const saved = readSnapshot(createSnapshot(state, 1));
    expect(saved.ok).toBe(true);
    if (!saved.ok) throw new Error('snapshot rejected');
    const restored = saved.snapshot.state, pause = createPauseController();
    let maxRack = 0;
    for (let i = 0; i < 400 && restored.rack.plate < 3; i++) {
      step(restored, pause);
      expect(standApart(restored)).toBe(true);
      expect(wareCount(restored)).toEqual(WARE_SUPPLY);
      expect(restored.rack.plate).toBeGreaterThanOrEqual(maxRack);
      maxRack = restored.rack.plate;
    }
    expect(restored.rack.plate).toBe(3);
    expect(restored.guests.every(guest => guest.ware === null)).toBe(true);
    expect(restored.characters[1]!.load).toBeUndefined();
  });

  it('leaves the dish of the others on the table, where nobody sits until it is cleared', () => {
    const { state, run, work } = serve(false);
    run(() => state.guests[0]!.phase === 'to-desk');
    expect(state.tableWares['table-1']).toBe('plate');
    expect(state.guests[0]!.ware).toBeNull();
    state.tableWares['table-2'] = 'plate';
    state.wares.plate.clean--;
    state.arrivals.push({ id: 'g1-5', tick: state.tick + 1, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2700 });
    const next = () => state.guests.find(({ id }) => id === 'g1-5');
    run(() => next()?.phase === 'queue' && !next()!.path.length);
    work('hero-2', 'clear', 'table-1');
    expect(state.tableWares['table-1']).toBeNull();
    run(() => !state.characters[1]!.load);
    expect([state.wares.plate, state.rack.plate]).toEqual([{ clean: 4, dirty: 0 }, 1]);
    run(() => next()!.tableId !== null);
    expect(next()!.tableId).toBe('table-1');
  });
});

describe('clearing a table', () => {
  function dirty() {
    const game = kitchen();
    game.state.tableWares['table-1'] = 'plate';
    game.state.tableWares['table-2'] = 'cup';
    takeWares(game.state);
    return game;
  }

  it('takes 5 s passively and 2 s by hand', () => {
    for (const [strokes, ticks] of [[false, 50], [true, 20]] as const) {
      const { state, pause, send, assign, run } = dirty();
      assign('hero-2', 'clear', 'table-1');
      run(() => state.characters[1]!.task?.stage === 'working');
      send({ type: 'SELECT_CHARACTER', characterId: 'hero-2' });
      if (!strokes) send({ type: 'SET_PASSIVE', characterId: 'hero-2' });
      let spent = 0;
      for (; state.characters[1]!.task; spent++) {
        if (strokes && spent % 5 === 0) send({ type: 'GESTURE_PROGRESS', characterId: 'hero-2' });
        step(state, pause);
      }
      expect(spent).toBe(ticks);
      expect(state.characters[1]).toMatchObject({ load: ['plate'], walk: { targetId: 'rack' } });
    }
  });

  it('requires hands without food before clearing or queueing a table', () => {
    const { state, assign, send } = dirty();
    const mira = state.characters[1]!;
    mira.carrying = plated();
    state.wares.plate.clean--;
    expect(assign('hero-2', 'clear', 'table-1')).toMatchObject({ accepted: false, reason: 'hands-full' });
    expect(state.tableWares['table-1']).toBe('plate');
    expect(wareCount(state)).toEqual(WARE_SUPPLY);
    state.skills.push('D11');
    state.items.push('chalkboard');
    expect(assign('hero-2', 'board', 'entrance').accepted).toBe(true);
    expect(send({ type: 'QUEUE_TASK', characterId: 'hero-2', operationId: 'clear', targetId: 'table-1' })).toMatchObject({ accepted: false, reason: 'hands-full' });
  });

  it('moves no ware when cancelled', () => {
    const { state, send, assign, run } = dirty();
    const before = structuredClone(state.wares);
    assign('hero-2', 'clear', 'table-1');
    run(() => (state.characters[1]!.task?.progress ?? 0) > 100);
    send({ type: 'CANCEL_TASK', characterId: 'hero-2' });
    expect([state.wares, state.tableWares['table-1']]).toEqual([before, 'plate']);
  });

  it('is the daughter\'s work', () => {
    const { state, assign, walk, run } = dirty();
    expect(assign('hero-1', 'clear', 'table-1')).toMatchObject({ accepted: false, reason: 'other-hero' });
    expect(assign('hero-2', 'clear', 'table-1').accepted).toBe(true);
    // With nothing in her hands yet, a walk elsewhere drops the round and clears nothing.
    walk('hero-2', 'entrance');
    expect(state.characters[1]!.task).toBeNull();
    expect(state.tableWares).toEqual({ 'table-1': 'plate', 'table-2': 'cup' });
    expect(assign('hero-2', 'clear', 'table-2').accepted).toBe(true);
    run(() => !state.characters[1]!.task && !state.characters[1]!.load);
    expect(assign('hero-2', 'clear', 'table-2')).toMatchObject({ accepted: false, reason: 'nothing-to-clear' });
    expect(assign('hero-2', 'clear', 'sink')).toMatchObject({ accepted: false, reason: 'unknown-target' });
  });

  it('is not taken for a tap on the table when the hero walking there arrives', () => {
    const { state, pause, assign } = dirty();
    state.activeCharacterId = 'hero-2';
    assign('hero-2', 'clear', 'table-1');
    const events: StepEvent[] = [];
    while (state.characters[1]!.walk) step(state, pause, events);
    expect(events.map(({ type }) => type)).toEqual(['TASK_MODE_CHANGED']);
  });
});

describe('Mira\'s round to the rack', () => {
  /** Dirty tables, a plate on each but the second, which has a cup. */
  function hall(count: number) {
    const game = kitchen();
    // Past two tables the larger hall is needed.
    Object.assign(game.state, { day: 10, built: ['larger-hall'] });
    for (const id of ['table-3', 'table-4', 'table-5', 'table-6']) game.state.tableWares[id] = null;
    const tables = ['table-1', 'table-2', 'table-3', 'table-4'].slice(0, count);
    tables.forEach((id, i) => { game.state.tableWares[id] = i === 1 ? 'cup' : 'plate'; });
    takeWares(game.state);
    const [lev, mira] = game.state.characters as [GameState['characters'][number], GameState['characters'][number]];
    const clear = (tableId: string) => game.assign('hero-2', 'clear', tableId);
    const dirty = () => Object.keys(game.state.tableWares).filter(id => game.state.tableWares[id]);
    const down = () => !mira.task && !mira.walk && !mira.load;
    const restored = () => {
      const read = readSnapshot(createSnapshot(game.state, 1));
      expect(read.ok && read.snapshot.state).toEqual(game.state);
    };
    return { ...game, lev, mira, clear, dirty, down, restored };
  }

  it('clears one table and carries the piece to the rack without a second tap', () => {
    const { state, run, mira, clear, down, restored } = hall(1);
    clear('table-1');
    run(() => !mira.task);
    expect(mira).toMatchObject({ load: ['plate'], walk: { targetId: 'rack' } });
    restored();
    run(down);
    expect(mira.cell).toEqual({ x: 6, y: 4 });
    expect(state.rack).toEqual({ plate: 1, cup: 0 });
  });

  it('takes three tables in the order tapped and puts all down at once', () => {
    const { state, run, mira, clear, dirty, down, restored } = hall(3);
    clear('table-1');
    expect(clear('table-3')).toMatchObject({ accepted: true, events: [{ type: 'STOP_ADDED', targetId: 'table-3' }] });
    clear('table-2');
    // A second tap on a table of the round changes nothing.
    expect(clear('table-3')).toMatchObject({ accepted: true, changed: false });
    expect(mira.stops).toEqual(['table-3', 'table-2']);
    restored();
    run(() => mira.load?.length === 1);
    expect(mira).toMatchObject({ task: { operationId: 'clear', targetId: 'table-3' }, stops: ['table-2'] });
    restored();
    run(() => mira.load?.length === 2);
    expect(dirty()).toEqual(['table-2']);
    expect(state.rack).toEqual({ plate: 0, cup: 0 });
    run(down);
    expect(mira).not.toHaveProperty('stops');
    expect(state.rack).toEqual({ plate: 2, cup: 1 });
    expect(dirty()).toEqual([]);
  });

  it('refuses a fourth table until the three are on the rack', () => {
    const { state, run, mira, clear, dirty, down } = hall(4);
    for (const id of ['table-1', 'table-2', 'table-3']) clear(id);
    expect(clear('table-4')).toMatchObject({ accepted: false, reason: 'hands-full' });
    run(() => mira.load?.length === 3);
    expect(clear('table-4')).toMatchObject({ accepted: false, reason: 'hands-full' });
    run(down);
    expect([state.rack, dirty()]).toEqual([{ plate: 2, cup: 1 }, ['table-4']]);
    clear('table-4');
    run(down);
    expect(state.rack).toEqual({ plate: 3, cup: 1 });
  });

  it('turns back from the walk to the rack for another table', () => {
    const { state, run, mira, clear, down, restored } = hall(2);
    clear('table-1');
    run(() => !mira.task);
    expect(clear('table-2').accepted).toBe(true);
    expect(mira).toMatchObject({ load: ['plate'], task: { targetId: 'table-2' } });
    restored();
    run(down);
    expect(state.rack).toEqual({ plate: 1, cup: 1 });
  });

  it('keeps other jobs waiting while her hands hold ware', () => {
    const { state, send, assign, run, mira, clear, down, restored } = hall(2);
    state.skills.push('D03', 'D11');
    state.items.push('chalkboard');
    clear('table-1');
    expect(send({ type: 'QUEUE_TASK', characterId: 'hero-2', operationId: 'board', targetId: 'entrance' }).accepted).toBe(true);
    // Another table joins the round and leaves what is lined up behind it.
    clear('table-2');
    expect(mira.queued).toMatchObject({ operationId: 'board' });
    run(() => !mira.task);
    for (const targetId of ['cash-desk', 'entrance', 'pass', 'table-1']) {
      expect(send({ type: 'WALK', characterId: 'hero-2', targetId })).toMatchObject({ accepted: false, reason: 'hands-full' });
    }
    expect(assign('hero-2', 'board', 'entrance')).toMatchObject({ accepted: false, reason: 'hands-full' });
    expect(mira.queued).toMatchObject({ operationId: 'board' });
    restored();
    run(() => !mira.load);
    expect(mira.task).toMatchObject({ operationId: 'board' });
    run(down);
  });

  it('keeps the queued job valid through cancelling and returning to the rack', () => {
    const { state, send, run, mira, clear, restored } = hall(1);
    state.skills.push('D03', 'D11');
    state.items.push('chalkboard');
    clear('table-1');
    expect(send({ type: 'QUEUE_TASK', characterId: 'hero-2', operationId: 'board', targetId: 'entrance' }).accepted).toBe(true);
    run(() => !!mira.load && !!mira.walk);
    expect(send({ type: 'CANCEL_WALK', characterId: 'hero-2' }).accepted).toBe(true);
    restored();
    expect(send({ type: 'WALK', characterId: 'hero-2', targetId: 'rack' }).accepted).toBe(true);
    restored();
    run(() => !mira.load);
    restored();
    expect(mira.task?.operationId).toBe('board');
  });

  it('starts the queue immediately if a rack tap puts down ware without a walk', () => {
    const { state, send, run, mira, clear, restored } = hall(1);
    state.skills.push('D03', 'D11');
    state.items.push('chalkboard');
    clear('table-1');
    expect(send({ type: 'QUEUE_TASK', characterId: 'hero-2', operationId: 'board', targetId: 'entrance' }).accepted).toBe(true);
    run(() => !!mira.load && !!mira.walk);
    expect(send({ type: 'CANCEL_WALK', characterId: 'hero-2' }).accepted).toBe(true);
    mira.cell = { x: 6, y: 4 };
    mira.walk = null;
    restored();
    expect(send({ type: 'WALK', characterId: 'hero-2', targetId: 'rack' }).accepted).toBe(true);
    expect(mira.task?.operationId).toBe('board');
    restored();
  });

  it('goes to the rack with what she has when the round is cancelled', () => {
    const { state, send, run, mira, clear, dirty, down } = hall(3);
    for (const id of ['table-1', 'table-2', 'table-3']) clear(id);
    run(() => mira.load?.length === 1 && mira.task?.stage === 'working');
    send({ type: 'CANCEL_TASK', characterId: 'hero-2' });
    expect(mira).toMatchObject({ task: null, walk: { targetId: 'rack' } });
    expect(mira).not.toHaveProperty('stops');
    run(down);
    expect([state.rack, dirty()]).toEqual([{ plate: 1, cup: 0 }, ['table-2', 'table-3']]);
  });

  it('waits for a busy approach and puts the ware down once it is free', () => {
    const { state, pause, run, mira, clear, down } = hall(1);
    // Somebody at work stands where the hall side of the rack is used.
    state.staff = [{ id: 'helper-1', works: true, xp: 0, level: 1, jobs: ['clear'], cell: { x: 6, y: 4 }, walk: null,
      task: { operationId: 'clear', targetId: 'table-5', stage: 'working', progress: 0 }, carrying: null }];
    clear('table-1');
    run(() => !mira.task);
    for (let i = 0; i < 100; i++) step(state, pause);
    expect(mira).toMatchObject({ load: ['plate'], walk: { targetId: 'rack' } });
    expect(mira.cell).not.toEqual({ x: 6, y: 4 });
    state.staff = [];
    run(down);
    expect(state.rack).toEqual({ plate: 1, cup: 0 });
  });

  it('leaves the other tables dirty and the ware on the rack when closing cuts the round short', () => {
    const { state, pause, run, mira, clear, dirty, restored } = hall(3);
    for (const id of ['table-1', 'table-2', 'table-3']) clear(id);
    run(() => mira.load?.length === 1);
    state.phase = 'closing';
    step(state, pause);
    expect(state.phase).toBe('evening');
    expect(mira).toMatchObject({ task: null, walk: null });
    expect(mira).not.toHaveProperty('load');
    expect(mira).not.toHaveProperty('stops');
    expect([state.rack, dirty()]).toEqual([{ plate: 1, cup: 0 }, ['table-2', 'table-3']]);
    expect(wareCount(state)).toEqual(WARE_SUPPLY);
    restored();
  });

  it('shares the rack with Lev taking from the kitchen side', () => {
    const { state, send, run, lev, mira, clear, down } = hall(1);
    state.rack.plate = 2;
    state.wares.plate.clean -= 2;
    clear('table-1');
    run(() => !mira.task);
    expect(send({ type: 'WALK', characterId: 'hero-1', targetId: 'rack' }).accepted).toBe(true);
    expect([lev.walk?.targetId, mira.walk?.targetId]).toEqual(['rack', 'rack']);
    run(() => !!lev.load);
    expect(lev.cell).toEqual({ x: 4, y: 4 });
    run(() => down() && !lev.task);
    expect(mira.cell).toEqual({ x: 6, y: 4 });
    expect(state.wares.plate.clean + state.rack.plate).toBe(6);
  });

  it('keeps the helper off the tables of the round', () => {
    const { state, pause, clear, mira } = hall(3);
    state.phase = 'service';
    state.arrivals = [];
    state.staff = [{ id: 'helper-1', works: true, xp: 0, level: 1, jobs: ['clear'], cell: { x: 3, y: 6 }, walk: null, task: null, carrying: null }];
    clear('table-1');
    clear('table-2');
    step(state, pause);
    expect(state.staff[0]!.task).toMatchObject({ operationId: 'clear', targetId: 'table-3' });
    expect(clear('table-3')).toMatchObject({ accepted: false, reason: 'target-reserved' });
    expect(mira.stops).toEqual(['table-2']);
  });

  it('leaves Mira her table while the helper carries a round of three, then takes it to the sink', () => {
    const { state, run, mira, clear, dirty, down, restored } = hall(4);
    Object.assign(state, { phase: 'service', skills: ['D03', 'D11'] });
    // Somebody is due much later, so the shift does not close over the round.
    state.arrivals = [{ id: 'g10-1', tick: state.tick + 5000, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2700 }];
    state.staff = [{ id: 'helper-1', works: true, xp: 0, level: 1, jobs: ['clear', 'carry'], cell: { x: 3, y: 6 }, walk: null, task: null, carrying: null }];
    const taras = state.staff[0]!;
    clear('table-1');
    run(() => taras.load?.length === 3);
    expect(dirty()).toEqual([]);
    restored();
    run(() => down() && !taras.load);
    expect(state.rack.plate + state.rack.cup).toBeGreaterThan(0);
    run(() => !state.rack.plate && !state.rack.cup && !taras.load && !taras.task);
    expect(state.wares).toMatchObject({ plate: { dirty: 3 }, cup: { dirty: 1 } });
    expect([mira.load, taras.load]).toEqual([undefined, undefined]);
    restored();
  });

  it('refuses a save whose round is not possible', () => {
    const { state, clear, mira } = hall(3);
    clear('table-1');
    clear('table-2');
    for (const change of [
      () => { mira.stops = []; },
      () => { mira.stops = ['table-1']; },
      () => { mira.stops = ['table-2', 'table-2']; },
      () => { mira.stops = ['table-4']; },
      () => { mira.load = ['plate', 'plate']; state.wares.plate.clean -= 2; },
      () => { mira.task = null; mira.walk = null; },
    ]) {
      const before = structuredClone({ stops: mira.stops, load: mira.load, task: mira.task, walk: mira.walk, clean: state.wares.plate.clean });
      change();
      expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(false);
      Object.assign(mira, { stops: before.stops, task: before.task, walk: before.walk });
      if (!before.load) delete mira.load;
      state.wares.plate.clean = before.clean;
      expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
    }
  });
});

it('keeps the last clean plate for the salad still being cut or set aside', () => {
  const { state, send, assign } = kitchen(awaitEggs(createGameState(0), 2));
  state.phase = 'service';
  state.arrivals = [];
  state.menu.push('salad');
  Object.assign(state.orders[0]!, { dishId: 'salad' });
  for (const ingredientId of ['tomato', 'cucumber', 'oil'] as const) state.batches.push({ ...state.batches[0]!, id: `x-${ingredientId}`, ingredientId, count: 6 });
  state.wares.plate = { clean: 1, dirty: 0 };
  state.rack.plate = 5;
  expect(wareSpare(state, 'fried-eggs')).toBe(true);
  expect(assign('hero-1', 'take', 'fridge').accepted).toBe(true);
  while (state.characters[0]!.task) step(state, createPauseController());
  expect(assign('hero-1', 'chop').accepted).toBe(true);
  expect(state.characters[0]!.task).toMatchObject({ operationId: 'chop', dishId: 'salad' });
  // The cook asks the same question before he begins the eggs.
  expect(wareSpare(state, 'fried-eggs')).toBe(false);
  send({ type: 'CANCEL_TASK', characterId: 'hero-1' });
  expect(wareSpare(state, 'fried-eggs')).toBe(false);
  binLoad(state);
  expect(wareSpare(state, 'fried-eggs')).toBe(true);
  state.aside = cooked();
  expect(wareSpare(state, 'fried-eggs')).toBe(false);
});

it('recovers from no clean plate with the pass full and a table dirty (Q10)', () => {
  const { state, send, work, walk, run } = kitchen(awaitEggs(createGameState(0)));
  const lev = state.characters[0]!;
  state.phase = 'service';
  state.arrivals = [];
  // Salads, so that nothing ready covers the order for eggs.
  const salad = () => plated(100, 'salad');
  state.characters[1]!.carrying = salad();
  state.pass = [salad(), salad(), salad()];
  state.tableWares['table-2'] = 'plate';
  state.rack.plate = 1;
  state.wares.plate = { clean: 0, dirty: 0 };
  expect(wareCount(state)).toEqual(WARE_SUPPLY);
  // Nothing is begun that has no plate to go on, so his hands stay free for the rack.
  expect(send({ type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' })).toMatchObject({ accepted: false, reason: 'no-plate' });
  binLoad(state, 'hero-2');
  work('hero-2', 'clear', 'table-2');
  run(() => !state.characters[1]!.load);
  send({ type: 'WALK', characterId: 'hero-1', targetId: 'rack' });
  run(() => !lev.task && !lev.walk);
  expect([state.wares.plate, state.rack.plate]).toEqual([{ clean: 3, dirty: 0 }, 0]);
  work('hero-1', 'take', 'fridge');
  walk('hero-1', 'stove');
  run(() => state.tick - state.stations.stove!.startTick >= 120);
  walk('hero-1', 'stove');
  work('hero-1', 'assemble');
  expect(lev.carrying!.platedTick).not.toBeNull();
  // The full pass takes the cook's plate once the daughter has made room.
  expect(send({ type: 'WALK', characterId: 'hero-1', targetId: 'pass' })).toMatchObject({ accepted: false, reason: 'pass-full' });
  walk('hero-2', 'pass');
  walk('hero-1', 'pass');
  expect(state.pass).toHaveLength(3);
  expect(lev.carrying).toBeNull();
});

it('loads a single passive dishwasher batch, conserves it across reload and resumes after closing', () => {
  const state = createGameState(0), pause = createPauseController();
  state.items.push('dishwasher');
  state.skills.push('F05', 'F14');
  state.wares.plate = { clean: 0, dirty: 6 };
  state.wares.cup = { clean: 0, dirty: 2 };
  const send = (command: Command) => dispatch(state, pause, command);
  expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
  while (state.characters[0]!.task?.stage === 'walking') step(state, pause);
  expect(send({ type: 'START_DISHWASHER' }).accepted).toBe(true);
  expect(state.dishwasher).toEqual({ plate: 6, cup: 0, remaining: 120 });
  expect(wareCount(state)).toEqual(WARE_SUPPLY);
  const before = structuredClone(state);
  expect(send({ type: 'START_DISHWASHER' }).accepted).toBe(false);
  expect(state).toEqual(before);
  // The remaining cup can still be washed manually while the machine runs.
  expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
  const washing = structuredClone(state);
  expect(send({ type: 'START_DISHWASHER' }).accepted).toBe(false);
  expect(state).toEqual(washing);
  for (let i = 0; i < 60; i++) step(state, pause);
  expect(state.drainer.cup).toBe(1);
  const read = readSnapshot(createSnapshot(state, 1));
  expect(read.ok).toBe(true);
  if (!read.ok) return;
  const restored = read.snapshot.state;
  expect(wareCount(restored)).toEqual(WARE_SUPPLY);
  restored.phase = 'closing';
  step(restored, pause);
  expect(restored.phase).toBe('evening');
  const closedSave = readSnapshot(createSnapshot(restored, 2));
  expect(closedSave.ok && closedSave.snapshot.state.dishwasher).toEqual(restored.dishwasher);
  expect(wareCount(restored)).toEqual(WARE_SUPPLY);
  const remaining = restored.dishwasher!.remaining;
  step(restored, pause);
  expect(restored.dishwasher!.remaining).toBe(remaining);
  restored.phase = 'morning';
  restored.phaseStartTick = restored.tick;
  for (let i = 0; i < remaining; i++) step(restored, pause);
  expect(restored.dishwasher).toEqual({ plate: 6, cup: 0, remaining: 0 });
  expect(readSnapshot(createSnapshot(restored, 3)).ok).toBe(true);
  expect(send({ type: 'START_DISHWASHER' }).accepted).toBe(false);
  expect(dispatch(restored, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
  for (let i = 0; restored.characters[0]!.task && i < 500; i++) step(restored, pause);
  expect(restored.dishwasher).toBeNull();
  expect(restored.wares.plate.clean).toBe(6);
  expect(wareCount(restored)).toEqual(WARE_SUPPLY);
});


it('loads only the tub and respects the double rack', () => {
  for (const fitted of [false, true]) {
    const { state, send, run } = kitchen();
    state.items.push('dishwasher');
    state.skills.push('F05', 'F14');
    if (fitted) state.fitted = { dishwasher: 'double-rack' };
    state.wares.plate = { clean: 0, dirty: 6 };
    state.wares.cup = { clean: 0, dirty: fitted ? 2 : 1 };
    state.rack.cup = fitted ? 0 : 1;
    expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
    run(() => state.characters[0]!.task?.stage === 'working');
    expect(send({ type: 'START_DISHWASHER' }).accepted).toBe(true);
    expect(state.dishwasher).toMatchObject({ plate: 6, cup: fitted ? 2 : 0 });
    expect(state.rack.cup).toBe(fitted ? 0 : 1);
    expect(wareCount(state)).toEqual(WARE_SUPPLY);
  }
});


it('refuses a broken dishwasher but finishes a batch already running', () => {
  let seed = 0;
  while (breakdownOf(seed, 8, ['dishwasher'])?.fault.id !== 'dishwasher') seed++;
  const state = createGameState(seed), pause = createPauseController();
  state.items.push('dishwasher');
  state.skills.push('F05', 'F14');
  state.day = 8;
  state.wares.plate = { clean: 5, dirty: 1 };
  const send = (command: Command) => dispatch(state, pause, command);
  expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
  while (state.characters[0]!.task?.stage === 'walking') step(state, pause);
  expect(send({ type: 'START_DISHWASHER' })).toMatchObject({ accepted: false, reason: 'broken' });
  state.repairTick = state.tick;
  expect(send({ type: 'START_DISHWASHER' }).accepted).toBe(true);
  state.repairTick = null;
  for (let i = 0; i < 120; i++) { step(state, pause); expect(wareCount(state)).toEqual(WARE_SUPPLY); }
  expect(state.dishwasher).toEqual({ plate: 1, cup: 0, remaining: 0 });
});

it('finishes interrupted sink work before a rack pickup', () => {
  const { state, send, run } = kitchen();
  state.wares.plate = { clean: 4, dirty: 1 };
  state.rack.plate = 1;
  expect(send({ type: 'WALK', characterId: 'hero-1', targetId: 'rack' }).accepted).toBe(true);
  run(() => !state.characters[0]!.task && !state.characters[0]!.walk);
  expect(state.rack.plate).toBe(1);
  expect(state.wares.plate.clean).toBe(5);
  expect(send({ type: 'WALK', characterId: 'hero-1', targetId: 'rack' }).accepted).toBe(true);
  run(() => !state.characters[0]!.task && !state.characters[0]!.walk);
  expect(state.rack.plate).toBe(0);
  expect(wareCount(state)).toEqual(WARE_SUPPLY);
});

describe('the sink held by the help', () => {
  /** Four plates on the rack and Taras to carry three of them: he holds the sink on the way to it. */
  function porter() {
    const game = kitchen();
    game.state.phase = 'service';
    game.state.arrivals = [];
    game.state.rack.plate = 4;
    takeWares(game.state);
    game.state.staff = [{ id: 'helper-1', works: true, xp: 0, level: 1, jobs: ['carry'], cell: { x: 4, y: 4 }, walk: null, task: null, carrying: null }];
    const [lev, taras] = [game.state.characters[0]!, game.state.staff[0]!];
    const tap = (targetId: string) => game.send({ type: 'WALK', characterId: 'hero-1', targetId });
    return { ...game, lev, taras, tap };
  }

  it('refuses a tap on the rack, and Lev is not left standing with plates', () => {
    const { state, run, lev, taras, tap } = porter();
    run(() => taras.task?.operationId === 'drop');
    expect(state.rack.plate).toBe(1);
    expect(tap('rack')).toMatchObject({ accepted: false, reason: 'target-reserved' });
    expect([lev.walk, lev.load]).toEqual([null, undefined]);
    expect(kitchenMove(state, 'rack')).toBeNull();
    run(() => !taras.load);
    taras.works = false;
    expect(state.rack.plate).toBe(1);
    expect(tap('rack').accepted).toBe(true);
    // What stands at the sink is washed first; the next tap fetches the last plate.
    const done = () => !lev.task && !lev.walk;
    run(done);
    expect([lev.load, state.wares.plate.clean, state.rack.plate]).toEqual([undefined, 5, 1]);
    expect(tap('rack').accepted).toBe(true);
    run(done);
    expect([lev.load, state.wares.plate.clean, state.rack.plate]).toEqual([undefined, 6, 0]);
  });

  it('takes nothing on arrival when the sink was taken on the way', () => {
    const { state, run, lev, tap } = porter();
    state.staff = [{ id: 'assistant-1', works: true, xp: 0, level: 1, jobs: ['wash'], cell: { x: 3, y: 5 }, walk: null, task: null, carrying: null }];
    expect(tap('rack').accepted).toBe(true);
    Object.assign(state.wares.plate, { clean: 1, dirty: 1 });
    state.staff[0]!.task = { operationId: 'wash', targetId: 'sink', stage: 'working', progress: 0 };
    const events: StepEvent[] = [];
    for (let i = 0; lev.walk; i++) { expect(i).toBeLessThan(200); step(state, createPauseController(), events); }
    expect(events).toContainEqual({ type: 'ACTION_SKIPPED', characterId: 'hero-1', targetId: 'rack', reason: 'target-reserved' });
    expect([lev.load, state.rack.plate]).toEqual([undefined, 4]);
    run(() => !state.wares.plate.dirty);
  });

  it('turns the helper back from the rack at once when Lev goes there or takes the sink', () => {
    for (const lead of ['rack', 'sink'] as const) {
      const { state, run, lev, taras, tap, send } = porter();
      if (lead === 'sink') Object.assign(state.wares.plate, { clean: 1, dirty: 1 });
      run(() => taras.task?.operationId === 'fetch');
      taras.jobs = ['carry', 'clear'];
      state.tableWares['table-1'] = 'cup';
      state.wares.cup.clean -= 1;
      if (lead === 'rack') expect(tap('rack').accepted).toBe(true);
      else expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
      run(() => taras.task?.operationId !== 'fetch');
      expect(taras.task).toMatchObject({ operationId: 'clear', targetId: 'table-1' });
      run(() => !lev.task && !lev.walk && !lev.load);
    }
  });

  it('lets a loaded Lev put his plates back', () => {
    const { state, run, lev, taras, tap } = porter();
    state.rack.plate = 1;
    lev.load = ['plate', 'plate', 'plate'];
    taras.cell = { x: 1, y: 2 };
    taras.task = { operationId: 'wash', targetId: 'sink', stage: 'working', progress: 0 };
    expect(tap('rack').accepted).toBe(true);
    run(() => !lev.walk);
    expect([lev.load, state.rack.plate]).toEqual([undefined, 4]);
  });
});

it('has a Lev who is spent mid-wash finish that piece and stack it, not wash the pile', () => {
  const { state, run, assign } = kitchen();
  Object.assign(state, { day: 5, phase: 'service', shiftHours: 8, arrivals: [], skills: ['F11', 'F12'] });
  state.tick = budgetTicks(state) - 30;
  state.wares.plate = { clean: 3, dirty: 3 };
  expect(assign('hero-1', 'wash').accepted).toBe(true);
  const lev = state.characters[0]!;
  run(() => !lev.task && !lev.walk);
  expect(isSpent(state)).toBe(true);
  expect([state.wares.plate, state.drainer.plate]).toEqual([{ clean: 4, dirty: 2 }, 0]);
});

describe('a finished dishwasher batch at night', () => {
  /** A clean batch nobody has stacked, as much as the double rack holds. */
  function night() {
    const state = createGameState(0), pause = createPauseController();
    Object.assign(state, { phase: 'night', day: 8, items: ['dishwasher'], skills: ['F05', 'F14', 'D09'], fitted: { dishwasher: 'double-rack' }, cashMinor: 1_000_000 });
    state.ledger.openingMinor = state.cashMinor;
    state.dishwasher = { plate: 6, cup: 2, remaining: 0 };
    takeWares(state);
    const send = (command: Command) => dispatch(state, pause, command);
    const emptied = () => {
      expect([state.dishwasher, state.drainer]).toEqual([null, { plate: 6, cup: 2 }]);
      expect(wareCount(state)).toEqual(WARE_SUPPLY);
      const read = readSnapshot(createSnapshot(state, 1));
      expect(read.ok ? 'ok' : read.reason).toBe('ok');
    };
    return { state, send, emptied };
  }

  it('does not stop a refit, which leaves the pieces on the drainer', () => {
    const { send, emptied } = night();
    expect(send({ type: 'FIT_STATION', station: 'dishwasher', id: null }).accepted).toBe(true);
    emptied();
  });

  it('does not stop the sale of the machine', () => {
    const { state, send, emptied } = night();
    state.fitted = {};
    expect(send({ type: 'SELL_ITEM', itemId: 'dishwasher' }).accepted).toBe(true);
    expect(state.items).not.toContain('dishwasher');
    emptied();
  });

  it('still holds both while it is washing', () => {
    const { state, send } = night();
    state.dishwasher!.remaining = 1;
    expect(send({ type: 'FIT_STATION', station: 'dishwasher', id: null })).toMatchObject({ reason: 'item-busy' });
    state.fitted = {};
    expect(send({ type: 'SELL_ITEM', itemId: 'dishwasher' })).toMatchObject({ reason: 'item-busy' });
  });
});

describe('the rack', () => {
  /** Dirty pieces on the rack, and Lev with nothing to do. */
  function stacked(plate: number, cup: number) {
    const game = kitchen();
    Object.assign(game.state.rack, { plate, cup });
    game.state.wares = { plate: { clean: 6 - plate, dirty: 0 }, cup: { clean: 2 - cup, dirty: 0 } };
    const [lev, mira] = game.state.characters as [GameState['characters'][number], GameState['characters'][number]];
    /** Lev goes for ware and sets off to the sink with it. */
    const fetch = () => {
      expect(game.send({ type: 'WALK', characterId: 'hero-1', targetId: 'rack' }).accepted).toBe(true);
      game.run(() => lev.task?.operationId === 'wash');
    };
    return { ...game, lev, mira, fetch };
  }

  it('fills Lev\'s hands with up to three pieces, and he puts them down at the sink before he washes', () => {
    const { state, fetch, run, lev } = stacked(5, 1);
    fetch();
    expect(lev).toMatchObject({ cell: { x: 4, y: 4 }, load: ['plate', 'plate', 'plate'], carrying: null, task: { targetId: 'sink', stage: 'walking' } });
    expect(state.rack).toEqual({ plate: 2, cup: 1 });
    run(() => lev.task?.stage === 'working');
    expect(lev).not.toHaveProperty('load');
    expect(state.wares.plate).toEqual({ clean: 1, dirty: 3 });
    run(() => !lev.task);
    expect([state.wares.plate, state.rack]).toEqual([{ clean: 4, dirty: 0 }, { plate: 2, cup: 1 }]);
  });

  it('takes the cups first when none is clean, and only what is there', () => {
    const { fetch, lev } = stacked(3, 2);
    fetch();
    expect(lev.load).toEqual(['cup', 'cup', 'plate']);
    const few = stacked(1, 0);
    few.fetch();
    expect(few.lev.load).toEqual(['plate']);
    // He was not full, so another piece that came meanwhile joins them.
    few.state.rack.plate = 1;
    few.state.wares.plate.clean -= 1;
    few.fetch();
    expect(few.lev.load).toEqual(['plate', 'plate']);
  });

  it('takes the load back when Lev can carry no more', () => {
    const { state, send, fetch, run, lev } = stacked(4, 0);
    fetch();
    expect(send({ type: 'WALK', characterId: 'hero-1', targetId: 'rack' }).accepted).toBe(true);
    run(() => !lev.load);
    expect(lev.task).toBeNull();
    expect(state.rack.plate).toBe(4);
  });

  it('only receives on the hall side', () => {
    const { state, walk, mira } = stacked(2, 0);
    walk('hero-2', 'rack');
    expect(mira).not.toHaveProperty('load');
    expect(state.rack.plate).toBe(2);
    mira.load = ['plate', 'cup'];
    state.wares.plate.clean -= 1;
    state.wares.cup.clean -= 1;
    walk('hero-2', 'rack');
    expect(mira).toMatchObject({ cell: { x: 6, y: 4 } });
    expect(mira).not.toHaveProperty('load');
    expect(state.rack).toEqual({ plate: 3, cup: 1 });
  });

  it('gives nothing to hands that hold food, and hands with ware take no food', () => {
    const { state, send, walk, assign, fetch, lev, mira } = stacked(3, 0);
    lev.carrying = plated();
    state.wares.plate.clean -= 1;
    expect(send({ type: 'WALK', characterId: 'hero-1', targetId: 'rack' })).toMatchObject({ accepted: false, reason: 'hands-full' });
    walk('hero-1', 'pass');
    fetch();
    expect(lev.load).toHaveLength(3);
    awaitEggs(state);
    state.phase = 'service';
    for (const targetId of ['stove', 'pass']) expect(send({ type: 'WALK', characterId: 'hero-1', targetId })).toMatchObject({ accepted: false, reason: 'hands-full' });
    state.orders[0]!.dishId = 'toast';
    expect(assign('hero-1', 'assemble')).toMatchObject({ accepted: false, reason: 'hands-full' });
    state.menu.push('salad');
    expect(send({ type: 'PREP', characterId: 'hero-1', dishId: 'salad', portions: 1 })).toMatchObject({ accepted: false, reason: 'hands-full' });
    mira.load = ['plate'];
    state.wares.plate.clean -= 1;
    expect(send({ type: 'WALK', characterId: 'hero-2', targetId: 'pass' })).toMatchObject({ accepted: false, reason: 'hands-full' });
  });

  it('gets the ware in hands back when the day ends', () => {
    const { state, pause, fetch, lev } = stacked(2, 2);
    fetch();
    state.phase = 'closing';
    step(state, pause);
    expect(state.phase).toBe('evening');
    expect(lev).not.toHaveProperty('load');
    expect(state.rack).toEqual({ plate: 2, cup: 2 });
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  });
});

describe('Lev takes, washes and stacks', () => {
  /** A plate and both cups on the rack, so no cup is clean. */
  function job() {
    const game = kitchen();
    Object.assign(game.state.rack, { plate: 1, cup: 2 });
    takeWares(game.state);
    const lev = game.state.characters[0]!;
    const tap = (targetId: string) => game.send({ type: 'WALK', characterId: 'hero-1', targetId });
    const resume = () => game.assign('hero-1', 'wash');
    const drained = () => game.state.drainer.plate + game.state.drainer.cup;
    const done = () => !lev.task && !lev.walk;
    const restored = () => {
      const read = readSnapshot(createSnapshot(game.state, 1));
      expect(read.ok && read.snapshot.state).toEqual(game.state);
    };
    const whole = () => {
      expect([game.state.wares, game.state.drainer, game.state.rack])
        .toEqual([{ plate: { clean: 6, dirty: 0 }, cup: { clean: 2, dirty: 0 } }, { plate: 0, cup: 0 }, { plate: 0, cup: 0 }]);
    };
    return { ...game, lev, tap, resume, drained, done, restored, whole };
  }

  it('does it all on one tap of the rack, the stacking in 1 s beside the counter', () => {
    const { state, pause, tap, run, lev, drained, done, whole } = job();
    expect(tap('rack').accepted).toBe(true);
    run(() => drained() === 3);
    expect(lev).toMatchObject({ task: { operationId: 'stack', targetId: 'drainer', mode: 'passive' } });
    expect(state.wares.cup.clean).toBe(0);
    run(() => lev.task!.stage === 'working');
    expect(lev.cell).toEqual({ x: 1, y: 3 });
    let ticks = 0;
    for (; lev.task; ticks++) step(state, pause);
    expect([ticks, done()]).toEqual([10, true]);
    whole();
  });

  it.each([0, 1, 2, 3])('goes on from a tap on the sink when called away after %i washed pieces', (washed) => {
    const { state, tap, resume, run, lev, drained, done, restored, whole } = job();
    tap('rack');
    run(() => lev.task?.stage === 'working' && drained() === washed || (washed === 3 && lev.task?.operationId === 'stack'));
    expect(tap('fridge').accepted).toBe(true);
    run(done);
    // The cups go first. None can be used before the stacking.
    expect(state.drainer).toEqual({ plate: washed === 3 ? 1 : 0, cup: Math.min(washed, 2) });
    expect(state.wares).toEqual({ plate: { clean: 5, dirty: washed === 3 ? 0 : 1 }, cup: { clean: 0, dirty: Math.max(0, 2 - washed) } });
    restored();
    expect(resume().accepted).toBe(true);
    expect(lev.task).toMatchObject({ operationId: washed === 3 ? 'stack' : 'wash' });
    restored();
    run(done);
    whole();
  });

  it('goes on with the stacking when called away from it', () => {
    const { tap, resume, run, lev, drained, done, restored, whole } = job();
    tap('rack');
    run(() => lev.task?.operationId === 'stack' && lev.task.stage === 'working' && lev.task.progress > 0);
    tap('fridge');
    run(done);
    expect(drained()).toBe(3);
    expect(resume().accepted).toBe(true);
    expect(lev.task).toMatchObject({ operationId: 'stack', progress: 0 });
    // A second tap changes nothing.
    expect(resume()).toMatchObject({ accepted: true, changed: false });
    restored();
    run(done);
    whole();
  });

  it('keeps the load through a cancelled walk to the sink', () => {
    const { send, tap, resume, run, lev, done, restored, whole } = job();
    tap('rack');
    run(() => !!lev.load);
    expect(send({ type: 'CANCEL_WALK', characterId: 'hero-1' }).accepted).toBe(true);
    run(done);
    expect(lev.load).toEqual(['cup', 'cup', 'plate']);
    restored();
    expect(resume().accepted).toBe(true);
    run(done);
    whole();
  });

  it('refuses the sink with nothing to go on with, whatever the rack holds', () => {
    const { state, resume, lev } = job();
    expect(resume()).toMatchObject({ accepted: false, reason: 'nothing-to-wash' });
    expect(lev).toMatchObject({ task: null, walk: null });
    expect(state.rack).toEqual({ plate: 1, cup: 2 });
  });

  it('leaves washed and dirty pieces where they are over closing', () => {
    const { state, pause, tap, run, lev, drained, restored } = job();
    tap('rack');
    run(() => drained() === 1);
    state.phase = 'closing';
    step(state, pause);
    expect(state.phase).toBe('evening');
    expect(lev.task).toBeNull();
    expect([state.drainer, state.wares.cup.dirty, state.wares.plate.dirty]).toEqual([{ plate: 0, cup: 1 }, 1, 1]);
    restored();
  });

  it('stacks what was washed by hand once the dishwasher has the rest', () => {
    const { state, send, tap, run, lev, drained, done, whole } = job();
    state.items.push('dishwasher');
    state.skills.push('F05', 'F14');
    tap('rack');
    run(() => drained() === 1);
    expect(send({ type: 'START_DISHWASHER' }).accepted).toBe(true);
    expect(lev.task).toMatchObject({ operationId: 'stack' });
    run(() => done() && state.dishwasher?.remaining === 0);
    expect(send({ type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
    run(done);
    expect(state.dishwasher).toBeNull();
    whole();
  });

  it('lines washing up behind work and waits for food to leave his hands', () => {
    const { state, send, assign, run, lev, done, whole } = job();
    state.skills.push('F07', 'F09');
    state.items.push('containers');
    state.menu.push('salad');
    state.batches.push(...(['tomato', 'cucumber', 'oil'] as const).map(ingredientId => ({ id: ingredientId, ingredientId, count: 4, unitCostMinor: 100, expiresDay: null })));
    const queue = () => send({ type: 'QUEUE_TASK', characterId: 'hero-1', operationId: 'wash', targetId: 'sink' });
    // Cut food would stay in his hands.
    lev.carrying = raw('salad');
    assign('hero-1', 'chop');
    expect(queue().accepted).toBe(true);
    run(() => !lev.task);
    expect(lev.queued?.operationId).toBe('wash');
    expect(state.rack).toEqual({ plate: 1, cup: 2 });
    binLoad(state);
    run(() => !lev.queued && done());
    whole();
  });

  it('washes from the rack after a prepared batch is put away', () => {
    const { state, send, run, lev, done, whole } = job();
    state.skills.push('F07', 'F09');
    state.items.push('containers');
    state.menu.push('salad');
    state.batches.push(...(['tomato', 'cucumber', 'oil'] as const).map(ingredientId => ({ id: ingredientId, ingredientId, count: 4, unitCostMinor: 100, expiresDay: null })));
    expect(send({ type: 'PREP', characterId: 'hero-1', dishId: 'salad', portions: 2 }).accepted).toBe(true);
    expect(send({ type: 'QUEUE_TASK', characterId: 'hero-1', operationId: 'wash', targetId: 'sink' }).accepted).toBe(true);
    run(() => !lev.queued && done());
    expect(state.preps).toHaveLength(1);
    whole();
  });

  it('takes nothing while a hired washer holds the sink, who also stacks what was left', () => {
    const { state, pause, tap, lev } = job();
    state.phase = 'service';
    state.arrivals = [];
    state.staff = [{ id: 'assistant-1', works: true, xp: 0, level: 1, jobs: ['wash'], cell: { x: 1, y: 2 }, walk: null,
      task: { operationId: 'wash', targetId: 'sink', stage: 'working', progress: 0 }, carrying: null }];
    expect(tap('rack')).toMatchObject({ accepted: false, reason: 'target-reserved' });
    expect(lev.load).toBeUndefined();
    Object.assign(state.rack, { plate: 0, cup: 0 });
    Object.assign(state.drainer, { plate: 1, cup: 2 });
    for (let i = 0; i < 1000 && state.drainer.cup; i++) step(state, pause);
    expect([state.drainer, state.wares.cup]).toEqual([{ plate: 0, cup: 0 }, { clean: 2, dirty: 0 }]);
  });

  it('refuses a save that stacks with full hands or by hand', () => {
    const { state, tap, run, lev } = job();
    tap('rack');
    run(() => lev.task?.operationId === 'stack' && lev.task.stage === 'working');
    const loads = () => readSnapshot(createSnapshot(state, 1)).ok;
    expect(loads()).toBe(true);
    lev.task!.mode = 'manual';
    expect(loads()).toBe(false);
    lev.task!.mode = 'passive';
    lev.load = ['plate'];
    state.drainer.plate -= 1;
    expect(loads()).toBe(false);
  });
});

it('counts six plates and two cups at every tick, after every command and after every reload of twelve seeded shifts', () => {
  const seen = { rack: 0, load: 0, sink: 0, drainer: 0, table: 0, guest: 0, food: 0, machine: 0 };
  const pause = createPauseController();
  for (let seed = 0; seed < 12; seed++) {
    let state = createGameState(seed);
    // Every third kitchen has the machine too.
    if (seed % 3 === 0) { state.items.push('dishwasher'); state.skills.push('F05', 'F14'); }
    const dice = { rngState: seed + 100 };
    const count = (when: string) => {
      if (JSON.stringify(wareCount(state)) !== '{"plate":6,"cup":2}') throw Error(`seed ${seed}, tick ${state.tick}, ${when}: ${JSON.stringify(wareCount(state))}`);
    };
    const send = (command: Command) => {
      const result = dispatch(state, pause, command);
      count(command.type);
      return result.accepted;
    };
    for (let days = 0; days < 2; days++) {
      while (state.phase !== 'evening') {
        const [lev] = state.characters as [GameState['characters'][number]];
        if (state.tick % 5 === 0) {
          const free = !lev.task && !lev.walk && !lev.carrying;
          // Lev goes by the rack when it holds enough or the clean ware runs low, and sometimes changes his mind.
          if (free && lev.load) send(drawInt(dice, 5) ? { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' } : { type: 'WALK', characterId: 'hero-1', targetId: 'rack' });
          else if (free && state.rack.plate + state.rack.cup && drawInt(dice, 3) === 0) send({ type: 'WALK', characterId: 'hero-1', targetId: 'rack' });
          else if (state.items.includes('dishwasher') && lev.task?.operationId === 'wash' && send({ type: 'START_DISHWASHER' })) seen.machine++;
          else if (drawInt(dice, 40) === 0) send({ type: 'CANCEL_WALK', characterId: 'hero-1' });
          else {
            const hint = hintOf({ ...state, story: { ...state.story, learned: [], hints: true } });
            const { characterId, targetId, operationId, lessonId } = hint ?? {};
            if (lessonId === 'open') send({ type: 'OPEN_BISTRO' });
            else if (lessonId === 'discard' && !targetId) send({ type: 'DISCARD_FOOD', characterId: characterId! });
            else if (characterId && targetId) send(operationId ? { type: 'ASSIGN_TASK', characterId, operationId, targetId } : { type: 'WALK', characterId, targetId });
          }
        }
        step(state, pause);
        count('step');
        if (drawInt(dice, 50) === 0) {
          const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
          if (!read.ok) throw Error(`seed ${seed}, tick ${state.tick}: the save does not load`);
          expect(read.snapshot.state).toStrictEqual(state);
          state = read.snapshot.state;
          count('reload');
        }
        if (state.rack.plate + state.rack.cup) seen.rack++;
        if (state.characters.some(({ load }) => load)) seen.load++;
        if (state.wares.plate.dirty + state.wares.cup.dirty) seen.sink++;
        if (state.drainer.plate + state.drainer.cup) seen.drainer++;
        if (Object.values(state.tableWares).some(Boolean)) seen.table++;
        if (state.guests.some(({ ware }) => ware)) seen.guest++;
        if (state.pass.length) seen.food++;
      }
      send({ type: 'GO_TO_NIGHT' });
      send({ type: 'START_NEXT_DAY' });
    }
  }
  for (const [place, times] of Object.entries(seen)) expect(times, place).toBeGreaterThan(0);
}, 60_000);
