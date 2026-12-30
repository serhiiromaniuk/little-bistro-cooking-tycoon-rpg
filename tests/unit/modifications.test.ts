import { describe, expect, it } from 'vitest';
import { findDish } from '../../src/content/dishes.ts';
import { faults } from '../../src/content/breakdowns.ts';
import { modifications, type Modification, type ModStation } from '../../src/content/modifications.ts';
import { findOperation } from '../../src/content/operations.ts';
import { dispatch, type Command } from '../../src/core/commands.ts';
import { createPauseController } from '../../src/core/pause.ts';
import { createGameState, type GameState } from '../../src/core/state.ts';
import { breakdownOf, handWorkRate } from '../../src/core/breakdowns.ts';
import { burnerOf, heatingTicksOf, heatOf, stoveRejection, stoveSign, useStove, WARNING_TICKS } from '../../src/core/heat.ts';
import { advanceStaff } from '../../src/core/staff.ts';
import { advanceTasks, stroke } from '../../src/core/tasks.ts';
import { advanceDishwasher, loadDishwasher } from '../../src/core/wares.ts';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot.ts';
import { SLOW_PERCENT, type Breakdown } from '../../src/core/breakdowns.ts';
import { dishwasherBatch, fit, fixHolds, fixRejection, heatTimes, modificationRejection, statPercent, temporaryFixOf, unfit, workTicks, type Fitted } from '../../src/core/modifications.ts';
import { workOf } from '../../src/core/tasks.ts';
import { contentTexts, validateModifications, validateNames } from '../../scripts/validate-content.ts';

const times = (fitted: Fitted, station: ModStation, operationId: string) => {
  const { work, passiveRate, boostRate } = findOperation(operationId)!;
  return { hand: workTicks(fitted, station, work, boostRate, true), left: workTicks(fitted, station, work, passiveRate, false) };
};

