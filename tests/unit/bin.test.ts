// The last cup, the bin and burnt food (Playtest2 §3 rules 4 and 7).
import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { findDish } from '../../src/content/dishes';
import { findWorker } from '../../src/content/staff';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { burnerOf, heatOf } from '../../src/core/heat';
import { createPauseController } from '../../src/core/pause';
import { orderTickets } from '../../src/core/orders';
import { isPlated, wareSpare } from '../../src/core/recipes';
import { isSpent, TICKS_PER_GAME_HOUR } from '../../src/core/shift';
import { createGameState, type Food, type GameState } from '../../src/core/state';
import { wareHint } from '../../src/core/story';
import { dirtyAt, waresWhole } from '../../src/core/wares';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, binLoad, cooked, pan, plated, raw, takeWares, washMove } from './waiting';

const pause = createPauseController();
const lev = (state: GameState) => state.characters[0]!;
const mira = (state: GameState) => state.characters[1]!;
const send = (state: GameState, command: Command) => dispatch(state, pause, command);
const walk = (state: GameState, targetId: string, characterId = 'hero-1') => send(state, { type: 'WALK', characterId, targetId });
const written = (state: GameState) => state.ledger.entries.flatMap(({ kind, entityId, amountMinor }) => kind === 'waste' ? [[entityId, amountMinor]] : []);

function advance(state: GameState, ticks: number): StepEvent[] {
  const events: StepEvent[] = [];
  for (let i = 0; i < ticks; i += 1) step(state, pause, events);
  return events;
}

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

/** Guests wait for these dishes, and nobody else comes. */
function waiting(...dishes: string[]): GameState {
  const state = awaitEggs(createGameState(1), dishes.length);
  state.phase = 'service';
  state.arrivals = [];
  state.story.learned.push('intro');
  for (const [i, dishId] of dishes.entries()) Object.assign(state.orders[i]!, { dishId, priceMinor: findDish(dishId)!.priceMinor });
  return state;
}

describe('the bin', () => {
  const halfMade: Food = { ...raw('toast'), stepsDone: 2, worked: 180 };
  it.each([
    ['raw', raw(), false],
    ['half-made', halfMade, false],
    ['off the stove', cooked(), false],
    ['plated', plated(), true],
  ] as const)('writes off %s food once', (_, food, dirties) => {
    const state = waiting(food.dishId);
    lev(state).carrying = { ...food };
    takeWares(state);
    const events = binLoad(state);
    expect(events.filter(({ type }) => type === 'FOOD_DISCARDED')).toHaveLength(1);
    expect(written(state)).toEqual([[food.dishId, food.costMinor]]);
    expect(lev(state)).toMatchObject({ carrying: null, walk: null });
    expect(lev(state).load).toEqual(dirties ? ['plate'] : undefined);
    expect(waresWhole(state)).toBe(true);
    expect(send(state, { type: 'DISCARD_FOOD', characterId: 'hero-1' })).toMatchObject({ accepted: false, reason: 'empty-hands' });
    advance(state, 60);
    expect(written(state)).toHaveLength(1);
    reload(state);
  });

  it('keeps the load in his hands until he is there, also over a reload', () => {
    let state = waiting('fried-eggs');
    lev(state).carrying = raw();
    state.aside = raw('toast');
    expect(send(state, { type: 'DISCARD_FOOD', characterId: 'hero-1' }).accepted).toBe(true);
    advance(state, 2);
    expect(lev(state)).toMatchObject({ walk: { targetId: 'shelf', bin: true }, carrying: raw() });
    expect(written(state)).toEqual([]);
    state = reload(state);
    advance(state, 40);
    expect(lev(state)).toMatchObject({ walk: null, carrying: null });
    // What waits on the shelf beside the bin stays there.
    expect(state.aside).toEqual(raw('toast'));
    expect(written(state)).toEqual([['fried-eggs', 2400]]);
  });

  it('keeps the food when another order replaces the way, also a tap on the shelf', () => {
    for (const targetId of ['shelf', 'counter']) {
      const state = waiting('toast');
      lev(state).carrying = raw('toast');
      send(state, { type: 'DISCARD_FOOD', characterId: 'hero-1' });
      expect(walk(state, targetId).accepted).toBe(true);
      advance(state, 60);
      expect(written(state)).toEqual([]);
      expect(targetId === 'shelf' ? state.aside : lev(state).carrying).toEqual(raw('toast'));
    }
  });

  it('lets a spent Lev put the plate on a rack that has dirty ware', () => {
    const state = waiting('fried-eggs');
    lev(state).load = ['plate'];
    state.rack.plate = 2;
    takeWares(state);
    // Late in a day longer than his strength.
    Object.assign(state, { day: 5, shiftHours: 8, skills: ['F11', 'F12'] });
    state.tick = state.phaseStartTick + 7.5 * TICKS_PER_GAME_HOUR;
    expect(isSpent(state)).toBe(true);
    expect(walk(state, 'rack').accepted).toBe(true);
    advance(state, 60);
    expect(lev(state).load).toBeUndefined();
    expect(state.rack.plate).toBe(3);
  });

  it('has Mira, who has no bin, carry the plate to the rack herself', () => {
    const state = waiting('fried-eggs');
    mira(state).carrying = plated();
    takeWares(state);
    const events = binLoad(state, 'hero-2');
    expect(events.map(({ type }) => type)).toContain('WARE_PUT');
    expect(mira(state)).toMatchObject({ carrying: null, walk: null });
    expect(mira(state).load).toBeUndefined();
    expect(state.rack.plate).toBe(1);
    expect(written(state)).toEqual([['fried-eggs', 2400]]);
    expect(waresWhole(state)).toBe(true);
  });
});

