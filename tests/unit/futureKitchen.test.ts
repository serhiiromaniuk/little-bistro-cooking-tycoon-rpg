// J04 «Кухня майбутнього»: the keystone that hastens every station and costs more to keep.
import { describe, expect, it } from 'vitest';
import { validateReach } from '../../scripts/validate-content';
import { FUTURE_TIP, findSkill } from '../../src/content/skills';
import { findOperation } from '../../src/content/operations';
import { handWorkRate } from '../../src/core/breakdowns';
import { dispatch } from '../../src/core/commands';
import { burnerOf, heatingTicksOf, heatOf } from '../../src/core/heat';
import { closeBooks, UPKEEP_MINOR } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState, type Pan } from '../../src/core/state';
import { startDishwasher } from '../../src/core/wares';
import { upkeepOf } from '../../src/core/works';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, raw } from './waiting';
import { serveAtTable } from '../../src/core/orders';

const branch = ['F05', 'F14', 'D09', 'D10'];
const pause = createPauseController();
const night = (skills: string[] = branch) => {
  const state = createGameState(1);
  Object.assign(state, { day: 8, phase: 'night', skills: [...skills] });
  state.growth['hero-1'].sp = state.growth['hero-2'].sp = 1;
  return state;
};
const learn = (state: GameState) => dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'J04' });
/** Ticks until this much work is done at the target. */
const ticksFor = (state: GameState, targetId: string, work: number, rate: number, boosted = false) => {
  let done = 0, ticks = 0;
  for (state.tick = 0; done < work; state.tick++, ticks++) done += handWorkRate(state, targetId, rate, boosted);
  return ticks;
};

describe('Kitchen of the future', () => {
  it('can be reached through both heroes, each of whom pays, and can be given back', () => {
    expect(validateReach()).toEqual([]);
    expect(findSkill('J04')).toMatchObject({ owner: 'joint', prerequisites: ['F14', 'D10'], large: true });
    for (const lacking of ['F14', 'D10']) expect(learn(night(branch.filter(id => id !== lacking)))).toMatchObject({ accepted: false, reason: 'skill-locked' });
    const poor = night();
    poor.growth['hero-2'].sp = 0;
    expect(learn(poor)).toMatchObject({ accepted: false, reason: 'not-enough-sp' });
    expect(poor.growth['hero-1'].sp).toBe(1);

    const state = night();
    expect(learn(state).accepted).toBe(true);
    expect([state.growth['hero-1'].sp, state.growth['hero-2'].sp]).toEqual([0, 0]);
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true, snapshot: { state: { skills: [...branch, 'J04'] } } });
    expect(dispatch(state, pause, { type: 'RESPEC_SKILL', skillId: 'J04' }).accepted).toBe(true);
    expect([state.growth['hero-1'].sp, state.growth['hero-2'].sp]).toEqual([1, 1]);
    expect(upkeepOf(state)).toBe(UPKEEP_MINOR);
  });

  it('takes a quarter off work at the stations, by hand or not, and nothing off the tables', () => {
    for (const id of ['chop', 'mix', 'assemble', 'wash']) {
      const { stationIds, work, passiveRate, boostRate } = findOperation(id)!;
      const targetId = stationIds[0]!;
      const times = (skills: string[]) => [ticksFor(night(skills), targetId, work, passiveRate), ticksFor(night(skills), targetId, work, boostRate, true)];
      expect(times([])).toEqual(id === 'wash' ? [60, 20] : [45, 23]);
      expect(times(['J04'])).toEqual(id === 'wash' ? [45, 15] : [34, 17]);
    }
    expect(ticksFor(night(['J04']), 'table-1', 300, 6)).toBe(ticksFor(night([]), 'table-1', 300, 6));
  });

  it('heats a dish sooner and leaves it ready as long', () => {
    const pan: Pan = { food: raw(), startTick: 0 };
    const times = (skills: string[]) => {
      const state = night(skills);
      const burner = burnerOf(state, 'stove');
      const heating = heatingTicksOf(pan, burner);
      let ready = 0;
      while (heatOf(pan, heating + ready, skills, burner).stage === 'ready') ready++;
      return { heating, ready };
    };
    const plain = times([]), future = times(['J04']);
    expect(future).toEqual({ heating: Math.round(plain.heating * 0.75), ready: plain.ready });
  });

  it('runs the dishwasher for less time, and a batch begun before it still loads', () => {
    const batch = (skills: string[]) => {
      const state = night(skills);
      Object.assign(state, { phase: 'service', items: ['dishwasher'] });
      state.growth['hero-1'].sp = state.growth['hero-2'].sp = 0;
      state.wares.plate = { clean: state.wares.plate.clean - 1, dirty: 1 };
      state.characters[0]!.task = { operationId: 'wash', targetId: 'sink', stage: 'working', mode: 'manual', progress: 0, boostTicks: 0, boosted: 0, dishId: null };
      expect(startDishwasher(state)).toBe(true);
      return state;
    };
    expect(batch([]).dishwasher!.remaining).toBe(120);
    expect(batch(['J04']).dishwasher!.remaining).toBe(90);
    const older = batch([]);
    older.skills = [...branch, 'J04'];
    expect(readSnapshot(createSnapshot(older, 1)).ok).toBe(true);
  });

  it('adds 95 ₴ to what every closed day costs', () => {
    const paid = (skills: string[]) => {
      const state = night(skills);
      state.phase = 'service';
      state.cashMinor = 100_000;
      closeBooks(state);
      return 100_000 - state.cashMinor;
    };
    expect(upkeepOf(night(['J04']))).toBe(UPKEEP_MINOR + 9500);
    expect(paid(['J04'])).toBe(paid([]) + 9500);
  });
  it('rewards a quick delivery, including staff food, but not a late one or a kitchen without the skill', () => {
    for (const [skill, elapsed, staff, expected] of [[true, FUTURE_TIP.ticks, false, FUTURE_TIP.minor], [true, FUTURE_TIP.ticks, true, FUTURE_TIP.minor], [true, FUTURE_TIP.ticks + 1, false, 0], [false, 0, false, 0]] as const) {
      const state = awaitEggs(createGameState(1));
      state.skills = skill ? ['J04'] : [];
      state.tick = elapsed;
      state.characters[1]!.carrying = { ...plated(), ...(staff ? { byStaff: true as const } : {}) };
      serveAtTable(state, state.characters[1]!, 'table-1');
      expect(state.orders[0]!.tipMinor ?? 0).toBe(expected);
    }
  });
});
