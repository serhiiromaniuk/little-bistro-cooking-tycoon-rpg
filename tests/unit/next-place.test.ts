// Next place (Playtest2 §3 rules 3 and 5): with a load in Lev's hands the outlines are exactly where
// `kitchenMove` has it go, and a tap there takes it. The first ticket and the portrait say the step.
import { describe, expect, it } from 'vitest';
import { createSession, type Kitchen } from '../../src/app/session';
import { findDish } from '../../src/content/dishes';
import { startLayout } from '../../src/content/layout';
import { kitchenMove, orderTickets } from '../../src/core/orders';
import { createGameState, type Food, type GameState } from '../../src/core/state';
import { awaitEggs, pan, plated, raw, takeWares } from './waiting';

type Dish = 'tea' | 'fried-eggs' | 'toast';
const lev = (state: GameState) => state.characters[0]!;
const food = (dishId: Dish, stepsDone = 1, doneness: number | null = null): Food => ({ ...raw(dishId), stepsDone, doneness });

/** One guest at table 1 waits for this dish, and one at table 2 for eggs where asked. */
function waiting(dishId: Dish, change: (state: GameState) => void = () => {}, guests = 1): GameState {
  const state = awaitEggs(createGameState(1), guests);
  Object.assign(state.orders[0]!, { dishId, priceMinor: findDish(dishId)!.priceMinor });
  Object.assign(state, { phase: 'service', arrivals: [], tick: 1000, phaseStartTick: 1000, story: { learned: [], opened: [], hints: false } });
  change(state);
  return takeWares(state);
}

/** Every place of the room that `kitchenMove` sends the load to. */
const asked = (state: GameState) => startLayout.entries.map(({ id }) => id).filter(id => kitchenMove(state, id)?.kind === 'put').sort();
const held = (state: GameState) => JSON.stringify([lev(state).carrying, lev(state).load ?? null]);

interface Case {
  name: string;
  state: () => GameState;
  places: string[];
  /** The first ticket's next step. */
  ticket: string;
  /** What Lev's portrait says, or null. */
  portrait: string | null;
}

const holding = (dishId: Dish, carried: Food, change: (state: GameState) => void = () => {}) => () => waiting(dishId, state => {
  lev(state).carrying = structuredClone(carried);
  change(state);
});
const cases: Case[] = [];
const add = (name: string, state: () => GameState, places: string[], ticket: string, portrait: string | null = ticket.replace(/ · стіл \d$/, '')) =>
  cases.push({ name, state, places, ticket, portrait });

