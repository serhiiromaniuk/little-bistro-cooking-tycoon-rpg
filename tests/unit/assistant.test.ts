import { describe, expect, it } from 'vitest';
import { findWorker } from '../../src/content/staff';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { closeBooks } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { awaitEggs } from './waiting';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { budgetTicks } from '../../src/core/shift';
import { wareCount } from '../../src/core/wares';

describe('kitchen assistant', () => {
  it('leaves rack ware until somebody brings it to the sink', () => {
    const state = createGameState(1), pause = createPauseController();
    state.phase = 'night'; state.skills = ['F01', 'F07', 'F09', 'F10'];
    dispatch(state, pause, { type: 'HIRE_WORKER', workerId: 'assistant-1' });
    state.phase = 'service'; state.wares.plate.clean--; state.rack.plate++;
    for (let i = 0; i < 300; i++) step(state, pause);
    expect(state.rack.plate).toBe(1);
    expect(state.wares.plate.clean).toBe(5);
    expect(state.drainer.plate).toBe(0);
  });
  it('requires F10, washes on her shift after reload, and earns her wage once', () => {
    let state = createGameState(1);
    const pause = createPauseController();
    state.phase = 'night';
    expect(dispatch(state, pause, { type: 'HIRE_WORKER', workerId: 'assistant-1' })).toMatchObject({ accepted: false, reason: 'skill-locked' });
    state.skills = ['F01', 'F07', 'F09', 'F10'];
    state.wroteOff = true;
    expect(dispatch(state, pause, { type: 'HIRE_WORKER', workerId: 'assistant-1' }).accepted).toBe(true);
    state.phase = 'service';
    state.wares.plate.clean--;
    state.wares.plate.dirty++;
    for (let i = 0; i < 200 && !state.staff[0]!.walk; i++) step(state, pause);
    expect(state.staff[0]!.task).toMatchObject({ operationId: 'wash', stage: 'walking' });
    const loaded = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) throw Error(loaded.reason);
    state = loaded.snapshot.state;
    for (let i = 0; i < 500 && state.wares.plate.dirty; i++) step(state, pause);
    expect(state.wares.plate.dirty).toBe(0);
    expect(state.wares.plate.clean).toBe(5);
    expect(state.drainer.plate).toBe(1);
    for (let i = 0; i < 500 && state.staff[0]!.task?.operationId !== 'stack'; i++) step(state, pause);
    expect(state.staff[0]!.task).toMatchObject({ operationId: 'stack', targetId: 'drainer' });
    const stacking = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    expect(stacking.ok).toBe(true);
    if (!stacking.ok) throw Error(stacking.reason);
    state = stacking.snapshot.state;
    for (let i = 0; i < 500 && state.drainer.plate; i++) step(state, pause);
    expect(state.drainer.plate).toBe(0);
    expect(state.wares.plate.clean).toBe(6);
    closeBooks(state);
    closeBooks(state);
    expect(state.ledger.entries.filter(entry => entry.kind === 'wages')).toMatchObject([{ entityId: 'assistant-1', amountMinor: findWorker('assistant-1')!.wageMinor }]);
  });
});


