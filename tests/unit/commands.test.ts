import { describe, expect, it } from 'vitest';
import { step } from '../../src/core/clock.ts';
import { dispatch, type Command } from '../../src/core/commands.ts';
import { addPauseReason, clearPauseReason, createPauseController } from '../../src/core/pause.ts';
import { drawInt } from '../../src/core/rng.ts';
import { createGameState, focusedZone } from '../../src/core/state.ts';

describe('command dispatch', () => {
  it('replays every result and final state through pause, rejection and resume', () => {
    function run() {
      const state = createGameState(1234);
      const pause = createPauseController();
      const results: unknown[] = [];
      const command = (action: Command) => {
        const before = structuredClone(state);
        const pauseBefore = { reasons: [...pause.reasons], latched: pause.latched };
        const result = dispatch(state, pause, action);
        if (!result.accepted) {
          expect(state).toEqual(before);
          expect({ reasons: [...pause.reasons], latched: pause.latched }).toEqual(pauseBefore);
        }
        results.push(result);
      };
      command({ type: 'SELECT_CHARACTER', characterId: 'hero-1' });
      command({ type: 'SELECT_CHARACTER', characterId: 'missing' });
      command({ type: 'SELECT_CHARACTER', characterId: 'hero-2' });
      results.push(step(state, pause), drawInt(state, 100));
      command({ type: 'PAUSE' });
      command({ type: 'PAUSE' });
      command({ type: 'SELECT_CHARACTER', characterId: 'hero-1' });
      results.push(step(state, pause));
      results.push(addPauseReason(pause, 'hidden'));
      command({ type: 'RESUME' });
      results.push(clearPauseReason(pause, 'hidden'));
      command({ type: 'RESUME' });
      command({ type: 'RESUME' });
      results.push(step(state, pause), drawInt(state, 100));
      command({ type: 'SELECT_CHARACTER', characterId: 'hero-1' });
      return { results, state, pause: { reasons: [...pause.reasons], latched: pause.latched } };
    }
    const first = run();
    expect(run()).toEqual(first);
    expect(first.results).toEqual([
      { accepted: true, changed: false, events: [] },
      { accepted: false, reason: 'unknown-character', changed: false, events: [] },
      { accepted: true, changed: true, events: [{ type: 'CHARACTER_SELECTED', characterId: 'hero-2' }] },
      true, expect.any(Number),
      { accepted: true, changed: true, events: [{ type: 'PAUSED', reason: 'manual' }] },
      { accepted: true, changed: false, events: [] },
      { accepted: false, reason: 'paused', changed: false, events: [] },
      false, true,
      { accepted: false, reason: 'resume-blocked', changed: false, events: [] },
      true,
      { accepted: true, changed: true, events: [{ type: 'RESUMED' }] },
      { accepted: false, reason: 'not-paused', changed: false, events: [] },
      true, expect.any(Number),
      { accepted: true, changed: true, events: [{ type: 'CHARACTER_SELECTED', characterId: 'hero-1' }] },
    ]);
    expect(first.state.tick).toBe(2);
    expect(first.state.activeCharacterId).toBe('hero-1');
    expect(first.pause).toEqual({ reasons: [], latched: false });
  });

  it('adds manual pause alongside another interruption without clearing it', () => {
    const state = createGameState(0);
    const pause = createPauseController();
    addPauseReason(pause, 'blur');
    expect(dispatch(state, pause, { type: 'PAUSE' })).toEqual({
      accepted: true, changed: true, events: [{ type: 'PAUSED', reason: 'manual' }],
    });
    expect([...pause.reasons]).toEqual(['blur', 'manual']);
    expect(dispatch(state, pause, { type: 'RESUME' }).accepted).toBe(false);
    clearPauseReason(pause, 'blur');
    expect(dispatch(state, pause, { type: 'RESUME' }).accepted).toBe(true);
  });
});

