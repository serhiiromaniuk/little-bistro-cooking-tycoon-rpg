// The split of work between the heroes (TR §3.3 «T19 roles», GDD §2 LOCK).
import { describe, expect, it } from 'vitest';
import { startLayout } from '../../src/content/layout';
import { operations } from '../../src/content/operations';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { useTarget } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { awaitEggs, pan, plated, takeWares, wantDish } from './waiting';

const pause = createPauseController();
const both: HeroId[] = ['hero-1', 'hero-2'];
const heroOf = (state: GameState, id: HeroId) => state.characters.find(hero => hero.id === id)!;

/** Something to do nearly everywhere: an order, food ready in the pan and on the pass, a dirty table and dirty wares. */
function busyRoom(): GameState {
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { phase: 'service', tick: 200, items: ['chalkboard'] });
  state.stations.stove = pan(0, 'tea');
  state.pass = [plated()];
  state.tableWares['table-2'] = 'plate';
  state.wares.plate = { clean: 3, dirty: 2 };
  return takeWares(Object.assign(state, { wares: { plate: { clean: 5, dirty: 1 }, cup: { clean: 2, dirty: 0 } } }));
}

describe('the other hero\'s work', () => {
  it.each([
    ['hero-1', ['table-1', 'table-2', 'entrance', 'cash-desk']],
    ['hero-2', ['dry-shelf', 'fridge', 'cutting-board', 'stove', 'sink', 'drainer', 'counter', 'tea-corner', 'shelf']],
  ] as const)('is refused to %s by walk, task and use, changing nothing', (characterId, foreign) => {
    const state = busyRoom();
    const before = structuredClone(state);
    const refused = { accepted: false, reason: 'other-hero', changed: false, events: [] };
    let tasks = 0;
    for (const targetId of foreign) {
      expect(dispatch(state, pause, { type: 'WALK', characterId, targetId }), targetId).toEqual(refused);
      for (const { id: operationId, stationIds } of operations) {
        if (!stationIds.includes(targetId)) continue;
        tasks += 1;
        expect(dispatch(state, pause, { type: 'ASSIGN_TASK', characterId, operationId, targetId }), operationId).toEqual(refused);
      }
      expect(useTarget(state, heroOf(state, characterId), targetId), targetId)
        .toEqual([{ type: 'ACTION_SKIPPED', characterId, targetId, reason: 'other-hero' }]);
    }
    expect(tasks).toBeGreaterThan(0);
    expect(state).toStrictEqual(before);
    // Every other entry is this hero's, the pass and the rack among them.
    for (const { id: targetId } of startLayout.entries.filter(({ id }) => id !== 'stove2' && !(foreign as readonly string[]).includes(id))) {
      expect(dispatch(structuredClone(before), pause, { type: 'WALK', characterId, targetId }), targetId).not.toMatchObject({ reason: 'other-hero' });
    }
  });
});

/**
 * Lets these heroes try everything there is: each idle one gives the next order of the list the core
 * takes, round and round, short of throwing food away or refusing the guest.
 */
function tryEverything(team: HeroId[]) {
  const state = createGameState(1);
  state.phase = 'service';
  state.guests = [{ id: 'g1-2', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 2700,
    phase: 'ordering', sinceTick: 0, quality: null, ware: null, tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0 }];
  // Tea does not burn, so no order of trying can spoil it.
  wantDish(state, state.guests[0]!, 'tea');
  const orders = (characterId: HeroId): Command[] => [
    ...startLayout.entries.map(({ id }): Command => ({ type: 'WALK', characterId, targetId: id })),
    ...operations.flatMap(({ id, stationIds }) => stationIds.map((targetId): Command => ({ type: 'ASSIGN_TASK', characterId, operationId: id, targetId }))),
  ];
  const next: Record<HeroId, number> = { 'hero-1': 0, 'hero-2': 0 };
  const happened = new Set<string>();
  const seen = (events: readonly (DomainEvent | StepEvent)[]) => { for (const event of events) happened.add(event.type); };
  for (let tick = 0; tick < 5000 && !happened.has('ORDER_PAID'); tick++) {
    for (const guest of state.guests) guest.patience = 2700;
    for (const id of team) {
      const hero = heroOf(state, id), list = orders(id);
      if (hero.walk || hero.task) continue;
      for (let tried = 0; tried < list.length && !hero.walk && !hero.task; tried++) {
        const result = dispatch(state, pause, list[next[id]++ % list.length]!);
        seen(result.events);
      }
    }
    const events: StepEvent[] = [];
    step(state, pause, events);
    seen(events);
  }
  return { state, happened };
}

describe('one order from the table to payment', () => {
  it('is beyond the father alone, who cannot even take it', () => {
    const { state, happened } = tryEverything(['hero-1']);
    expect(happened.has('ORDER_TAKEN')).toBe(false);
    expect(state.orders).toEqual([]);
    expect(state.cashMinor).toBe(90_000);
  });

  it('is beyond the daughter alone, who takes it and cannot cook it', () => {
    const { state, happened } = tryEverything(['hero-2']);
    expect(happened.has('ORDER_TAKEN')).toBe(true);
    expect(happened.has('DISH_LOADED')).toBe(false);
    expect(state.orders).toHaveLength(1);
    expect(state.cashMinor).toBe(90_000);
  });

  it('is done by the two of them, the food crossing at the pass', () => {
    const { state, happened } = tryEverything(both);
    for (const type of ['ORDER_TAKEN', 'DISH_LOADED', 'DISH_PLATED', 'FOOD_PASSED', 'FOOD_PICKED', 'FOOD_SERVED', 'ORDER_PAID']) {
      expect(happened, type).toContain(type);
    }
    expect(state.cashMinor).toBe(93_000);
  });
});
