import { describe, expect, it } from 'vitest';
import { findSkill, TRADITION_TIP } from '../../src/content/skills';
import { dispatch } from '../../src/core/commands';
import { serveAtTable } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, takeWares } from './waiting';

const branch = ['F01', 'F03', 'F04', 'D01', 'D02', 'D06', 'D08'];
const pause = createPauseController();

describe('Family traditions', () => {
  it('requires both deep branches, charges both heroes, survives a save and can be refunded', () => {
    expect(findSkill('J03')).toMatchObject({ owner: 'joint', prerequisites: ['F04', 'D08'], large: true });
    const state = createGameState(1);
    Object.assign(state, { day: 8, phase: 'night', skills: [...branch] });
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

  it('opens with the district bulletin, on Day 8', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 7, phase: 'night', skills: [...branch] });
    state.growth['hero-1'].sp = state.growth['hero-2'].sp = 1;
    expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'J03' })).toMatchObject({ accepted: false, reason: 'skill-locked' });
    state.day = 8;
    expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'J03' }).accepted).toBe(true);
  });

  it('brings a tip for Lev’s dish from quality 90, and none for a weaker one or a cook’s', () => {
    const served = (skills: string[], mastery: number, staff = false) => {
      // A save holds the choice only from the day it opens.
      const state = awaitEggs({ ...createGameState(1), day: 8 });
      state.skills = skills;
      state.mastery['fried-eggs'] = mastery;
      state.characters[1]!.carrying = { ...plated(), ...(staff ? { byStaff: true as const } : {}) };
      takeWares(state);
      serveAtTable(state, state.characters[1]!, state.guests[0]!.tableId!);
      return { state, quality: state.guests[0]!.quality!, tip: state.orders[0]!.tipMinor ?? 0 };
    };
    const good = served(['J03'], 30), weak = served(['J03'], 0);
    expect([good.quality >= TRADITION_TIP.quality, good.tip]).toEqual([true, TRADITION_TIP.minor]);
    expect([weak.quality < TRADITION_TIP.quality, weak.tip]).toEqual([true, 0]);
    expect(served([], 30).tip).toBe(0);
    expect(served(['J03'], 30, true).tip).toBe(0);
    // Taken by a save only from somebody who holds the choice.
    expect(readSnapshot(createSnapshot({ ...good.state, skills: [...branch, 'J03'] }, 1)).ok).toBe(true);
    expect(readSnapshot(createSnapshot({ ...good.state, skills: [...branch] }, 1)).ok).toBe(false);
  });

  it('adds quality to Lev’s food, including when Mira serves it, but never to staff food', () => {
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