describe('station modifications (D09)', () => {
  it.each([
    ['pendulum-knife', 'cutting-board', 'chop', { hand: 23, left: 45 }, { hand: 16, left: 68 }],
    ['pedal-belt', 'counter', 'assemble', { hand: 23, left: 45 }, { hand: 32, left: 32 }],
    ['pedal-belt', 'counter', 'mix', { hand: 23, left: 45 }, { hand: 32, left: 32 }],
    ['drill-brush', 'sink', 'wash', { hand: 20, left: 60 }, { hand: 12, left: 84 }],
  ] as const)('%s changes the work time of the %s (%s)', (id, station, operationId, without, withIt) => {
    expect(times({}, station, operationId)).toEqual(without);
    expect(times(fit({}, station, id), station, operationId)).toEqual(withIt);
    // With the pedal belt the two speeds coincide.
    expect(withIt.hand).toBeLessThanOrEqual(withIt.left);
  });

  it.each(['stove', 'stove2'] as const)('changes the heat window of the %s only', slot => {
    const soup = findDish('soup')!;
    const other = slot === 'stove' ? 'stove2' : 'stove';
    expect(heatTimes(soup, {}, slot)).toEqual({ heatingTicks: 300, readyTicks: 200, overcookingTicks: 200 });
    const turbo = fit({}, slot, 'turbo-burner');
    expect(heatTimes(soup, turbo, slot)).toEqual({ heatingTicks: 210, readyTicks: 120, overcookingTicks: 120 });
    expect(heatTimes(soup, turbo, other)).toEqual(heatTimes(soup, {}, other));
    // One per station: the next one takes its place.
    const spreader = fit(turbo, slot, 'flame-spreader');
    expect(heatTimes(soup, spreader, slot)).toEqual({ heatingTicks: 390, readyTicks: 320, overcookingTicks: 320 });
    expect(unfit(spreader, slot)).toEqual({});
    expect(heatTimes(findDish('salad')!, spreader, slot)).toEqual({ heatingTicks: 0, readyTicks: 0, overcookingTicks: 0 });
  });

  it('makes the dishwasher batch bigger and longer', () => {
    expect(dishwasherBatch({})).toEqual({ load: 6, ticks: 120 });
    expect(dishwasherBatch(fit({}, 'dishwasher', 'double-rack'))).toEqual({ load: 8, ticks: 168 });
  });

  it('adds to a breakdown and the knife without leaving the limits', () => {
    const slow = SLOW_PERCENT - 100;
    expect(statPercent(fit({}, 'cutting-board', 'pendulum-knife'), 'cutting-board', 'hand', slow)).toBe(120);
    expect(statPercent(fit({}, 'cutting-board', 'pendulum-knife'), 'cutting-board', 'left', 80)).toBe(200);
    expect(statPercent({}, 'sink', 'left', -90)).toBe(50);
    expect(heatTimes(findDish('soup')!, fit({}, 'stove', 'turbo-burner'), 'stove', slow).heatingTicks).toBe(360);
    const { work, boostRate } = findOperation('chop')!;
    expect(workTicks(fit({}, 'cutting-board', 'pendulum-knife'), 'cutting-board', workOf('chop', ['pro-knife']), boostRate, true)).toBeGreaterThanOrEqual(work / boostRate / 2);
  });

  it('is bought at night with D09, for equipment that is there', () => {
    const state = { phase: 'night' as const, skills: ['D09'], items: [] as string[], cashMinor: 100_000 };
    expect(modificationRejection(state, {}, 'stove', 'turbo-burner')).toBeNull();
    expect(modificationRejection({ ...state, phase: 'service' }, {}, 'stove', 'turbo-burner')).toBe('wrong-phase');
    expect(modificationRejection({ ...state, skills: [] }, {}, 'stove', 'turbo-burner')).toBe('skill-locked');
    expect(modificationRejection(state, {}, 'stove', 'nothing')).toBe('unknown-modification');
    expect(modificationRejection(state, {}, 'sink', 'turbo-burner')).toBe('wrong-station');
    expect(modificationRejection(state, {}, 'stove2', 'turbo-burner')).toBe('not-owned');
    expect(modificationRejection(state, { stove: 'turbo-burner' }, 'stove', 'turbo-burner')).toBe('already-fitted');
    expect(modificationRejection({ ...state, cashMinor: 0 }, {}, 'stove', 'turbo-burner')).toBe('not-enough-money');
  });

  it('passes content validation, which catches bad IDs, stations and limits', () => {
    expect(validateModifications(modifications)).toEqual([]);
    expect(validateNames(contentTexts().filter(([owner]) => modifications.some(({ id }) => id === owner)))).toEqual([]);
    const [turbo, ...rest] = modifications as [Modification, ...Modification[]];
    const broken = (change: Partial<Modification>) => validateModifications([{ ...turbo, ...change }, ...rest]).join();
    expect(broken({ id: rest[0]!.id })).toContain('duplicate ID');
    expect(broken({ stations: ['entrance' as ModStation] })).toContain('unknown station');
    expect(broken({ stations: ['sink'] })).toContain('has no heating');
    expect(broken({ gain: { ...turbo.gain, percent: 40 } })).toContain('out of limits');
    expect(broken({ cost: { ...turbo.cost, stat: 'window', percent: 210 } })).toContain('out of limits');
    expect(broken({ gain: { ...turbo.gain, percent: 120 } })).toContain('no gain');
    expect(broken({ cost: { ...turbo.cost, percent: 120 } })).toContain('no cost');
  });
});

describe('temporary fix (D10)', () => {
  const breakdown: Breakdown = { fault: faults[0]!, repairMinor: 30_000, mode: 'slow', stillWorks: '' };
  const state = { phase: 'service' as const, skills: ['D10'], cashMinor: 100_000, tick: 5_000 };

  it('costs a quarter of the repair in whole tens and holds two game hours', () => {
    expect(temporaryFixOf(breakdown)).toEqual({ costMinor: 8_000, holdTicks: 2400 });
    for (const { repairMinor } of faults) {
      for (const price of [repairMinor.from, repairMinor.to]) {
        const { costMinor } = temporaryFixOf({ repairMinor: price });
        expect(costMinor % 1_000).toBe(0);
        expect(costMinor).toBeGreaterThan(0);
        expect(costMinor).toBeLessThan(price / 2);
      }
    }
    expect(fixHolds(null, 0)).toBe(false);
    expect(fixHolds(100, 2499)).toBe(true);
    expect(fixHolds(100, 2500)).toBe(false);
  });

  it('can be bought again only once it wears off', () => {
    expect(fixRejection(state, breakdown, null)).toBeNull();
    expect(fixRejection(state, breakdown, 4_000)).toBe('already-fixed');
    expect(fixRejection(state, breakdown, 2_600)).toBeNull();
    expect(fixRejection(state, null, null)).toBe('no-fault');
    expect(fixRejection({ ...state, phase: 'night' }, breakdown, null)).toBe('wrong-phase');
    expect(fixRejection({ ...state, skills: [] }, breakdown, null)).toBe('skill-locked');
    expect(fixRejection({ ...state, cashMinor: 7_999 }, breakdown, null)).toBe('not-enough-money');
  });
});

