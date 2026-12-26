import { describe, expect, it } from 'vitest';
import { validateReach } from '../../scripts/validate-content';
import { dishes } from '../../src/content/dishes';
import { guestTypes } from '../../src/content/guests';
import { items } from '../../src/content/items';
import { staff } from '../../src/content/staff';
import { suppliers } from '../../src/content/suppliers';
import { variants } from '../../src/content/variants';
import { KEYSTONES, skills } from '../../src/content/skills';
import { dispatch } from '../../src/core/commands';
import { dayForecast, familiarVisits, planDay } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { serviceTicks } from '../../src/core/shift';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const branch = ['F01', 'F03', 'F04', 'F05', 'F14', 'F07', 'F09', 'F10', 'D01', 'D02', 'D06', 'D08', 'D09', 'D10'];
const pause = createPauseController();
const setup = () => {
  const state = createGameState(42);
  Object.assign(state, { day: 8, phase: 'night', skills: [...branch], wroteOff: true, cashMinor: 100_000, ledger: { openingMinor: 100_000, entries: [] } });
  for (const id of ['hero-1', 'hero-2'] as const) state.growth[id] = { level: 20, xp: 0, sp: 5, today: 0 };
  return state;
};
const send = (state: ReturnType<typeof setup>, type: 'ALLOCATE_SKILL' | 'RESPEC_SKILL', skillId: string) => dispatch(state, pause, { type, skillId });

describe('keystones', () => {
  it('makes every choice reachable without another keystone', () => {
    expect(validateReach()).toEqual([]);
    const changed = skills.map(skill => skill.id === 'J05' ? { ...skill, prerequisites: [...skill.prerequisites, 'J03'] } : skill);
    expect(validateReach({ skills: changed, dishes, guestTypes, items, staff, suppliers, variants })).toContain('J05: cannot be learned without another keystone');
  });
  it('locks the other two, rejects invalid saves, and opens them after respec', () => {
    for (const first of KEYSTONES) for (const second of KEYSTONES.filter(id => id !== first)) {
      const state = setup();
      expect(send(state, 'ALLOCATE_SKILL', first).accepted).toBe(true);
      expect(send(state, 'ALLOCATE_SKILL', second)).toMatchObject({ accepted: false, reason: 'skill-locked' });
      expect(readSnapshot(createSnapshot({ ...state, skills: [...state.skills, second] }, 1)).ok).toBe(false);
      expect(send(state, 'RESPEC_SKILL', first).accepted).toBe(true);
      expect(send(state, 'ALLOCATE_SKILL', second).accepted).toBe(true);
    }
  });
  it('reduces new demand by a fifth and brings two named visitors alongside Marko', () => {
    const state = setup();
    const duration = serviceTicks(state);
    const plain = dayForecast(state, duration);
    expect(familiarVisits(state, duration)).toEqual([]);
    state.skills.push('J05');
    const changed = dayForecast(state, duration);
    expect(changed.total).toBeCloseTo(plain.total * 0.8);
    for (const hour of changed.byHour) expect(hour.total).toBeCloseTo(plain.byHour[hour.hour - 9]!.total * 0.8);
    expect(familiarVisits(state, duration).map(visit => visit.type)).toEqual(['oksana', 'taras']);
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
    planDay(state);
    expect(state.arrivals.filter(a => ['regular', 'oksana', 'taras'].includes(a.type)).map(a => a.type).sort()).toEqual(['oksana', 'regular', 'taras']);
    state.skills = state.skills.filter(id => id !== 'J05');
    expect(familiarVisits(state, duration)).toEqual([]);
    expect(dayForecast(state, duration).total).toBeCloseTo(plain.total);
  });
});
