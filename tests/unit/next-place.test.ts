// Next place (Playtest2 §3 rules 3 and 5): with a load in Lev's hands the outlines are exactly where
// `kitchenMove` has it go, and a tap there takes it. The first ticket and the portrait say the step.
import { describe, expect, it } from 'vitest';
import { createSession, type Kitchen } from '../../src/app/session';
import { dishes, findDish } from '../../src/content/dishes';
import { startLayout } from '../../src/content/layout';
import { kitchenMove, orderTickets, pickupFor } from '../../src/core/orders';
import { createGameState, type Food, type GameState } from '../../src/core/state';
import { artPlace, foodFrame, panFrame } from '../../src/scene/art';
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
  add(`${dishId}, off the stove`, holding(dishId, food(dishId, cooked, 100)), ['counter', 'shelf'], `${dishId === 'tea' ? 'Налий чай' : 'Виклади'} на стільниці · стіл 1`);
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

// Every step of every dish: what is drawn, what the first ticket says to Lev and a later one says of
// the step, and where it goes. `Ask|Of` is «Візьми|Взяти» and so on.
const SOURCES = ['dry-shelf', 'fridge'];
const COUNTER = ['counter', 'shelf'], BOARD = ['cutting-board', 'shelf'], STOVE = ['shelf', 'stove'];
type Stage = [ask: string, of: string, places: string[]];
const fetches = (what: string, places = SOURCES): Stage => [`Візьми ${what}`, 'Взяти продукти', places];
const chop: Stage = ['Наріж на дошці', 'Нарізати на дошці', BOARD];
const assemble: Stage = ['Збери на стільниці', 'Зібрати на стільниці', COUNTER];
const heat: Stage = ['Постав на плиту', 'Поставити на плиту', STOVE];
const plate: Stage = ['Виклади на стільниці', 'Викласти на стільниці', COUNTER];
const serve: Stage = ['Постав на видачу', 'Подати гостю', ['pass']];
const chains: Record<string, Stage[]> = {
  'tea': [['Візьми чайник', 'Взяти чайник', ['tea-corner']], heat, ['Налий чай на стільниці', 'Налити чай на стільниці', COUNTER], serve],
  'toast': [fetches('хліб'), assemble, heat, plate, serve],
  'fried-eggs': [fetches('яйця', ['fridge']), heat, plate, serve],
  'salad': [fetches('овочі'), chop, plate, serve],
  'pasta': [fetches('пасту'), chop, heat, plate, serve],
  'soup': [fetches('овочі'), chop, heat, ['Налий суп на стільниці', 'Налити суп на стільниці', COUNTER], serve],
  'pancakes': [fetches('борошно'), ['Збий тісто на стільниці', 'Збити тісто на стільниці', COUNTER], heat, plate, serve],
  'hot-sandwich': [fetches('хліб'), chop, assemble, heat, plate, serve],
  'caprese': [fetches('моцарелу'), chop, plate, serve],
  'bruschetta': [fetches('хліб'), chop, assemble, heat, plate, serve],
  'mushroom-pasta': [fetches('пасту'), chop, heat, plate, serve],
  'pizza': [fetches('борошно'), ['Заміси тісто на стільниці', 'Замісити тісто на стільниці', COUNTER], heat, plate, serve],
};

describe('every step of every dish', () => {
  it('lists all twelve', () => {
    expect(Object.keys(chains).sort()).toEqual(dishes.map(({ id }) => id).sort());
  });

  it.each(Object.entries(chains))('%s has a picture, ticket words and a next place', (dishId, stages) => {
    const { steps, ingredients } = findDish(dishId)!;
    expect(stages).toHaveLength(steps.length + 1);
    const heated = steps.indexOf('heat');
    const at = (change: (state: GameState) => void) => waiting('fried-eggs', state => {
      Object.assign(state.orders[0]!, { dishId, priceMinor: findDish(dishId)!.priceMinor });
      for (const ingredientId of ingredients) state.batches.push({ id: `test-${ingredientId}`, ingredientId, count: 2, unitCostMinor: 100, expiresDay: 9 });
      change(state);
    });
    const line = (state: GameState) => orderTickets(state)[0]!.call!.line;
    const frames = stages.slice(1).map(([ask, of, places], index) => {
      const done = index + 1;
      const state = at(state => {
        lev(state).carrying = done === steps.length ? plated(100, dishId) : { ...raw(dishId), stepsDone: done, doneness: heated >= 0 && done > heated ? 100 : null };
      });
      expect([line(state), orderTickets(state)[0]!.next]).toEqual([`${ask} · стіл 1`, of]);
      expect(asked(state)).toEqual(places);
      return foodFrame(dishId, done);
    });

    // Not begun: a tap on any of its sources starts it.
    const [ask, of, sources] = stages[0]!;
    const fresh = at(() => {});
    expect([line(fresh), orderTickets(fresh)[0]!.next]).toEqual([`${ask} · стіл 1`, of]);
    expect(pickupFor(fresh, lev(fresh), sources[0]!)).toMatchObject({ stops: sources });
    for (const source of sources) expect(kitchenMove(fresh, source), source).toMatchObject({ kind: 'start', dishId });

    if (heated >= 0) {
      const { heatingTicks } = findDish(dishId)!;
      for (const [since, words, kind] of [[0, 'Зачекай біля плити', undefined], [heatingTicks, 'Зніми з плити', 'take']] as const) {
        const state = at(state => { state.stations.stove = { food: { ...raw(dishId), stepsDone: heated }, startTick: state.tick - since }; });
        expect(line(state)).toBe(`${words} · стіл 1`);
        expect(kitchenMove(state, 'stove')?.kind).toBe(kind);
      }
      frames.push(panFrame(dishId, heated, false));
      if (findDish(dishId)!.burns) frames.push(panFrame(dishId, heated, true));
    }
    expect(frames.filter(frame => !artPlace(frame))).toEqual([]);
  });
});