/** A night on which D09 is learned and everything it can be screwed onto is owned. */
function workshop(seed = 1): GameState {
  const state = createGameState(seed);
  Object.assign(state, { day: 8, phase: 'night', skills: ['D09', 'F05', 'F14'], items: ['dishwasher', 'second-burner'], cashMinor: 500_000, ledger: { openingMinor: 500_000, entries: [] } });
  return state;
}
const send = (state: GameState, command: Command) => dispatch(state, createPauseController(), command);
const fitting = (state: GameState, station: ModStation, id: string | null) => send(state, { type: 'FIT_STATION', station, id });
const restored = (state: GameState) => {
  const read = readSnapshot(createSnapshot(state, 1));
  if (!read.ok) throw new Error('the save was refused');
  return read.snapshot.state;
};
/** A seed whose Day 8 breaks this thing. */
const broken = (id: ModStation) => Array.from({ length: 2000 }, (_, seed) => seed)
  .find(seed => breakdownOf(seed, 8, ['second-burner', 'dishwasher'])?.fault.id === id)!;

describe('fitting at night', () => {
  const pairs = modifications.flatMap(part => part.stations.map(station => [part.id, station, part.priceMinor] as const));

  it.each(pairs)('fits %s to the %s, keeps it in the save and takes it off', (id, station, priceMinor) => {
    const state = workshop();
    expect(fitting(state, station, id).accepted).toBe(true);
    expect(state.fitted).toEqual({ [station]: id });
    expect(state.cashMinor).toBe(500_000 - priceMinor);
    expect(restored(state).fitted).toEqual(state.fitted);
    expect(fitting(state, station, id)).toMatchObject({ accepted: false, reason: 'already-fitted' });
    expect(fitting(state, station, null).accepted).toBe(true);
    expect(state.fitted).toEqual({});
    expect(state.cashMinor).toBe(500_000 - priceMinor);
    expect(fitting(state, station, null)).toMatchObject({ accepted: false, reason: 'not-fitted' });
  });

  it('keeps every station fitted at once, and a replacement is paid anew', () => {
    const state = workshop();
    const all = [['stove', 'turbo-burner'], ['stove2', 'flame-spreader'], ['cutting-board', 'pendulum-knife'], ['counter', 'pedal-belt'], ['sink', 'drill-brush'], ['dishwasher', 'double-rack']] as const;
    for (const [station, id] of all) expect(fitting(state, station, id).accepted).toBe(true);
    expect(restored(state).fitted).toEqual(Object.fromEntries(all));
    const cash = state.cashMinor;
    expect(fitting(state, 'stove', 'flame-spreader').accepted).toBe(true);
    expect(state.fitted.stove).toBe('flame-spreader');
    expect(state.cashMinor).toBe(cash - 35_000);
  });

  it('keeps a fitted burner from being sold and leaves a pan alone', () => {
    const state = workshop();
    fitting(state, 'stove2', 'turbo-burner');
    expect(send(state, { type: 'SELL_ITEM', itemId: 'second-burner' })).toMatchObject({ accepted: false, reason: 'fitted' });
    fitting(state, 'stove2', null);
    state.stations.stove = { food: { dishId: 'tea', stepsDone: 1, boosted: 0, worked: 0, doneness: null, platedTick: null, costMinor: 0 }, startTick: 0 };
    expect(fitting(state, 'stove', 'turbo-burner')).toMatchObject({ accepted: false, reason: 'item-busy' });
    expect(fitting(state, 'stove2', 'turbo-burner').accepted).toBe(true);
    state.stations.stove = null;
    expect(fitting(state, 'stove2', null).accepted).toBe(true);
    expect(send(state, { type: 'SELL_ITEM', itemId: 'second-burner' }).accepted).toBe(true);
    expect(fitting(state, 'stove2', 'turbo-burner')).toMatchObject({ accepted: false, reason: 'not-owned' });
  });

  it('refuses a save with a fitting that cannot be', () => {
    const refused = (change: (state: GameState) => void) => {
      const state = workshop();
      change(state);
      return !readSnapshot(createSnapshot(state, 1)).ok;
    };
    expect(refused(state => { state.fitted = { sink: 'turbo-burner' }; })).toBe(true);
    expect(refused(state => { state.fitted = { sink: 'nothing' }; })).toBe(true);
    expect(refused(state => { state.fitted = { pass: 'drill-brush' } as GameState['fitted']; })).toBe(true);
    expect(refused(state => { state.fitted = { sink: 'drill-brush' }; state.skills = ['F05', 'F14']; })).toBe(true);
    expect(refused(state => { state.fitted = { stove2: 'turbo-burner' }; state.items = ['dishwasher']; })).toBe(true);
    expect(refused(state => { state.fitted = { dishwasher: 'double-rack' }; state.items = ['second-burner']; })).toBe(true);
    // Without the rack a batch is no bigger than six.
    expect(refused(state => { state.dishwasher = { plate: 6, cup: 2, remaining: 120 }; })).toBe(true);
  });
});

