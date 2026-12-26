// J02 «Сімейна справа»: one node paid by both heroes, and the dish the staff take first.
import { COOK_WAIT_TICKS } from '../../src/content/staff';
import { describe, expect, it } from 'vitest';
import { findSkill } from '../../src/content/skills';
import { dispatch, type Command } from '../../src/core/commands';
import { advanceWalks } from '../../src/core/movement';
import { createPauseController } from '../../src/core/pause';
import { advanceStaff, hireWorker } from '../../src/core/staff';
import { createGameState, type GameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, takeWares } from './waiting';

const pause = createPauseController();
const send = (state: GameState, command: Command) => dispatch(state, pause, command);
const BEFORE = ['D03', 'D11', 'D12', 'F07', 'F09', 'F10'];
const reload = (state: GameState) => {
  const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  return read.ok ? read.snapshot.state : null;
};

function night(skills: readonly string[]): GameState {
  const state = createGameState(1);
  Object.assign(state, { phase: 'night', wroteOff: true, skills: [...skills] });
  return state;
}

describe('the joint node', () => {
  it('takes a point from each hero, or nothing from either', () => {
    expect(findSkill('J02')).toMatchObject({ owner: 'joint', costSp: 1, prerequisites: ['F10', 'D12'] });
    const learn = (state: GameState) => send(state, { type: 'ALLOCATE_SKILL', skillId: 'J02' });
    for (const [lev, mira] of [[1, 0], [0, 1]] as const) {
      const state = night(BEFORE);
      state.growth['hero-1'].sp = lev;
      state.growth['hero-2'].sp = mira;
      const before = structuredClone(state);
      expect(learn(state)).toMatchObject({ accepted: false, reason: 'not-enough-sp' });
      expect(state).toEqual(before);
    }
    for (const without of ['F10', 'D12']) {
      const state = night(BEFORE.filter(id => id !== without));
      expect(learn(state)).toMatchObject({ accepted: false, reason: 'skill-locked' });
    }
    const state = night(BEFORE);
    state.growth['hero-1'] = { level: 8, xp: 0, sp: 1, today: 0 };
    state.growth['hero-2'] = { level: 8, xp: 0, sp: 2, today: 0 };
    expect(learn(state)).toMatchObject({ accepted: true });
    expect([state.growth['hero-1'].sp, state.growth['hero-2'].sp]).toEqual([0, 1]);
    expect(reload(state)?.skills).toContain('J02');
  });

  it('lets the dish be chosen only at night, with the skill, from the menu, and keeps it when the menu drops it', () => {
    const choose = (state: GameState, dishId: string | null) => send(state, { type: 'SET_FAMILY_DISH', dishId });
    expect(choose(night(BEFORE), 'tea')).toMatchObject({ accepted: false, reason: 'skill-locked' });
    const state = night([...BEFORE, 'J02']);
    expect(choose(state, 'salad')).toMatchObject({ accepted: false, reason: 'unknown-dish' });
    expect(choose(state, 'toast')).toMatchObject({ accepted: true, events: [{ type: 'FAMILY_DISH_SET' }] });
    expect(reload(state)?.familyDish).toBe('toast');
    expect(send(state, { type: 'SET_MENU', dishIds: ['tea'] }).accepted).toBe(true);
    expect(reload(state)?.familyDish).toBe('toast');
    expect(reload({ ...state, skills: [...BEFORE] })).toBeNull();
    expect(reload({ ...state, familyDish: 'nothing' })).toBeNull();
    expect(choose(state, null).accepted).toBe(true);
    state.phase = 'service';
    expect(choose(state, 'tea')).toMatchObject({ accepted: false, reason: 'wrong-phase' });
  });
});

describe('delegating the family dish', () => {
  /** A hired worker and two guests, the first waiting for eggs and the second for a toast. */
  function shift(workerId: string, familyDish: string | null): GameState {
    const state = night([...BEFORE, 'J02']);
    expect(hireWorker(state, workerId)).not.toBeTypeOf('string');
    state.phase = 'service';
    state.familyDish = familyDish;
    awaitEggs(state, 2);
    // Both have waited long enough for the cook to take them from a free Лев.
    state.tick = COOK_WAIT_TICKS;
    Object.assign(state.orders[1]!, { dishId: 'toast', priceMinor: 5500 });
    return state;
  }

  it('has the cook begin it ahead of an older order, and go on with the others when he cannot', () => {
    const begun = (state: GameState) => { advanceStaff(state); return state.staff[0]!.task?.dishId; };
    expect(begun(shift('cook-1', null))).toBe('fried-eggs');
    expect(begun(shift('cook-1', 'toast'))).toBe('toast');
    const short = shift('cook-1', 'toast');
    short.batches = short.batches.filter(batch => batch.ingredientId !== 'bread');
    expect(begun(short)).toBe('fried-eggs');
    expect(begun(shift('cook-1', 'tea'))).toBe('fried-eggs');
  });

  it('has the waiter carry it off the pass first', () => {
    const carried = (familyDish: string | null) => {
      const state = shift('waiter-1', familyDish);
      state.pass.push(plated(100, 'fried-eggs'), plated(100, 'toast'));
      takeWares(state);
      for (let i = 0; i < 200 && !state.staff[0]!.carrying; i += 1) { advanceWalks(state); advanceStaff(state); }
      return state.staff[0]!.carrying?.dishId;
    };
    expect(carried(null)).toBe('fried-eggs');
    expect(carried('toast')).toBe('toast');
    expect(carried('tea')).toBe('fried-eggs');
  });
});
