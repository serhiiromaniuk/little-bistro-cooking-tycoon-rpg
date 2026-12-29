// «Місця й дії»: every row says what a tap on that place then does.
import { describe, expect, it } from 'vitest';
import type { PlaceRow } from '../../src/app/places';
import { createSession } from '../../src/app/session';
import { kitchenMove } from '../../src/core/orders';
import { createGameState, isInstalled, type GameState, type HeroId } from '../../src/core/state';
import { roomOf } from '../../src/core/room';
import { awaitEggs, cooked, pan, plated, raw, takeWares } from './waiting';

/** One guest at table 1 waiting for this dish, in a running shift with nothing made. */
function waiting(dishId: string): GameState {
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { phase: 'service', tick: 1000, phaseStartTick: 1000, arrivals: [], story: { learned: ['intro', 'first-evening', 'first-helper', 'first-week'], opened: [], hints: false } });
  state.orders[0]!.dishId = dishId;
  state.guests[0]!.sinceTick = state.tick;
  return state;
}
const lev = (state: GameState) => state.characters[0]!;
const mira = (state: GameState) => state.characters[1]!;
function change(state: GameState, edit: (state: GameState) => void): GameState {
  edit(state);
  return takeWares(state);
}
/** The guest of `waiting` in another phase, and what the room holds with it. */
const guestIn = (phase: 'ordering' | 'eating' | 'paying') => change(waiting('fried-eggs'), state => {
  const guest = state.guests[0]!;
  guest.phase = phase;
  if (phase === 'ordering') state.orders = [];
  if (phase === 'paying') Object.assign(guest, { tableId: null, cell: { ...roomOf(state).layout.guestCells.desk } });
});

const open = (state: GameState, hero: HeroId) => createSession(() => {}, { state: { ...structuredClone(state), activeCharacterId: hero } });
const rowsOf = (session: ReturnType<typeof open>) => JSON.parse(session.placesSnapshot()) as PlaceRow[];

/** What a tap can change, without what runs by itself. */
const holds = (state: GameState) => JSON.stringify([
  state.characters.map(({ carrying, load, task }) => [carrying?.dishId, carrying?.stepsDone, load, task?.operationId]),
  state.pass.map(({ dishId }) => dishId), state.aside?.dishId, Object.values(state.stations).map(on => on?.food.dishId), state.tableWares, state.rack,
  state.orders.map(({ id }) => id), state.guests.map(({ phase, greeted }) => [phase, greeted]),
]);

/** Taps the row's place and lets the hero arrive: what was said at once and on arrival, and whether anything came of it. */
function tap(state: GameState, hero: HeroId, targetId: string) {
  const session = open(state, hero);
  const before = holds(session.exportSave().state);
  session.frame(0);
  session.walkTo(targetId);
  const said = () => session.rejection() ?? session.message();
  const atOnce = said();
  for (let frame = 1; frame <= 120 && session.walking().includes(hero); frame++) session.frame(frame * 100);
  return { did: holds(session.exportSave().state) !== before || session.prepSnapshot() !== 'null', atOnce, onArrival: said(), prompt: session.switchPrompt() };
}

/** By state and hero, every place a tap does something at, in the words of its row. */
const cases: [string, GameState, Partial<Record<string, string>>, Partial<Record<string, string>>][] = [
  ['tea ordered', waiting('tea'), { 'tea-corner': 'Взяти чайник · замовлення 1' }, {}],
  ['tea taken', change(waiting('tea'), s => { lev(s).carrying = raw('tea'); }), { stove: 'Поставити на плиту: Чай · замовлення 1', shelf: 'Відкласти: Чай · замовлення 1' }, {}],
  ['tea heating', change(waiting('tea'), s => { s.stations.stove = pan(s.tick, 'tea'); }), {}, {}],
  ['tea boiled', change(waiting('tea'), s => { s.stations.stove = pan(s.tick - 80, 'tea'); }), { stove: 'Зняти з плити: Чай · замовлення 1' }, {}],
  ['tea to pour', change(waiting('tea'), s => { lev(s).carrying = { ...raw('tea'), stepsDone: 2, doneness: 100 }; }), { counter: 'Налити: Чай · замовлення 1', shelf: 'Відкласти: Чай · замовлення 1' }, {}],
  ['tea poured', change(waiting('tea'), s => { lev(s).carrying = plated(100, 'tea'); }), { pass: 'Поставити на видачу: Чай · замовлення 1' }, {}],
  ['eggs ordered', waiting('fried-eggs'), { fridge: 'Взяти яйця · замовлення 1', 'dry-shelf': 'Взяти яйця · замовлення 1' }, {}],
  ['eggs taken', change(waiting('fried-eggs'), s => { lev(s).carrying = raw(); }), { stove: 'Поставити на плиту: Яєчня · замовлення 1', shelf: 'Відкласти: Яєчня · замовлення 1' }, {}],
  ['eggs heating', change(waiting('fried-eggs'), s => { s.stations.stove = pan(s.tick); }), {}, {}],
  ['eggs fried', change(waiting('fried-eggs'), s => { s.stations.stove = pan(s.tick - 120); }), { stove: 'Зняти з плити: Яєчня · замовлення 1' }, {}],
  ['eggs to plate', change(waiting('fried-eggs'), s => { lev(s).carrying = cooked(); }), { counter: 'Викласти: Яєчня · замовлення 1', shelf: 'Відкласти: Яєчня · замовлення 1' }, {}],
  ['eggs plated', change(waiting('fried-eggs'), s => { lev(s).carrying = plated(); }), { pass: 'Поставити на видачу: Яєчня · замовлення 1' }, {}],
  ['eggs on the pass', change(waiting('fried-eggs'), s => { s.pass = [plated()]; }), {}, { pass: 'Взяти з видачі: Яєчня' }],
  ['eggs with Mira', change(waiting('fried-eggs'), s => { mira(s).carrying = plated(); }), { fridge: undefined }, { 'table-1': 'Подати: Яєчня', pass: 'Поставити на видачу: Яєчня' }],
  ['a dirty table', change(guestIn('eating'), s => { s.tableWares['table-2'] = 'plate'; }), {}, { 'table-2': 'Прибрати стіл' }],
  ['ware on the rack', change(guestIn('eating'), s => { s.rack.plate = 2; }), { rack: 'Забрати брудний посуд' }, {}],
  ['ware in Lev\'s hands', change(guestIn('eating'), s => { lev(s).load = ['plate']; }), { sink: 'Помити посуд', drainer: 'Помити посуд', rack: 'Поставити посуд на стійку' }, {}],
  ['ware in Mira\'s hands', change(guestIn('eating'), s => { mira(s).load = ['plate']; }), {}, { rack: 'Поставити посуд на стійку' }],
  ['a guest to be asked', guestIn('ordering'), {}, { 'table-1': 'Прийняти замовлення' }],
  ['a guest eating', guestIn('eating'), {}, {}],
  ['a guest paying', guestIn('paying'), {}, { 'cash-desk': 'Взяти оплату' }],
];