describe('dishwasher rack in play', () => {
  it('changes the batch, holds the machine while it runs and blocks its sale', () => {
    const state = workshop();
    expect(fitting(state, 'dishwasher', 'double-rack').accepted).toBe(true);
    expect(send(state, { type: 'SELL_ITEM', itemId: 'dishwasher' })).toMatchObject({ accepted: false, reason: 'fitted' });
    state.wares.plate = { clean: 0, dirty: 6 };
    state.wares.cup = { clean: 0, dirty: 2 };
    expect(loadDishwasher(state)).toBe(true);
    expect(state.dishwasher).toEqual({ plate: 6, cup: 2, remaining: 168 });
    expect(restored(state).dishwasher).toEqual(state.dishwasher);
    expect(fitting(state, 'dishwasher', null)).toMatchObject({ accepted: false, reason: 'item-busy' });
    for (let i = 0; i < 167; i++) advanceDishwasher(state);
    expect(state.dishwasher?.remaining).toBe(1);
    advanceDishwasher(state);
    expect(state.dishwasher?.remaining).toBe(0);
    // Washed, the batch holds nothing up: it moves to the drainer.
    expect(fitting(state, 'dishwasher', null).accepted).toBe(true);
    expect([state.dishwasher, state.drainer]).toEqual([null, { plate: 6, cup: 2 }]);
  });
});

describe('fitted stations at work', () => {
  const stations = { chop: 'cutting-board', assemble: 'counter', mix: 'counter', wash: 'sink' } as const;
  const parts = { chop: 'pendulum-knife', assemble: 'pedal-belt', mix: 'pedal-belt', wash: 'drill-brush' } as const;

  /** Units done in 20 ticks, the first stroke falling after ten of them. */
  function mixedWork(seed: number, operationId: keyof typeof stations, fitted: boolean) {
    const state = workshop(seed);
    const targetId = stations[operationId];
    Object.assign(state, { phase: 'service', fitted: fitted ? { [targetId]: parts[operationId] } : {} });
    const hero = state.characters[0]!;
    hero.task = { operationId, targetId, stage: 'working', mode: 'manual', progress: 0, boostTicks: 0, boosted: 0, dishId: null };
    for (state.tick = 0; state.tick < 20; state.tick++) {
      if (state.tick === 10) stroke(hero, state);
      advanceTasks(state);
    }
    return { progress: hero.task!.progress, boosted: hero.task!.boosted };
  }

  // A seed whose Day 8 breaks nothing in the kitchen's hand work.
  const sound = broken('dishwasher');

  it.each([
    // Passive ticks at the «without» share, the boosted six at the «under» one.
    ['chop', { progress: 104, boosted: 48 }, { progress: 106, boosted: 69 }],
    ['assemble', { progress: 104, boosted: 48 }, { progress: 114, boosted: 34 }],
    ['mix', { progress: 104, boosted: 48 }, { progress: 114, boosted: 34 }],
    // A stroke on the sink lasts five ticks.
    ['wash', { progress: 90, boosted: 45 }, { progress: 107, boosted: 75 }],
  ] as const)('mixes hand and passive work on %s', (operationId, plain, fitted) => {
    const close = (got: { progress: number; boosted: number }, want: typeof got) => {
      // Fractions of a unit fall on whole ticks, so a total may be one short.
      expect(Math.abs(got.progress - want.progress)).toBeLessThanOrEqual(1);
      expect(Math.abs(got.boosted - want.boosted)).toBeLessThanOrEqual(1);
    };
    close(mixedWork(sound, operationId, false), plain);
    close(mixedWork(sound, operationId, true), fitted);
  });

  it.each(['chop', 'assemble', 'wash'] as const)('adds the fitting to a broken station on %s', operationId => {
    const targetId = stations[operationId];
    const state = workshop(broken(targetId));
    state.fitted = { [targetId]: parts[operationId] };
    const { passiveRate, boostRate } = findOperation(operationId)!;
    for (const [rate, boosted] of [[passiveRate, false], [boostRate, true]] as const) {
      const percent = statPercent(state.fitted, targetId, boosted ? 'hand' : 'left', SLOW_PERCENT - 100);
      let done = 0;
      for (state.tick = 0; state.tick < 100; state.tick++) done += handWorkRate(state, targetId, rate, boosted);
      expect(done).toBe(Math.floor(100 * rate * 100 / percent));
    }
  });

  it('gives hired staff the share without a stroke', () => {
    const state = workshop(sound);
    Object.assign(state, { phase: 'service', fitted: { sink: 'drill-brush' }, skills: ['D09', 'D11', 'F05', 'F14'], items: [] });
    state.wares.plate = { clean: 0, dirty: 6 };
    state.staff = [{ id: 'assistant-1', works: true, xp: 0, level: 1, jobs: ['chop', 'wash'], cell: { x: 1, y: 2 }, walk: null, task: { operationId: 'wash', targetId: 'sink', stage: 'working', progress: 0 }, carrying: null }];
    for (state.tick = 0; state.tick < 28; state.tick++) advanceStaff(state);
    // 3 units a tick at 140% of the time.
    expect(state.staff[0]!.task!.progress).toBe(60);
  });
});

