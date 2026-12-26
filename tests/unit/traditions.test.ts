import { describe, expect, it } from 'vitest';
import { findSkill } from '../../src/content/skills';
import { dispatch } from '../../src/core/commands';
import { serveAtTable } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated } from './waiting';

const branch = ['F01', 'F03', 'F04', 'D01', 'D02', 'D06', 'D08'];
const pause = createPauseController();

describe('Сімейні традиції', () => {
  it('requires both deep branches, charges both heroes, survives a save and can be refunded', () => {
    expect(findSkill('J03')).toMatchObject({ owner: 'joint', prerequisites: ['F04', 'D08'], large: true });
    const state = createGameState(1);
    Object.assign(state, { phase: 'night', skills: [...branch] });
    state.growth['hero-1'].sp = state.growth['hero-2'].sp = 1;
    state.skills = branch.filter(id => id !== 'D08');
    expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'J03' })).toMatchObject({ accepted: false, reason: 'skill-locked' });
    state.skills = [...branch];
    expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'J03' }).accepted).toBe(true);
    expect([state.growth['hero-1'].sp, state.growth['hero-2'].sp]).toEqual([0, 0]);
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state: { skills: [...branch, 'J03'] } } });
    expect(dispatch(state, pause, { type: 'RESPEC_SKILL', skillId: 'J03' }).accepted).toBe(true);
    expect(state.skills).not.toContain('J03');
    expect([state.growth['hero-1'].sp, state.growth['hero-2'].sp]).toEqual([1, 1]);
  });

  it('adds quality to Лев’s food, including when Міра serves it, but never to staff food', () => {
    const served = (skill: boolean, staff: boolean) => {
      const state = awaitEggs(createGameState(1));
      state.skills = skill ? ['J03'] : [];
      state.characters[1]!.carrying = { ...plated(), ...(staff ? { byStaff: true as const } : {}) };
      serveAtTable(state, state.characters[1]!, state.guests[0]!.tableId!);
      return state.guests[0]!.quality!;
    };
    expect(served(true, false)).toBe(served(false, false) + 8);
    expect(served(true, true)).toBe(served(false, true));
  });
});