describe('the list of places and actions', () => {
  it.each(cases)('says what a tap does: %s', (_, state, levDoes, miraDoes) => {
    for (const [hero, expected] of [['hero-1', levDoes], ['hero-2', miraDoes]] as const) {
      const rows = rowsOf(open(state, hero));
      const installed = roomOf(state).layout.entries.filter(({ id }) => isInstalled(state, id));
      expect(rows.map(({ id }) => id).sort()).toEqual(installed.map(({ id }) => id).sort());
      expect(new Set(rows.map(({ name }) => name)).size).toBe(rows.length);
      // The board offers prep to idle hands whatever the dish; it has its own test.
      const actions = rows.filter(({ ready, id }) => ready && id !== 'cutting-board').map(({ id, text }) => [id, text]);
      expect(Object.fromEntries(actions), hero).toEqual(JSON.parse(JSON.stringify(expected)));
      for (const { id, ready, text } of rows) {
        const done = tap(state, hero, id);
        const at = `${hero} at ${id}: ${text}`;
        expect(done.did, at).toBe(ready);
        if (ready) expect(done.atOnce, at).toBeNull();
        else if (text.startsWith('Це робота')) expect(done.prompt, at).not.toBeNull();
        else if (done.atOnce ?? done.onArrival) expect(done.atOnce ?? done.onArrival, at).toBe(text);
        // What the room shows of Lev's work is in the list too.
        const move = hero === 'hero-1' ? kitchenMove(state, id) : null;
        if (move && move.kind !== 'work') expect(ready, at).toBe(true);
      }
    }
  });

  it('gives the reason of a refused tap', () => {
    const why = (state: GameState, hero: HeroId, id: string) => rowsOf(open(state, hero)).find(row => row.id === id)!.text;
    const heating = change(waiting('fried-eggs'), s => { s.stations.stove = pan(s.tick); });
    expect(why(heating, 'hero-1', 'stove')).toBe('Яєчня ще готується · ще 12 с');
    expect(why(heating, 'hero-2', 'stove')).toBe('Це робота Лева');
    expect(why(heating, 'hero-1', 'table-1')).toBe('Це робота Міри');
    expect(why(heating, 'hero-1', 'counter')).toBe('Спершу візьми продукти');
    const full = change(waiting('fried-eggs'), s => { s.stations.stove = pan(s.tick - 120); lev(s).carrying = cooked(); });
    expect(why(full, 'hero-1', 'stove')).toBe('Руки зайняті · можна відкласти й зняти');
    expect(why(guestIn('eating'), 'hero-2', 'cash-desk')).toBe('Ніхто не чекає на оплату');
  });

  it('offers to wait at the till for a payer still on the way, and then says that Mira waits', () => {
    const state = change(guestIn('eating'), s => { Object.assign(s.guests[0]!, { phase: 'to-desk', tableId: null }); });
    const session = open(state, 'hero-2');
    const till = () => rowsOf(session).find(({ id }) => id === 'cash-desk');
    expect(till()).toMatchObject({ text: 'Зачекати на оплату', ready: true });
    session.frame(0);
    session.walkTo('cash-desk');
    for (let frame = 1; frame <= 60; frame++) session.frame(frame * 100);
    expect(till()).toMatchObject({ text: 'Чекає на гостя', ready: false });
    expect(session.walking()).toBe('');
  });

  it('offers prep at the board when nothing is ordered', () => {
    const state = change(waiting('fried-eggs'), s => { s.orders = []; s.guests = []; s.menu = ['salad']; });
    expect(rowsOf(open(state, 'hero-1')).find(({ id }) => id === 'cutting-board')).toMatchObject({ text: 'Заготувати порції', ready: true });
    expect(tap(state, 'hero-1', 'cutting-board').did).toBe(true);
  });

  it('changes as the room does, and only then is worked out again', () => {
    const session = open(change(waiting('fried-eggs'), s => { s.stations.stove = pan(s.tick); }), 'hero-1');
    let told = 0;
    session.subscribePlaces(() => told++);
    const first = session.placesSnapshot();
    expect(session.placesSnapshot()).toBe(first);
    session.frame(0);
    for (let frame = 1; frame <= 130; frame++) session.frame(frame * 100);
    expect(told).toBeGreaterThan(100);
    expect(rowsOf(session).find(({ id }) => id === 'stove')).toMatchObject({ text: 'Зняти з плити: Яєчня · замовлення 1', ready: true });
  });
});
