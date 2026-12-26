import { describe, expect, it } from 'vitest';
import { findDish } from '../../src/content/dishes.ts';
import { faults } from '../../src/content/breakdowns.ts';
import { modifications, type Modification, type ModStation } from '../../src/content/modifications.ts';
import { findOperation } from '../../src/content/operations.ts';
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
    ['pendulum-knife', 'cutting-board', 'chop', { hand: 30, left: 80 }, { hand: 21, left: 120 }],
    ['pedal-belt', 'counter', 'assemble', { hand: 30, left: 70 }, { hand: 42, left: 49 }],
    ['pedal-belt', 'counter', 'mix', { hand: 30, left: 70 }, { hand: 42, left: 49 }],
    ['drill-brush', 'sink', 'wash', { hand: 20, left: 60 }, { hand: 12, left: 84 }],
  ] as const)('%s changes the work time of the %s (%s)', (id, station, operationId, without, withIt) => {
    expect(times({}, station, operationId)).toEqual(without);
    expect(times(fit({}, station, id), station, operationId)).toEqual(withIt);
    // A stroke still helps.
    expect(withIt.hand).toBeLessThan(withIt.left);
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
    expect(dishwasherBatch(fit({}, 'dishwasher', 'double-rack'))).toEqual({ load: 9, ticks: 168 });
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

describe('dishwasher fitting in play', () => {
  it('charges, persists, changes the batch, blocks changes while running, and can be removed', async () => {
    const { createGameState } = await import('../../src/core/state.ts');
    const { dispatch } = await import('../../src/core/commands.ts');
    const { createPauseController } = await import('../../src/core/pause.ts');
    const { loadDishwasher, advanceDishwasher } = await import('../../src/core/wares.ts');
    const { createSnapshot, readSnapshot } = await import('../../src/platform/snapshot.ts');
    const state = createGameState(1);
    Object.assign(state, { day: 8, phase: 'night', skills: ['D09', 'F05', 'F14'], items: ['dishwasher'], cashMinor: 100_000, ledger: { openingMinor: 100_000, entries: [] } });
    const send = (id: string | null) => dispatch(state, createPauseController(), { type: 'FIT_DISHWASHER', id });
    expect(send('double-rack').accepted).toBe(true);
    expect(state.cashMinor).toBe(60_000);
    expect(send('double-rack')).toMatchObject({ accepted: false, reason: 'already-fitted' });
    expect(dispatch(state, createPauseController(), { type: 'SELL_ITEM', itemId: 'dishwasher' })).toMatchObject({ accepted: false, reason: 'item-busy' });
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
    state.wares.plate = { clean: 0, dirty: 6 }; state.wares.cup = { clean: 0, dirty: 2 };
    expect(loadDishwasher(state)).toBe(true);
    expect(state.dishwasher).toEqual({ plate: 6, cup: 2, remaining: 168 });
    expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
    expect(send(null)).toMatchObject({ accepted: false, reason: 'item-busy' });
    for (let i = 0; i < 167; i++) advanceDishwasher(state);
    expect(state.dishwasher?.remaining).toBe(1);
    advanceDishwasher(state);
    expect(state.wares.plate.clean + state.wares.cup.clean).toBe(8);
    expect(send(null).accepted).toBe(true);
    expect(send('double-rack').accepted).toBe(true);
    expect(state.cashMinor).toBe(20_000);
    const corrupt = createSnapshot(state, 1); corrupt.state.skills = ['F05', 'F14'];
    expect(readSnapshot(corrupt).ok).toBe(false);
  });
});
