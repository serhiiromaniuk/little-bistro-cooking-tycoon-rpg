import { describe, expect, it } from 'vitest';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type DomainEvent } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type HeroId } from '../../src/core/state';
import { heatOf } from '../../src/core/heat';
import { nextStep } from '../../src/core/recipes';
import { uncoveredOrders } from '../../src/core/orders';

function play(seed: number, player: boolean) {
  const state = createGameState(seed);
  const pause = createPauseController();
  const events: (StepEvent | DomainEvent)[] = [];
  const send = (hero: HeroId, targetId: string) => {
    const result = dispatch(state, pause, { type: 'WALK', characterId: hero, targetId });
    events.push(...result.events);
  };
  const task = (hero: HeroId, operationId: string, targetId: string) => {
    const result = dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: hero, operationId, targetId });
    events.push(...result.events);
  };
  while (true) {
    if (player && state.phase === 'service') {
      const cook = state.characters[0]!;
      const server = state.characters[1]!;
      if (!server.walk && !server.task) {
        const guest = state.guests.find(g => g.phase === 'paying');
        const ordering = state.guests.find(g => g.phase === 'ordering');
        const serving = state.guests.find(g => g.phase === 'waiting-food' && state.orders.some(o => o.guestId === g.id && o.dishId === server.carrying?.dishId));
        const dirtyTable = Object.keys(state.tableWares).find(id => state.tableWares[id]);
        if (guest) send(server.id, 'cash-desk');
        else if (serving) send(server.id, serving.tableId!);
        else if (ordering) send(server.id, ordering.tableId!);
        else if (!server.carrying && state.pass.length) send(server.id, 'pass');
        else if (dirtyTable) task(server.id, 'clear', dirtyTable);
      }
      if (!cook.walk && !cook.task) {
        const food = cook.carrying;
        const pan = state.stations.stove;
        if (food && nextStep(food) === null) send(cook.id, 'pass');
        else if (food && nextStep(food) === 'heat' && !pan) send(cook.id, 'stove');
        else if (food && nextStep(food) === 'plate') {
          const ware = food.dishId === 'tea' ? 'cup' : 'plate';
          if (state.wares[ware].clean) task(cook.id, 'assemble', 'counter');
          else if (state.wares[ware].dirty) task(cook.id, 'wash', 'sink');
        } else if (!food && pan && heatOf(pan, state.tick).stage !== 'heating') send(cook.id, 'stove');
        else if (!food && !pan && uncoveredOrders(state).length) {
          const order = uncoveredOrders(state)[0]!;
          if (order.dishId === 'toast') task(cook.id, 'assemble', 'counter');
          else send(cook.id, 'stove');
        } else if (!food && !pan && (state.wares.plate.dirty || state.wares.cup.dirty)) task(cook.id, 'wash', 'sink');
      }
    }
    const tickEvents: StepEvent[] = [];
    if (!step(state, pause, tickEvents)) break;
    events.push(...tickEvents);
  }
  return { state, events };
}

describe('a whole seeded Day 1', () => {
  it('serves at least six guests and accounts for every payment over 20 seeds', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { state, events } = play(seed, true);
      const paid = events.filter(e => e.type === 'ORDER_PAID');
      expect(paid.length, `seed ${seed}`).toBeGreaterThanOrEqual(6);
      expect(state.cashMinor, `seed ${seed}`).toBe(90_000 + paid.reduce((sum, e) => sum + e.priceMinor, 0));
      expect(events.filter(e => e.type === 'GUEST_ARRIVED'), `seed ${seed}`).toHaveLength(8);
    }
  });
  it('leaves no guest or reserved table at the end without a player', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { state } = play(seed, false);
      expect(state.arrivals, `seed ${seed}`).toHaveLength(0);
      expect(state.guests, `seed ${seed}`).toHaveLength(0);
      expect(Object.values(state.tableWares).every(ware => ware === null)).toBe(true);
    }
  });
});
