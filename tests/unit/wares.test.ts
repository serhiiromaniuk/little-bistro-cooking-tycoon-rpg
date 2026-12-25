import { describe, expect, it } from 'vitest';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { plated } from './waiting';

describe('washing wares', () => {
  it('rejects an empty sink and washes with both heroes carrying food', () => {
    const state = createGameState(0), pause = createPauseController();
    const wash = () => dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
    expect(wash()).toMatchObject({ accepted: false, reason: 'nothing-to-wash' });
    state.wares.plate = { clean: 0, dirty: 6 };
    state.characters.forEach(hero => { hero.carrying = plated(); });
    expect(wash().accepted).toBe(true);
    while (state.characters[0]!.task?.stage === 'walking') step(state, pause);
    for (let i = 0; i < 60; i++) step(state, pause);
    expect(state.wares.plate).toEqual({ clean: 1, dirty: 5 });
    expect(state.characters.every(hero => hero.carrying)).toBe(true);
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
    expect(read.snapshot.state.wares.plate).toEqual({ clean: 6, dirty: 0 });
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
    expect(state.wares.plate).toEqual({ clean: 6, dirty: 0 });
  });
  it('prioritizes a dirty cup when none are clean, otherwise a plate', () => {
    const state = createGameState(0), pause = createPauseController();
    state.wares.plate = { clean: 5, dirty: 1 };
    state.wares.cup = { clean: 0, dirty: 2 };
    const wash = () => {
      dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' });
      while (state.characters[0]!.task) step(state, pause);
    };
    wash();
    expect(state.wares.cup).toEqual({ clean: 1, dirty: 1 });
    wash();
    expect(state.wares.plate).toEqual({ clean: 6, dirty: 0 });
  });
});
