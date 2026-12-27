// Why guests leave, as the room says it (Playtest1 (a) 4).
import { expect, test } from 'vitest';
import { createSession, DEPARTURE_TICKS, type Departures } from '../../src/app/session';
import { startLayout } from '../../src/content/layout';
import { createGameState, type GameState } from '../../src/core/state';
import type { Guest } from '../../src/core/guests';
import { awaitEggs, takeWares } from './waiting';

const { queue, seats, desk } = startLayout.guestCells;

/** Service with nobody due and no comic in the way. */
function service(): GameState {
  const state = createGameState(1);
  state.story.learned.push('intro');
  Object.assign(state, { phase: 'service', tick: 600, phaseStartTick: 600, arrivals: [] });
  return state;
}
function guest(state: GameState, over: Partial<Guest> = {}): Guest {
  const added: Guest = { id: `g1-${state.guests.length + 1}`, tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false,
    patience: 2000, phase: 'queue', sinceTick: 0, quality: null, ware: null, tableId: null, cell: { ...queue[state.guests.length]! }, path: [], stepTicks: 0, ...over };
  state.guests.push(added);
  return added;
}
const arrival = (state: GameState, id: string, budgetMinor = 7000) =>
  state.arrivals.push({ id, tick: state.tick + 1, type: 'student', budgetMinor, returnsDishes: true, patience: 2000 });
const seated = (state: GameState, over: Partial<Guest>) => guest(state, { phase: 'ordering', tableId: 'table-1', cell: { ...seats['table-1']! }, ...over });

function start(state: GameState) {
  const session = createSession(() => {}, { state });
  let now = 0;
  session.frame(now);
  /** Runs until a sign is up, and returns them all. */
  const until = (up: (signs: Departures) => boolean = ({ over, door }) => over.length + door.length > 0) => {
    for (let i = 0; i < 100 && !up(session.departures()); i++) session.frame(now += 100);
    return session.departures();
  };
  const run = (ticks: number) => { for (let i = 0; i < ticks; i++) session.frame(now += 100); };
  return { session, until, run };
}
const lost = (text: string) => ({ paid: false, text: `✕ ${text}` });

test('those who never come in are told of at the entrance', () => {
  const full = service();
  queue.forEach(() => guest(full));
  arrival(full, 'late');
  arrival(full, 'later');
  expect(start(full).until().door).toEqual([{ ...lost('Черга повна'), count: 2 }]);

  const stopped = service();
  stopped.seatingStopped = true;
  arrival(stopped, 'late');
  expect(start(stopped).until().door).toEqual([{ ...lost('Повна посадка'), count: 1 }]);

  const board = service();
  board.items.push('chalkboard');
  arrival(board, 'poor', 0);
  expect(start(board).until().door).toEqual([{ ...lost('Задорого'), count: 1 }]);

  const soldOut = service();
  soldOut.items.push('chalkboard');
  soldOut.stopList = [...soldOut.menu];
  arrival(soldOut, 'late');
  expect(start(soldOut).until().door).toEqual([{ ...lost('Прочитано дошку'), count: 1 }]);
});

test.each([
  ['queue', 'Довга черга', { phase: 'queue', tableId: null }],
  ['service', 'Ніхто не підійшов', {}],
] as const)('a guest out of patience (%s) carries the reason out', (_, text, over) => {
  const state = service();
  // Both tables taken up, so the one in line stays there.
  Object.assign(state.tableWares, { 'table-1': 'plate', 'table-2': 'plate' });
  takeWares(state);
  seated(state, { patience: 2, ...over });
  expect(start(state).until().over).toEqual([{ guestId: 'g1-1', ...lost(text) }]);
});

test('a late dish, a refusal and closing each have their own words', () => {
  const late = awaitEggs(service());
  takeWares(late);
  late.guests[0]!.patience = 2;
  expect(start(late).until().over).toEqual([{ guestId: 'g1-1', ...lost('Страва запізнилась') }]);

  const refused = start(takeWares(awaitEggs(service())));
  refused.session.refuseOrder('g1-1');
  expect(refused.session.departures().over).toEqual([{ guestId: 'g1-1', ...lost('Відмова') }]);

  const closing = service();
  closing.skills.push('D05');
  seated(closing, {});
  const early = start(closing);
  early.session.closeEarly();
  expect(early.session.departures().over).toEqual([{ guestId: 'g1-1', ...lost('Зачинено') }]);
});

test.each([
  ['Немає продуктів', 7000, false], ['Задорого', 0, false], ['Прочитано дошку', 7000, true],
] as const)('a seated guest with nothing to order leaves: %s', (text, budgetMinor, autoStop) => {
  const state = service();
  state.batches = [];
  if (autoStop) state.items.push('chalkboard', 'auto-stop-list');
  seated(state, { budgetMinor });
  const { session, until } = start(state);
  session.selectHero('hero-2');
  session.walkTo('table-1');
  expect(until().over).toEqual([{ guestId: 'g1-1', ...lost(text) }]);
});

test('a paid guest carries stars, unlike a lost one, and the sign stays a while at the entrance', () => {
  const state = takeWares(awaitEggs(service()));
  Object.assign(state.guests[0]!, { phase: 'paying', sinceTick: state.tick, quality: 100, greeted: true, cell: { ...desk } });
  const { session, until, run } = start(state);
  session.selectHero('hero-2');
  session.walkTo('cash-desk');
  const signs = until();
  expect(signs.over).toEqual([{ guestId: 'g1-1', paid: true, text: expect.stringMatching(/^✓ \d,\d ★$/) }]);
  // Gone from the room sooner than the sign: it waits at the door, then goes too.
  const { text } = signs.over[0]!;
  until(({ over }) => !over.length);
  expect(session.departures().door).toEqual([{ paid: true, text, count: 1 }]);
  run(DEPARTURE_TICKS);
  expect(session.departures()).toEqual({ over: [], door: [] });
});