describe('task commands', () => {
  it('replays the same results and state from the same commands and ticks', () => {
    function run() {
      const state = createGameState(7);
      const pause = createPauseController();
      const log: unknown[] = [];
      const commands: Command[] = [
        { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'chop' },
        { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'chop' },
        { type: 'GESTURE_PROGRESS', characterId: 'hero-1' },
        { type: 'SET_PASSIVE', characterId: 'hero-1' },
        { type: 'CANCEL_TASK', characterId: 'hero-2' },
      ];
      for (const command of commands) {
        log.push(dispatch(state, pause, command));
        for (let i = 0; i < 4; i += 1) step(state, pause, log as never[]);
      }
      return { state, log };
    }

    expect(run()).toEqual(run());
  });
});

describe('view choice', () => {
  function walking() {
    const state = createGameState(0);
    const pause = createPauseController();
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'stove' });
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' });
    step(state, pause);
    return { state, pause };
  }

  it('toggles overview without changing the actor or walks', () => {
    const { state, pause } = walking();
    const before = structuredClone(state);

    expect(dispatch(state, pause, { type: 'TOGGLE_OVERVIEW' })).toEqual({
      accepted: true, changed: true, events: [{ type: 'VIEW_CHANGED', view: 'overview' }],
    });
    expect(state).toEqual({ ...before, view: 'overview' });
    expect(dispatch(state, pause, { type: 'TOGGLE_OVERVIEW' })).toEqual({
      accepted: true, changed: true, events: [{ type: 'VIEW_CHANGED', view: 'focus' }],
    });
    expect(state).toEqual(before);
  });

  it.each([
    { characterId: 'hero-1', events: [{ type: 'VIEW_CHANGED', view: 'focus' }] },
    { characterId: 'hero-2', events: [{ type: 'CHARACTER_SELECTED', characterId: 'hero-2' }, { type: 'VIEW_CHANGED', view: 'focus' }] },
  ])('returns to focus on a tap on the $characterId portrait and keeps the walks', ({ characterId, events }) => {
    const { state, pause } = walking();
    dispatch(state, pause, { type: 'TOGGLE_OVERVIEW' });
    const characters = structuredClone(state.characters);

    expect(dispatch(state, pause, { type: 'SELECT_CHARACTER', characterId })).toEqual({ accepted: true, changed: true, events });
    expect(state).toMatchObject({ view: 'focus', activeCharacterId: characterId });
    expect(state.characters).toEqual(characters);
  });

  it('keeps overview when an unknown portrait is asked for', () => {
    const { state, pause } = walking();
    dispatch(state, pause, { type: 'TOGGLE_OVERVIEW' });

    expect(dispatch(state, pause, { type: 'SELECT_CHARACTER', characterId: 'missing' }).accepted).toBe(false);
    expect(state.view).toBe('overview');
  });

  it.each<Command>([
    { type: 'TOGGLE_OVERVIEW' },
    { type: 'SELECT_CHARACTER', characterId: 'hero-1' },
    { type: 'SELECT_CHARACTER', characterId: 'hero-2' },
  ])('rejects paused $type $characterId', (command) => {
    const { state, pause } = walking();
    dispatch(state, pause, { type: 'TOGGLE_OVERVIEW' });
    dispatch(state, pause, { type: 'PAUSE' });
    const before = structuredClone(state);

    expect(dispatch(state, pause, command)).toEqual({ accepted: false, reason: 'paused', changed: false, events: [] });
    expect(state).toEqual(before);
  });

  it('focuses the zone of the last cell the active hero reached, not of the destination', () => {
    const state = createGameState(0);
    const pause = createPauseController();
    expect(focusedZone(state)).toBe('kitchen');
    dispatch(state, pause, { type: 'SELECT_CHARACTER', characterId: 'hero-2' });
    expect(focusedZone(state)).toBe('dining');

    // A walk from the kitchen to a table crosses the zone border.
    dispatch(state, pause, { type: 'SELECT_CHARACTER', characterId: 'hero-1' });
    dispatch(state, pause, { type: 'WALK', characterId: 'hero-1', targetId: 'table-1' });
    const zones: string[] = [];
    while (state.characters[0]!.walk) {
      step(state, pause);
      expect(focusedZone(state)).toBe(state.characters[0]!.cell.x < 6 ? 'kitchen' : 'dining');
      zones.push(focusedZone(state));
    }
    expect(zones[0]).toBe('kitchen');
    expect(zones.at(-1)).toBe('dining');
  });
});
