// Every score here is worked out by hand from the weights of GDD §7.
//   student: quality 20, speed 15, hospitality 10, atmosphere 10, price 35, reliability 10
//   grandma: quality 30, speed 5, hospitality 30, atmosphere 15, price 10, reliability 10
// On Day 1 a student waits 2970 ticks and a grandma 3960.
import { items } from '../../src/content/items';
import { describe, expect, it } from 'vitest';
import { beginClosing, lastCall } from '../../src/core/day';
import { dispatch } from '../../src/core/commands';
import { advanceGuests, type Guest, type GuestEvent } from '../../src/core/guests';
import { useTarget } from '../../src/core/orders';
import { createPauseController } from '../../src/core/pause';
import { atmosphereOf, reputationAfter } from '../../src/core/reviews';
import { createGameState, type GameState } from '../../src/core/state';
import { startLayout } from '../../src/content/layout';

const { seats, desk, queue } = startLayout.guestCells;

function guest(phase: Guest['phase'], patience: number, over: Partial<Guest> = {}): Guest {
  const tableId = ['to-table', 'ordering', 'waiting-food', 'eating'].includes(phase) ? 'table-1' : null;
  const cell = phase === 'queue' ? queue[0]! : phase === 'paying' ? desk : seats['table-1']!;
  return { id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience,
    phase, sinceTick: 0, quality: null, ware: null, tableId, cell: { ...cell }, path: [], stepTicks: 0, ...over };
}

function house(...guests: Guest[]): GameState {
  const state = createGameState(1);
  state.phase = 'service';
  state.guests = guests;
  for (const one of guests) {
    if (['waiting-food', 'eating', 'to-desk', 'paying'].includes(one.phase)) {
      state.orders.push({ id: one.id, guestId: one.id, dishId: 'fried-eggs', priceMinor: 7000 });
    }
  }
  return state;
}

function pay(state: GameState) {
  useTarget(state, state.characters[1]!, 'cash-desk');
}

describe('decorations', () => {
  // The student of the first test below weighs atmosphere 10 of 100: 7840 at 50 atmosphere.
  it.each([
    [[], 50, 78], [['plant'], 55, 79], [['lamp'], 58, 79], [['record-player'], 62, 80],
    [['plant', 'lamp', 'record-player'], 75, 81], [['chalkboard', 'comfy-chairs', 'pro-knife'], 50, 78],
  ])('with %j judge the room %i and the visit %i', (owned, atmosphere, score) => {
    const state = house(guest('paying', 891, { quality: 90 }));
    state.items = owned;
    pay(state);
    expect(state.reviews).toMatchObject([{ scores: { atmosphere }, score }]);
  });

  it('change no score bought after the guest has judged, and never raise the room above 100', () => {
    const state = house(guest('paying', 891, { quality: 90 }));
    pay(state);
    state.items = ['plant'];
    expect(state.reviews[0]!.scores.atmosphere).toBe(50);
    expect(atmosphereOf(items.map(({ id }) => id))).toBe(100);
  });
});