describe('heat windows of a fitted burner', () => {
  const soup = { dishId: 'soup', stepsDone: 2, boosted: 0, worked: 210, doneness: null, platedTick: null, costMinor: 0 };
  const pan = { food: soup, startTick: 0 };

  it.each(['stove', 'stove2'] as const)('moves every edge of the %s', slot => {
    for (const [id, ready, over, burnt] of [['turbo-burner', 210, 330, 450], ['flame-spreader', 390, 710, 1030]] as const) {
      const burner = { slot, fitted: fit({}, slot, id), slowUntil: 0 };
      const stage = (tick: number) => heatOf(pan, tick, [], burner).stage;
      expect([stage(ready - 1), stage(ready)]).toEqual(['heating', 'ready']);
      expect([stage(over - 1), stage(over)]).toEqual(['ready', 'overcooking']);
      expect([stage(burnt - 1), stage(burnt)]).toEqual(['overcooking', 'burnt']);
      expect(stoveSign(pan, ready - WARNING_TICKS, ['F04'], burner)).toBe('soon');
      // The skills add their share of the dish's own window, not of the fitted one.
      expect(heatOf(pan, over + 49, ['F03', 'F04'], burner).stage).toBe('ready');
      expect(heatOf(pan, over + 50, ['F03', 'F04'], burner).stage).toBe('overcooking');
    }
  });

  it('adds to a weak stove, and keeps the heat a pan had before the repair', () => {
    const state = workshop(broken('stove'));
    state.fitted = { stove: 'turbo-burner' };
    // With the second burner a broken stove is out; without it, it heats weakly.
    state.items = ['dishwasher'];
    // 70% of the time, and 50 more for the fault.
    expect(heatingTicksOf(pan, burnerOf(state, 'stove'))).toBe(360);
    state.repairTick = 180;
    // Half done when repaired; the other half takes 105 ticks.
    expect(heatingTicksOf(pan, burnerOf(state, 'stove'))).toBe(285);
    // The other burner is not fitted and not broken.
    expect(heatingTicksOf(pan, burnerOf(state, 'stove2'))).toBe(300);
  });

  it('is what Lev takes off the stove', () => {
    const state = workshop(broken('sink'));
    Object.assign(state, { phase: 'service', fitted: { stove: 'turbo-burner' }, tick: 330 });
    state.stations.stove = { ...pan };
    useStove(state, state.characters[0]!);
    expect(state.characters[0]!.carrying!.doneness).toBe(100);
    state.fitted = {};
    state.stations.stove = { ...pan };
    state.characters[0]!.carrying = null;
    expect(stoveRejection(state, state.characters[0]!)).toBeNull();
    state.tick = 299;
    expect(stoveRejection(state, state.characters[0]!)).toBe('not-ready');
  });
});