describe('assistant prep assignment', () => {
  function setup() {
    const state = createGameState(1);
    const pause = createPauseController();
    state.phase = 'night'; state.skills = ['F01', 'F07', 'F09', 'F10']; state.wroteOff = true;
    state.day = 5; state.items = ['containers']; state.menu = ['salad'];
    state.batches = (['tomato', 'cucumber', 'oil'] as const).map(ingredientId => ({ id: ingredientId, ingredientId, count: 3, unitCostMinor: 10, expiresDay: ingredientId === 'oil' ? null : 8 }));
    expect(dispatch(state, pause, { type: 'HIRE_WORKER', workerId: 'assistant-1' }).accepted).toBe(true);
    expect(dispatch(state, pause, { type: 'SET_ASSISTANT_PREP', dishId: 'salad', count: 2 }).accepted).toBe(true);
    state.phase = 'service';
    return { state, pause };
  }
  it('keeps the target through a reload while walking and cuts only the target', () => {
    let { state, pause } = setup();
    step(state, pause);
    expect(state.staff[0]!.task).toMatchObject({ operationId: 'take', stage: 'walking' });
    const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    expect(result.ok).toBe(true);
    if (!result.ok) throw Error(result.reason);
    state = result.snapshot.state;
    for (let i = 0; i < 500 && (state.staff[0]!.task?.operationId !== 'chop' || state.staff[0]!.task?.stage !== 'working'); i++) step(state, pause);
    expect(state.staff[0]!.task?.stage).toBe('working');
    step(state, pause);
    const working = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    expect(working.ok).toBe(true);
    if (!working.ok) throw Error(working.reason);
    state = working.snapshot.state;
    for (let i = 0; i < 1500; i++) step(state, pause);
    expect(state.assistantPrep).toEqual({ dishId: 'salad', count: 2 });
    expect(state.preps.flatMap(prep => prep.costsMinor)).toHaveLength(2);
    expect(state.preps.every(prep => prep.boosted === 0)).toBe(true);
  });
  it('visits both sources before cutting the paid portion', () => {
    const { state, pause } = setup();
    const visited = new Set<string>();
    for (let i = 0; i < 1000 && !state.preps.length; i++) {
      step(state, pause);
      const task = state.staff[0]!.task;
      if (task?.operationId === 'take') visited.add(task.targetId);
    }
    expect([...visited]).toEqual(['dry-shelf', 'fridge']);
    expect(state.preps).toHaveLength(1);
  });
  it('finishes a paid tray before stacking ware left on the drainer', () => {
    const { state, pause } = setup();
    for (let i = 0; i < 500 && !state.staff[0]!.carrying; i++) step(state, pause);
    expect(state.staff[0]!.carrying?.prep).toBeTruthy();
    state.wares.plate.clean--; state.drainer.plate++;
    for (let i = 0; i < 1000 && !state.preps.length; i++) step(state, pause);
    expect(state.preps).toHaveLength(1);
    expect(state.drainer.plate).toBe(1);
  });
  it('dates Olia’s portions a day later with F08', () => {
    const { state, pause } = setup();
    state.skills.push('F08');
    for (let i = 0; i < 1500; i++) step(state, pause);
    expect(state.preps.map(({ lastDay }) => lastDay)).toEqual([7, 7]);
    expect(readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).ok).toBe(true);
  });
  it('rechecks an order that arrives during the walk and leaves its ingredients untouched', () => {
    const { state, pause } = setup();
    for (const batch of state.batches) batch.count = 1;
    step(state, pause);
    expect(state.staff[0]!.task?.stage).toBe('walking');
    awaitEggs(state).orders[0]!.dishId = 'salad';
    for (let i = 0; i < 400; i++) step(state, pause);
    expect(state.preps).toHaveLength(0);
    expect(state.batches.every(batch => batch.count === 1)).toBe(true);
  });
  it('saves and finishes the cut after the last ingredients leave stock', () => {
    const setUp = setup(), { pause } = setUp;
    let { state } = setUp;
    for (let i = 0; i < 500 && (state.staff[0]!.task?.operationId !== 'chop' || state.staff[0]!.task?.stage !== 'working'); i++) step(state, pause);
    expect(state.staff[0]!.task).toMatchObject({ operationId: 'chop', stage: 'working' });
    state.batches = [];
    const loaded = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    if (!loaded.ok) throw Error(loaded.reason);
    state = loaded.snapshot.state;
    for (let i = 0; i < 100; i++) step(state, pause);
    expect(state.staff[0]!.task?.operationId).not.toBe('chop');
    expect(state.preps).toHaveLength(1);
  });
  it('obeys washing before cutting when both are available', () => {
    const { state, pause } = setup();
    state.phase = 'night'; state.skills.push('D03', 'D11', 'D12');
    expect(dispatch(state, pause, { type: 'SET_WORKER_JOBS', workerId: 'assistant-1', jobs: ['wash', 'chop'] }).accepted).toBe(true);
    state.wares.plate.clean--; state.wares.plate.dirty++; state.phase = 'service';
    step(state, pause);
    expect(state.staff[0]!.task?.operationId).toBe('wash');
    for (let i = 0; i < 1000 && state.preps.length === 0; i++) step(state, pause);
    expect(state.preps).toHaveLength(1);
    expect(state.staff[0]!.xp).toBeGreaterThanOrEqual(2);
  });
  it('washes instead when the containers are full', () => {
    const { state, pause } = setup();
    state.preps = [{ id: 'full', dishId: 'salad', costsMinor: [1, 1, 1, 1, 1, 1], worked: 1, boosted: 0, lastDay: 2 }];
    state.wares.plate.clean--; state.wares.plate.dirty++;
    for (let i = 0; i < 500; i++) step(state, pause);
    expect(state.wares.plate.dirty).toBe(0);
    expect(state.preps[0]!.costsMinor).toHaveLength(6);
  });
  it('yields the sink to Lev on his rack trip and resumes after he leaves', () => {
    const { state, pause } = setup();
    state.assistantPrep = null;
    state.wares.plate = { clean: 4, dirty: 1 }; state.rack.plate = 1;
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'rack' }).accepted).toBe(true);
    for (let i = 0; i < 1000 && (state.characters[0]!.task || state.characters[0]!.walk); i++) {
      step(state, pause);
      expect(state.staff[0]!.task?.operationId).not.toBe('wash');
    }
    expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'rack' }).accepted).toBe(true);
    for (let i = 0; i < 1000 && (state.characters[0]!.task || state.characters[0]!.walk); i++) step(state, pause);
    expect(state.wares.plate.clean).toBe(6);
    expect(wareCount(state)).toEqual({ plate: 6, cup: 2 });
    state.wares.plate.clean--; state.wares.plate.dirty++;
    for (let i = 0; i < 500 && state.wares.plate.clean < 6; i++) step(state, pause);
    expect(state.wares.plate.clean).toBe(6);
  });
  it('does not wait for a spent Lev holding ware and finishes the dishwasher batch', () => {
    const { state, pause } = setup();
    state.assistantPrep = null; state.items.push('dishwasher');
    state.skills.push('F11', 'F12');
    Object.assign(state, { shiftHours: 8, tick: budgetTicks(state) });
    state.characters[0]!.load = ['plate'];
    state.wares.plate = { clean: 4, dirty: 1 };
    let sawBatch = false;
    for (let i = 0; i < 1000 && state.wares.plate.clean < 5; i++) {
      step(state, pause);
      sawBatch ||= state.dishwasher !== null;
      expect(wareCount(state)).toEqual({ plate: 6, cup: 2 });
    }
    expect(sawBatch).toBe(true);
    expect(state.dishwasher).toBeNull();
    expect(state.wares.plate.clean).toBe(5);
  });
});