describe('the review of each way of leaving', () => {
  it('judges all six factors of a guest who paid', () => {
    const state = house(guest('paying', 891, { quality: 90 }));
    pay(state);
    // 20*90 + 15*60 + 10*70 + 10*50 + 35*84 + 10*100 = 7840
    expect(state.reviews).toEqual([{ guestId: 'g1-1', type: 'student',
      scores: { quality: 90, speed: 60, hospitality: 70, atmosphere: 50, price: 84, reliability: 100 }, score: 78 }]);
  });

  it('counts the greeting and the substitution, and weighs them as the type does', () => {
    const state = house(guest('paying', 990, { type: 'grandma', quality: 79, greeted: true, warned: false, substituted: true }));
    pay(state);
    // 30*79 + 5*50 + 30*85 + 15*50 + 10*80 + 10*40 = 7120
    expect(state.reviews).toMatchObject([{ scores: { quality: 79, speed: 50, hospitality: 85, atmosphere: 50, price: 80, reliability: 40 }, score: 71 }]);
  });

  //   office: 15, 40, 10, 5, 15, 15 · couple: 20, 10, 20, 35, 5, 10 · gourmet: 50, 5, 15, 15, 5, 10
  // Past the learning days they wait 1540, 2420 and 2200 ticks; 30% of it left is a speed of 60.
  it.each([['office', 462, 75], ['couple', 726, 70], ['gourmet', 660, 80]] as const)('weighs the visit of the %s guest their own way', (type, patience, score) => {
    const state = house(guest('paying', patience, { type, quality: 90 }));
    state.day = 4;
    pay(state);
    expect(state.reviews).toEqual([{ guestId: 'g1-1', type, scores: { quality: 90, speed: 60, hospitality: 70, atmosphere: 50, price: 84, reliability: 100 }, score }]);
  });

  it('never counts more than full speed', () => {
    const state = house(guest('paying', 3105, { quality: 40 }));
    pay(state);
    expect(state.reviews[0]!.scores).toMatchObject({ speed: 100, price: 64 });
  });

  it('judges only the speed of a guest who gave up in the queue', () => {
    const state = house(guest('ordering', 100, { id: 'g1-2', tableId: 'table-1' }), guest('ordering', 100, { id: 'g1-3', tableId: 'table-2', cell: { ...seats['table-2']! } }), guest('queue', 1));
    advanceGuests(state);
    expect(state.reviews).toEqual([{ guestId: 'g1-1', type: 'student', scores: { speed: 0 }, score: 0 }]);
  });

  it('judges speed and atmosphere of a guest whose order nobody took', () => {
    const state = house(guest('ordering', 2));
    advanceGuests(state);
    // (15*0 + 10*50) / 25 = 20
    expect(state.reviews).toEqual([{ guestId: 'g1-1', type: 'student', scores: { speed: 0, atmosphere: 50 }, score: 20 }]);
  });

  it('holds the missing food against the reliability', () => {
    const state = house(guest('waiting-food', 2));
    advanceGuests(state);
    // (15*0 + 10*70 + 10*50 + 10*0) / 45 = 26.7
    expect(state.reviews).toEqual([{ guestId: 'g1-1', type: 'student', scores: { speed: 0, hospitality: 70, atmosphere: 50, reliability: 0 }, score: 27 }]);
  });

  it('takes a refusal out on the hospitality', () => {
    const state = house(guest('waiting-food', 1485, { greeted: true }));
    expect(dispatch(state, createPauseController(), { type: 'REFUSE_ORDER', orderId: 'g1-1' }).accepted).toBe(true);
    // (15*100 + 10*55 + 10*50 + 10*0) / 45 = 56.7
    expect(state.reviews).toMatchObject([{ scores: { speed: 100, hospitality: 55, atmosphere: 50, reliability: 0 }, score: 57 }]);
  });

  it('counts a warning of a delay as 15 more of hospitality (D04)', () => {
    const state = house(guest('waiting-food', 1485, { greeted: true, warned: true }));
    dispatch(state, createPauseController(), { type: 'REFUSE_ORDER', orderId: 'g1-1' });
    // (15*100 + 10*70 + 10*50 + 10*0) / 45 = 60
    expect(state.reviews).toMatchObject([{ scores: { hospitality: 70 }, score: 60 }]);
  });

  it('judges a guest for whom there was nothing to cook', () => {
    const state = house(guest('ordering', 2970, { type: 'grandma' }));
    state.batches = [];
    useTarget(state, state.characters[1]!, 'table-1');
    // The unavailable dish costs a quarter of the full patience: 2970 - 990 = 1980 of 3960.
    // The daughter greets whoever she asks: (5*100 + 30*85 + 15*50 + 10*0) / 60 = 63.3
    expect(state.reviews).toEqual([{ guestId: 'g1-1', type: 'grandma', scores: { speed: 100, hospitality: 85, atmosphere: 50, reliability: 0 }, score: 63 }]);
  });

  it('judges an order that closing cancelled', () => {
    const state = house(guest('waiting-food', 446));
    state.phase = 'closing';
    lastCall(state, []);
    // (15*30 + 10*70 + 10*50 + 10*0) / 45 = 36.7
    expect(state.reviews).toMatchObject([{ scores: { speed: 30, hospitality: 70, atmosphere: 50, reliability: 0 }, score: 37 }]);
  });

  it('judges the whole visit of a guest who pays at the deadline', () => {
    const state = house(guest('eating', 891, { quality: 90, ware: 'plate' }));
    state.phase = 'closing';
    lastCall(state, []);
    expect(state.reviews).toMatchObject([{ score: 78 }]);
    expect(Object.keys(state.reviews[0]!.scores)).toHaveLength(6);
  });
});

describe('no review', () => {
  const arrival = { id: 'g1-9', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2970 } as const;

  it.each(['full', 'informed'])('comes from a guest turned away as %s', (reason) => {
    const state = house(...[1, 2, 3, 4, 5].map(n => guest('queue', 990, { id: `g1-${n}`, cell: { ...queue[n - 1]! } })),
      guest('ordering', 990, { id: 'g1-6' }), guest('ordering', 990, { id: 'g1-7', tableId: 'table-2' }));
    state.arrivals = [{ ...arrival }];
    if (reason === 'informed') Object.assign(state, { items: ['chalkboard'], stopList: ['tea', 'toast', 'fried-eggs'] });
    expect(advanceGuests(state)).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-9', reason });
    expect(state.reviews).toEqual([]);
  });

  it.each(['queue', 'to-table', 'ordering'] as const)('comes from a guest in %s sent home at closing', (phase) => {
    const state = house(guest(phase, 990));
    const events: (GuestEvent | { type: string })[] = [];
    beginClosing(state, events);
    expect(events).toContainEqual({ type: 'GUEST_LEFT', guestId: 'g1-1', reason: 'closed' });
    expect(state.reviews).toEqual([]);
  });
});

it('moves the rating a quarter of the way to the mean, and not at all without reviews', () => {
  const review = (score: number) => ({ guestId: 'g1-1', type: 'student' as const, scores: { speed: score }, score });
  // 0.75 * 65 + 0.25 * (78 + 20) / 2 = 61
  expect(reputationAfter(6500, [review(78), review(20)])).toBe(6100);
  expect(reputationAfter(6500, [])).toBe(6500);
  expect(reputationAfter(0, [review(0)])).toBe(0);
  expect(reputationAfter(10_000, [review(100)])).toBe(10_000);
});

it('scores the actual order price at normal payment and closing', () => {
  for (const closing of [false, true]) {
    const state = house(guest('paying', 891, { quality: 90 }));
    state.orders[0]!.priceMinor = 10500;
    if (closing) lastCall(state, []); else pay(state);
    expect(state.reviews[0]!.scores.price).toBe(34);
    expect(state.cashMinor).toBe(100500);
  }
});