const fetch = { tea: 'чайник', 'fried-eggs': 'яйця', toast: 'хліб' } as const;
for (const dishId of ['tea', 'fried-eggs', 'toast'] as const) {
  const last = findDish(dishId)!.steps.length;
  // Where the raw tray goes first, and the step it has there.
  const first = dishId === 'toast' ? { place: 'counter', words: 'Збери на стільниці' } : { place: 'stove', words: 'Постав на плиту' };
  const cooked = last - 1;
  add(`${dishId}, not begun`, () => waiting(dishId), [], `Візьми ${fetch[dishId]} · стіл 1`);
  add(`${dishId}, the tray`, holding(dishId, food(dishId)), [first.place, 'shelf'], `${first.words} · стіл 1`);
  add(`${dishId}, in the pan`, () => waiting(dishId, state => { state.stations.stove = { ...pan(1000, dishId), food: food(dishId, cooked) }; }), [], 'Зачекай біля плити · стіл 1');
  add(`${dishId}, ready in the pan`, () => waiting(dishId, state => { state.stations.stove = { ...pan(850, dishId), food: food(dishId, cooked) }; }), [], 'Зніми з плити · стіл 1');
  add(`${dishId}, off the stove`, holding(dishId, food(dishId, cooked, 100)), ['counter', 'shelf'], 'Виклади на стільниці · стіл 1');
  add(`${dishId}, plated`, holding(dishId, plated(100, dishId)), ['pass'], 'Постав на видачу · стіл 1');
  add(`${dishId}, plated and the pass full`, holding(dishId, plated(100, dishId), state => { const other = dishId === 'fried-eggs' ? 'toast' : 'fried-eggs'; state.pass = [0, 1, 2].map(() => plated(100, other)); }), [], 'Видача заповнена', 'Видача заповнена');
  add(`${dishId}, on the shelf`, () => waiting(dishId, state => { state.aside = food(dishId); }), [], 'Забери з полиці · стіл 1');
  add(`${dishId}, on the pass`, () => waiting(dishId, state => { state.pass = [plated(100, dishId)]; }), [], 'Подай гостю · стіл 1', null);
  add(`${dishId}, in Mira's hands`, () => waiting(dishId, state => { state.characters[1]!.carrying = plated(100, dishId); }), [], 'Подай гостю · стіл 1', null);
  add(`${dishId}, waiting while he holds dirty ware`, () => waiting(dishId, state => { lev(state).load = ['plate']; }), ['rack', 'sink'], 'Руки зайняті', 'Віднеси посуд до мийки');
}
add('toast, put together', holding('toast', food('toast', 2)), ['shelf', 'stove'], 'Постав на плиту · стіл 1');
add('tea, both burners taken', holding('tea', food('tea'), state => { state.stations.stove = pan(1000, 'fried-eggs'); }), ['shelf'], 'Плита зайнята', 'Плита зайнята');
add('eggs, a ready pan to change places with', holding('fried-eggs', food('fried-eggs'), state => { state.stations.stove = pan(850, 'toast'); }), ['shelf', 'stove'], 'Постав на плиту · стіл 1');
// A tap on the rack would take more, so the load cannot go there.
add('dirty ware, more on the rack', () => waiting('tea', state => { lev(state).load = ['plate']; state.rack.plate = 1; }), ['sink'], 'Руки зайняті', 'Віднеси посуд до мийки');

describe('the outlines of the next place', () => {
  it.each(cases)('$name', ({ state: make, places, ticket, portrait }) => {
    const state = make();
    const session = createSession(() => {}, { state });
    expect([...session.roomMarks().places].sort()).toEqual(asked(state));
    expect(asked(state)).toEqual([...places].sort());
    // With a load they are all that is outlined.
    if (lev(state).carrying || lev(state).load) expect(session.workTargets()).toEqual(session.roomMarks().places);
    expect(orderTickets(state)[0]!.call!.line).toBe(ticket);
    expect((JSON.parse(session.kitchenSnapshot()) as Kitchen).step).toBe(portrait);

    // A tap on each outlined place takes the load there.
    for (const place of places) {
      const run = createSession(() => {}, { state: make() });
      const before = held(state);
      run.walkTo(place);
      expect(run.rejection()).toBeNull();
      // Board and counter keep the food in hands while he works on it.
      let done = false;
      for (let i = 0; i <= 100 && !done; i++) {
        run.frame(i * 100);
        const hero = run.heroes()[0]!;
        done = JSON.stringify([hero.carrying, hero.load.length ? hero.load : null]) !== before
          || (hero.task?.stage === 'working' && hero.task.targetId === place);
      }
      expect(done, place).toBe(true);
    }
  });

  it('has nothing to show at a break, and says why the ticket waits', () => {
    const state = waiting('toast', state => { state.breakTick = state.tick; });
    expect(createSession(() => {}, { state }).roomMarks().places).toEqual([]);
    expect(orderTickets(state)[0]!.call!.line).toBe('У Лева перерва');
  });

  it('names only the first ticket’s step, with its table', () => {
    const state = waiting('toast', () => {}, 2);
    expect(orderTickets(state).map(({ call }) => call?.line)).toEqual(['Візьми хліб · стіл 1', undefined]);
    lev(state).carrying = food('fried-eggs');
    // The load is the second order's: the first says why it waits, the portrait where the load goes.
    expect(orderTickets(state).map(({ call, next }) => call?.line ?? next)).toEqual(['Руки зайняті', 'Поставити на плиту']);
    const session = createSession(() => {}, { state });
    expect((JSON.parse(session.kitchenSnapshot()) as Kitchen).step).toBe('Постав на плиту');
  });
});