describe('burnt food', () => {
  it('stays in the pan until a tap, holds no plate and is written off once', () => {
    const state = waiting('fried-eggs', 'fried-eggs');
    state.stations.stove = pan(0);
    state.wares.plate = { clean: 1, dirty: 5 };
    expect(wareSpare(state, 'fried-eggs')).toBe(false);
    advance(state, 1000);
    expect(heatOf(state.stations.stove!, state.tick, state.skills, burnerOf(state, 'stove')).stage).toBe('burnt');
    expect(written(state)).toEqual([]);
    expect(wareSpare(state, 'fried-eggs')).toBe(true);
    expect(walk(state, 'stove').accepted).toBe(true);
    advance(state, 60);
    expect(state.stations.stove).toBeNull();
    expect(written(state)).toEqual([['fried-eggs', 2400]]);
    walk(state, 'stove');
    advance(state, 60);
    expect(written(state)).toHaveLength(1);
  });
});

describe('the last cup', () => {
  it('says which ware is missing and points at where the next dirty piece is', () => {
    const state = waiting('tea');
    state.wares.cup = { clean: 0, dirty: 0 };
    state.rack.cup = 2;
    expect(orderTickets(state)[0]!.next).toBe('Немає чистих чашок');
    expect(wareHint(state)).toBe('rack');
    const session = createSession(() => {}, { state: structuredClone(state) });
    session.walkTo('tea-corner');
    expect(session.rejection()).toBe('Немає чистих чашок');
    // Brought to the sink, washed or waiting to be stacked: all of it is at the sink.
    state.rack.cup = 1;
    state.wares.cup.dirty = 1;
    expect(wareHint(state)).toBe('sink');
    state.wares.cup.dirty = 0;
    state.drainer.cup = 1;
    expect(wareHint(state)).toBe('sink');
    // A cup on a table is Mira's to bring.
    state.drainer.cup = 0;
    state.rack.cup = 0;
    state.tableWares['table-2'] = 'cup';
    expect(dirtyAt(state, 'cup')).toBeNull();
    expect(wareHint(state)).toBeNull();
    state.tableWares['table-2'] = null;
    state.rack.cup = 1;
    state.story.hints = false;
    expect(wareHint(state)).toBeNull();
  });

  it('points nowhere while there is a clean piece, or for plates says so', () => {
    const state = waiting('fried-eggs');
    state.rack.plate = 1;
    takeWares(state);
    expect(wareHint(state)).toBeNull();
    state.wares.plate = { clean: 0, dirty: 5 };
    expect(orderTickets(state)[0]!.next).toBe('Немає чистих тарілок');
    expect(wareHint(state)).toBe('sink');
  });

  /**
   * Whole days of tea with the cook at work, Lev and Mira mostly moving things on and sometimes doing
   * anything at all: at no tick is there a kettle of tea without a cup of its own.
   */
  it('leaves no way to hold a filled kettle without a cup', () => {
    const seen = { cook: 0, lev: 0, refused: 0, binned: 0, served: 0, both: 0 };
    for (let seed = 1; seed <= 12; seed += 1) {
      let random = seed;
      const next = (n: number) => { random = (Math.imul(random, 48271) >>> 0) % 0x7fffffff; return random % n; };
      const state = createGameState(seed);
      state.skills = ['F01', 'F07', 'F09', 'F10'];
      state.phase = 'night';
      expect(send(state, { type: 'HIRE_WORKER', workerId: 'cook-1' }).accepted).toBe(true);
      expect(findWorker('cook-1')!.dishes).toContain('tea');
      state.phase = 'morning';
      state.items.push('second-burner');
      state.menu = ['tea'];
      for (const ingredientId of ['tea', 'water'] as const) state.batches.push({ id: `test-${ingredientId}`, ingredientId, count: 200, unitCostMinor: 100, expiresDay: null });
      expect(send(state, { type: 'OPEN_BISTRO' }).accepted).toBe(true);

      const check = () => {
        const kettles = [state.aside, state.stations.stove?.food, state.stations.stove2?.food, ...[...state.characters, ...state.staff].map(({ carrying }) => carrying)]
          .filter(food => food && !isPlated(food));
        if (kettles.length > state.wares.cup.clean) throw Error(`seed ${seed}, tick ${state.tick}: ${kettles.length} kettles, ${state.wares.cup.clean} cups`);
        if (!waresWhole(state)) throw Error(`seed ${seed}, tick ${state.tick}: a ware is lost`);
        if (kettles.length === 2) seen.both += 1;
      };
      const note = (events: readonly { type: string; characterId?: string | null; reason?: string }[]) => {
        for (const { type, reason, characterId } of events) {
          if (type === 'INGREDIENTS_TAKEN' && characterId) seen.lev += 1;
          if (type === 'FOOD_DISCARDED') seen.binned += 1;
          if (type === 'FOOD_SERVED') seen.served += 1;
          if (reason === 'no-cup') seen.refused += 1;
        }
      };
      const move = (command: Command) => {
        const result = send(state, command);
        if (!result.accepted && result.reason === 'no-cup') seen.refused += 1;
        note(result.events);
        check();
      };

      const levMove = (): Command => {
        const hero = lev(state), characterId = hero.id;
        const to = (targetId: string): Command => ({ type: 'WALK', characterId, targetId });
        const work = (operationId: string): Command => ({ type: 'ASSIGN_TASK', characterId, operationId });
        const pickup: Command = { type: 'PICKUP', characterId, targetId: 'tea-corner' };
        const anything: Command[] = [pickup, pickup, to('stove'), to('stove2'), to('shelf'), to('pass'), to('rack'), work('assemble'), work('wash'),
          { type: 'DISCARD_FOOD', characterId }, { type: 'CANCEL_TASK', characterId }, { type: 'CANCEL_WALK', characterId },
          { type: 'SHELVE_AND_TAKE', characterId, targetId: next(2) ? 'stove' : 'stove2' }];
        if (!next(3)) return anything[next(anything.length)]!;
        const { carrying, load } = hero;
        const ready = (['stove', 'stove2'] as const).find(slot => state.stations[slot] && !state.stations[slot]!.food.byStaff
          && heatOf(state.stations[slot]!, state.tick).stage !== 'heating');
        if (load) return work('wash');
        if (carrying) return isPlated(carrying) ? to('pass') : carrying.doneness === null ? to(state.stations.stove ? 'stove2' : 'stove') : work('assemble');
        return ready ? to(ready) : (next(2) && washMove(state)) || pickup;
      };
      const miraMove = (): Command => {
        const hero = mira(state), characterId = hero.id;
        const to = (targetId: string): Command => ({ type: 'WALK', characterId, targetId });
        if (!next(8)) return [to('pass'), to('rack'), to('table-1'), { type: 'DISCARD_FOOD', characterId } as const][next(4)]!;
        if (hero.load) return to('rack');
        const table = state.guests.find(({ phase }) => phase === 'ordering')?.tableId
          ?? (hero.carrying && state.guests.find(({ phase }) => phase === 'waiting-food')?.tableId);
        if (table) return to(table);
        if (state.guests.some(({ phase }) => phase === 'paying')) return to('cash-desk');
        // Dirty cups are left lying, so that they run short.
        const dirty = Object.keys(state.tableWares).find(id => state.tableWares[id]);
        if (dirty && !next(4)) return { type: 'ASSIGN_TASK', characterId, operationId: 'clear', targetId: dirty };
        return to('pass');
      };

      for (let i = 0; i < 12_000 && (state.phase as GameState['phase']) !== 'evening'; i += 1) {
        if (i % 7 === 0) move(levMove());
        const hero = mira(state);
        if (i % 11 === 0 && !hero.walk && !hero.task) move(miraMove());
        const events: StepEvent[] = [];
        expect(step(state, pause, events)).toBe(true);
        seen.cook += events.filter(event => event.type === 'WORKER_DONE').length;
        note(events);
        check();
      }
      expect(state.phase).toBe('evening');
    }
    // The run has to reach what it is about: both made tea, the kettles were both out, and cups ran out.
    for (const [what, times] of Object.entries(seen)) expect(times, what).toBeGreaterThan(0);
  });
});
