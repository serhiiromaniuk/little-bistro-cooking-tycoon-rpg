import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { faults, type FaultId } from '../../src/content/breakdowns';
import { breakdownOf, SLOW_PERCENT, workingStoves, type Breakdown } from '../../src/core/breakdowns';
import { step } from '../../src/core/clock';
import { burnerOf, heatingTicksOf } from '../../src/core/heat';
import { dispatch } from '../../src/core/commands';
import { eveningReport } from '../../src/core/day';
import { createPauseController } from '../../src/core/pause';
import { newFood } from '../../src/core/recipes';
import { hireWorker } from '../../src/core/staff';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { DistrictBulletin } from '../../src/ui/DistrictBulletin';

const EGGS = 'fried-eggs';
const HEATING = 120;
const WEAK_HEATING = HEATING * SLOW_PERCENT / 100;

/** A game on Day 8 whose breakdown is this one, with the equipment that decides how it breaks. */
function broken(id: FaultId, mode: Breakdown['mode'], items: string[] = []) {
  for (let seed = 0; seed < 5_000; seed++) {
    const found = breakdownOf(seed, 8, items);
    if (found?.fault.id !== id || found.mode !== mode) continue;
    const state = createGameState(seed);
    Object.assign(state, { day: 8, phase: 'service', items: [...items], story: { learned: ['intro'], opened: [], hints: false } });
    return { state, fault: found, pause: createPauseController() };
  }
  throw new Error(`No seed for ${mode} ${id}`);
}

type Game = ReturnType<typeof broken>;

function run({ state, pause }: Game, ticks: number) {
  for (let i = 0; i < ticks; i++) step(state, pause);
}

function until(game: Game, done: () => boolean) {
  for (let i = 0; i < 1_000; i++) {
    if (done()) return game.state.tick;
    run(game, 1);
  }
  throw new Error('Never happened');
}

const lev = (state: GameState) => state.characters[0]!;
const send = ({ state, pause }: Game, command: Parameters<typeof dispatch>[2]) => dispatch(state, pause, command);
const walk = (game: Game, targetId: string) => send(game, { type: 'WALK', characterId: 'hero-1', targetId });
const reload = (state: GameState) => {
  const read = readSnapshot(createSnapshot(state, 1));
  if (!read.ok) throw new Error('The save was refused');
  return read.snapshot.state;
};

/** Puts eggs on the stove by Lev's own walk and returns the tick they went on. */
function fry(game: Game, slot: 'stove' | 'stove2' = 'stove') {
  lev(game.state).carrying = newFood(EGGS, 0);
  expect(walk(game, slot)).toMatchObject({ accepted: true });
  until(game, () => !!game.state.stations[slot]);
  return game.state.stations[slot]!.startTick;
}

/** Ticks from going on until Lev can take the dish off. */
function readyAfter(game: Game, startTick: number) {
  until(game, () => walk(game, 'stove').accepted);
  return game.state.tick - startTick;
}

