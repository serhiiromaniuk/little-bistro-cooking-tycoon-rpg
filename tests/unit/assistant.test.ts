import { describe, expect, it } from 'vitest';
import { findWorker } from '../../src/content/staff';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { closeBooks } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

describe('kitchen assistant', () => {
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
    expect(state.wares.plate.clean).toBe(6);
    closeBooks(state);
    closeBooks(state);
    expect(state.ledger.entries.filter(entry => entry.kind === 'wages')).toMatchObject([{ entityId: 'assistant-1', amountMinor: findWorker('assistant-1')!.wageMinor }]);
  });
});