describe('Lev at a broken stove', () => {
  it('waits longer for a weak stove', () => {
    const game = broken('stove', 'slow');
    const startTick = fry(game);
    run(game, WEAK_HEATING - 1);
    expect(walk(game, 'stove')).toMatchObject({ accepted: false, reason: 'not-ready' });
    expect(readyAfter(game, startTick)).toBe(WEAK_HEATING);
  });

  it('keeps what a pan had before the repair and heats the rest at full strength, also after a reload', () => {
    const game = broken('stove', 'slow');
    const startTick = fry(game);
    run(game, 90);
    expect(send(game, { type: 'REPAIR' })).toMatchObject({ accepted: true });
    const reloaded = { ...game, state: reload(game.state) };
    // Ninety weak ticks are sixty sound ones.
    for (const current of [game, reloaded]) expect(readyAfter(current, startTick)).toBe(90 + HEATING - 60);
  });

  it('leaves a dish that was ready before the repair ready', () => {
    const game = broken('stove', 'slow');
    const startTick = fry(game);
    run(game, WEAK_HEATING + 10);
    send(game, { type: 'REPAIR' });
    expect(walk(game, 'stove')).toMatchObject({ accepted: true });
    expect(game.state.tick - startTick).toBe(WEAK_HEATING + 10);
  });

  it('heats as usual once repaired', () => {
    const game = broken('stove', 'slow');
    send(game, { type: 'REPAIR' });
    const startTick = fry(game);
    expect(readyAfter(game, startTick)).toBe(HEATING);
  });

  it('is refused a dead stove, and cooks on the other one', () => {
    const game = broken('stove', 'out', ['second-burner']);
    lev(game.state).carrying = newFood(EGGS, 0);
    expect(walk(game, 'stove')).toMatchObject({ accepted: false, reason: 'broken' });
    expect(lev(game.state).walk).toBeNull();
    const startTick = fry(game, 'stove2');
    run(game, HEATING);
    expect(walk(game, 'stove2')).toMatchObject({ accepted: true });
    expect(game.state.tick - startTick).toBe(HEATING);
    send(game, { type: 'REPAIR' });
    lev(game.state).carrying = newFood(EGGS, 0);
    expect(walk(game, 'stove')).toMatchObject({ accepted: true });
  });

  it('is refused a dead dishwasher and washes by hand', () => {
    const game = broken('dishwasher', 'out', ['dishwasher']);
    game.state.wares.plate = { clean: 3, dirty: 3 };
    expect(send(game, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' })).toMatchObject({ accepted: true });
    until(game, () => lev(game.state).task?.stage === 'working');
    expect(send(game, { type: 'START_DISHWASHER' })).toMatchObject({ accepted: false, reason: 'broken' });
    until(game, () => game.state.drainer.plate === 1);
    expect(game.state.wares.plate).toEqual({ clean: 3, dirty: 2 });
    send(game, { type: 'REPAIR' });
    expect(send(game, { type: 'START_DISHWASHER' })).toMatchObject({ accepted: true });
  });

  it('keeps the work already done on a board that is repaired under his hands', () => {
    const game = broken('cutting-board', 'slow');
    lev(game.state).carrying = newFood('salad', 0);
    send(game, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' });
    until(game, () => lev(game.state).task?.stage === 'working');
    send(game, { type: 'SET_PASSIVE', characterId: 'hero-1' });
    run(game, 30);
    expect(lev(game.state).task!.progress).toBe(60);
    send(game, { type: 'REPAIR' });
    run(game, 30);
    expect(lev(game.state).task!.progress).toBe(150);
  });
});

/** Hires a worker on the night before and lets him onto the shift of the broken day. */
function withWorker(game: Game, workerId: string) {
  const { state } = game;
  Object.assign(state, { phase: 'night', skills: ['F10'] });
  expect(hireWorker(state, workerId)).not.toBeTypeOf('string');
  state.phase = 'service';
  return state.staff[0]!;
}

describe('staff at a breakdown', () => {
  /** Ticks the cook's pan stays on, repaired after `repairAfter` of them. */
  function cooksFor(game: Game, repairAfter?: number) {
    const cook = withWorker(game, 'cook-1');
    cook.carrying = { ...newFood(EGGS, 0), byStaff: true };
    until(game, () => cook.task?.operationId === 'heat' && cook.task.stage === 'working' && !cook.carrying);
    const slot = cook.task!.targetId as 'stove' | 'stove2';
    const { startTick } = game.state.stations[slot]!;
    if (repairAfter !== undefined) {
      run(game, repairAfter);
      expect(send(game, { type: 'REPAIR' })).toMatchObject({ accepted: true });
    }
    until(game, () => !game.state.stations[slot]);
    return { slot, ticks: game.state.tick - startTick };
  }

  it('makes the cook wait for a weak stove, until it is repaired', () => {
    expect(cooksFor(broken('stove', 'slow'))).toEqual({ slot: 'stove', ticks: WEAK_HEATING });
    expect(cooksFor(broken('stove', 'slow'), 90)).toEqual({ slot: 'stove', ticks: 150 });
  });

  it('sends the cook to the burner that works', () => {
    expect(cooksFor(broken('stove', 'out', ['second-burner']))).toEqual({ slot: 'stove2', ticks: HEATING });
    expect(cooksFor(broken('stove2', 'out', ['second-burner']))).toEqual({ slot: 'stove', ticks: HEATING });
  });

  it('has the assistant wash by hand while the dishwasher is dead, and load it once repaired', () => {
    const game = broken('dishwasher', 'out', ['dishwasher']);
    game.state.wares.plate = { clean: 1, dirty: 5 };
    withWorker(game, 'assistant-1');
    until(game, () => game.state.wares.plate.dirty === 4);
    expect(game.state.dishwasher).toBeNull();
    send(game, { type: 'REPAIR' });
    until(game, () => !!game.state.dishwasher);
    expect(game.state.wares.plate.dirty).toBe(0);
  });

  it('slows the assistant at a blocked sink', () => {
    const game = broken('sink', 'slow');
    game.state.wares.plate = { clean: 5, dirty: 1 };
    const assistant = withWorker(game, 'assistant-1');
    until(game, () => assistant.task?.stage === 'working');
    run(game, 30);
    expect(assistant.task!.progress).toBe(60);
    send(game, { type: 'REPAIR' });
    run(game, 20);
    expect(assistant.task!.progress).toBe(120);
  });
});

describe('REPAIR', () => {
  it('takes the price once and ends the fault at once', () => {
    const game = broken('counter', 'slow');
    const { cashMinor } = game.state;
    expect(send(game, { type: 'REPAIR' })).toMatchObject({ accepted: true, events: [{ type: 'REPAIRED', faultId: 'counter', costMinor: game.fault.repairMinor }] });
    expect(send(game, { type: 'REPAIR' })).toMatchObject({ accepted: false, reason: 'nothing-broken' });
    expect(game.state.cashMinor).toBe(cashMinor - game.fault.repairMinor);
    expect(game.state.ledger.entries.filter(({ kind }) => kind === 'repair')).toHaveLength(1);
    expect(eveningReport(game.state)).toMatchObject({ repairMinor: game.fault.repairMinor, resultMinor: -game.fault.repairMinor });
  });

  it('works in the morning, and not without the money or after the day', () => {
    const game = broken('counter', 'slow');
    game.state.cashMinor = game.state.ledger.openingMinor = game.fault.repairMinor - 1;
    expect(send(game, { type: 'REPAIR' })).toMatchObject({ accepted: false, reason: 'not-enough-money' });
    expect(game.state).toMatchObject({ repairTick: null, cashMinor: game.fault.repairMinor - 1 });
    game.state.cashMinor = game.state.ledger.openingMinor = game.fault.repairMinor;
    for (const phase of ['evening', 'night'] as const) {
      game.state.phase = phase;
      expect(send(game, { type: 'REPAIR' })).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    }
    game.state.phase = 'morning';
    expect(send(game, { type: 'REPAIR' })).toMatchObject({ accepted: true });
    expect(game.state.cashMinor).toBe(0);
  });

  it('is saved, and is over with its day', () => {
    const game = broken('counter', 'slow');
    expect(reload(game.state).repairTick).toBeNull();
    send(game, { type: 'REPAIR' });
    expect(reload(game.state).repairTick).toBe(game.state.repairTick);
    // A repair nobody paid for is not believed.
    expect(readSnapshot(createSnapshot({ ...game.state, cashMinor: game.state.ledger.openingMinor, ledger: { ...game.state.ledger, entries: [] } }, 1)).ok).toBe(false);
    game.state.phase = 'night';
    send(game, { type: 'START_NEXT_DAY' });
    expect(game.state.repairTick).toBeNull();
    expect(game.state.history.at(-1)!.repairMinor).toBe(game.fault.repairMinor);
    expect(reload(game.state).history).toEqual(game.state.history);
  });

  it('leaves a stove and a way to wash on every day, whatever broke', () => {
    const items = ['second-burner', 'dishwasher'];
    const out = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      for (let day = 8; day <= 37; day++) {
        const fault = breakdownOf(seed, day, items);
        if (fault?.mode !== 'out') continue;
        out.add(fault.fault.id);
        const state = Object.assign(createGameState(seed), { day, items });
        expect(workingStoves(state).length).toBeGreaterThan(0);
      }
    }
    // Only these go out altogether; the board, counter and sink always work, if slower.
    expect([...out].sort()).toEqual(['dishwasher', 'stove', 'stove2']);
    expect(faults.filter(fault => fault.standIn).map(({ id }) => id).sort()).toEqual([...out].sort());
  });
});

describe('the session at a breakdown', () => {
  it('refuses with what still works, offers the repair and shows it paid', () => {
    const { state, fault } = broken('stove', 'out', ['second-burner']);
    const session = createSession(() => {}, { state });
    expect(session.broken()).toEqual({ targetId: 'stove', out: true });
    expect(JSON.parse(session.repairSnapshot())).toEqual({ headline: fault.fault.headline, stillWorks: fault.stillWorks, costMinor: fault.repairMinor, affordable: true });
    session.walkTo('stove');
    expect(session.rejection()).toBe(`${fault.fault.headline}. ${fault.stillWorks}`);
    session.repair();
    expect(session.broken()).toBeNull();
    expect(session.repairSnapshot()).toBe('null');
    expect(session.message()).toBe('Полагоджено');
    expect(session.cash()).toBe(state.cashMinor - fault.repairMinor);
  });

  it.each([['stove', 'out', ['second-burner']], ['stove2', 'out', ['second-burner']], ['dishwasher', 'out', ['dishwasher']]] as const)('warns of a broken %s the evening before, and not once it is paid for', (id, mode, items) => {
    const { state, fault } = broken(id, mode, [...items]);
    const bulletin = (props: { morning?: boolean; repaired?: boolean }) => renderToStaticMarkup(createElement(DistrictBulletin, { seed: state.seed, day: 8, items, ...props }));
    expect(bulletin({})).toContain(fault.fault.forecast);
    expect(bulletin({})).toContain(fault.stillWorks);
    expect(bulletin({ morning: true })).toContain(fault.fault.headline);
    expect(bulletin({ morning: true, repaired: true })).not.toContain(fault.fault.headline);
  });

  it('marks a broken dishwasher at the sink', () => {
    const { state } = broken('dishwasher', 'out', ['dishwasher']);
    expect(createSession(() => {}, { state }).broken()).toEqual({ targetId: 'sink', out: true });
  });
});

describe('D10 temporary repair', () => {
  it('expires, can be paid again, survives reload, and reconciles with a full repair', () => {
    const game = broken('stove', 'out', ['second-burner']);
    game.state.skills = ['D09', 'D10'];
    const initial = game.state.cashMinor;
    const price = Math.round(game.fault.repairMinor / 4 / 1000) * 1000;
    expect(send(game, { type: 'PATCH' })).toMatchObject({ accepted: true, events: [{ type: 'PATCHED', costMinor: price }] });
    expect(workingStoves(game.state)).toContain('stove');
    expect(send(game, { type: 'PATCH' })).toMatchObject({ accepted: false, reason: 'already-fixed' });
    game.state.tick = 2399;
    expect(workingStoves(reload(game.state))).toContain('stove');
    game.state.tick = 2400;
    expect(workingStoves(game.state)).not.toContain('stove');
    expect(send(game, { type: 'PATCH' }).accepted).toBe(true);
    expect(reload(game.state).patchTicks).toEqual([0, 2400]);
    expect(send(game, { type: 'REPAIR' }).accepted).toBe(true);
    expect(reload(game.state).repairTick).toBe(2400);
    expect(game.state.cashMinor).toBe(initial - 2 * price - game.fault.repairMinor);
    expect(eveningReport(game.state).repairMinor).toBe(2 * price + game.fault.repairMinor);
    const forged = structuredClone(game.state);
    forged.patchTicks.pop();
    expect(readSnapshot(createSnapshot(forged, 1)).ok).toBe(false);
  });

  it('preserves heat across an expired patch, another payment, and a full repair', () => {
    const game = broken('stove', 'out', ['second-burner']);
    game.state.skills = ['D09', 'D10'];
    expect(send(game, { type: 'PATCH' }).accepted).toBe(true);
    game.state.tick = 2350;
    const pan = { food: newFood(EGGS, 0), startTick: game.state.tick };
    game.state.tick = 2450;
    expect(heatingTicksOf(pan, burnerOf(game.state, 'stove'))).toBe(155);
    expect(send(game, { type: 'PATCH' }).accepted).toBe(true);
    expect(heatingTicksOf(pan, burnerOf(reload(game.state), 'stove'))).toBe(137);
    expect(send(game, { type: 'REPAIR' }).accepted).toBe(true);
    expect(heatingTicksOf(pan, burnerOf(reload(game.state), 'stove'))).toBe(137);
  });

  it('lets a pan finish slowly after a burner goes out, without accepting a replacement', () => {
    const game = broken('stove', 'out', ['second-burner']);
    game.state.skills = ['D09', 'D10'];
    send(game, { type: 'PATCH' });
    game.state.tick = 2380;
    const start = fry(game);
    run(game, 30);
    expect(walk(game, 'stove')).toMatchObject({ accepted: false, reason: 'not-ready' });
    const reloaded = { ...game, state: reload(game.state) };
    for (const current of [game, reloaded]) {
      const weakTicks = 2400 - start;
      const expected = weakTicks + Math.ceil((HEATING - weakTicks) * SLOW_PERCENT / 100);
      expect(readyAfter(current, start)).toBe(expected);
      until(current, () => !current.state.stations.stove);
      lev(current.state).carrying = newFood(EGGS, 0);
      expect(walk(current, 'stove')).toMatchObject({ accepted: false, reason: 'broken' });
    }
  });

  it('keeps a staff pan cooking through expiry and restores its heat after reload', () => {
    const game = broken('stove', 'out', ['second-burner']);
    const cook = withWorker(game, 'cook-1');
    game.state.skills.push('F07', 'F09', 'D09', 'D10');
    game.state.wroteOff = true;
    send(game, { type: 'PATCH' });
    game.state.tick = 2370;
    // Lev's pan holds the sound burner, so the cook takes the patched one.
    game.state.stations.stove2 = { food: newFood(EGGS, 0), startTick: 2370 };
    cook.carrying = { ...newFood(EGGS, 0), byStaff: true };
    until(game, () => !!game.state.stations.stove);
    const start = game.state.stations.stove!.startTick;
    run(game, 40);
    const reloaded = { ...game, state: reload(game.state) };
    for (const current of [game, reloaded]) {
      until(current, () => !current.state.stations.stove);
      expect(current.state.tick - start).toBe((2400 - start) + Math.ceil((HEATING - (2400 - start)) * 1.5));
      expect(current.state.staff[0]!.carrying?.byStaff).toBe(true);
    }
  });
});
