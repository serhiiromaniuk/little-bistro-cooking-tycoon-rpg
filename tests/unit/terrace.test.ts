// «Тераса», the second project (GDD §10): two tables outside that rain and frost close.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { validateProjects } from '../../scripts/validate-content';
import { guestTypes } from '../../src/content/guests';
import { findProject, projects, type Project } from '../../src/content/projects';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { districtOf, DISTRICT_FROM_DAY, weatherOf } from '../../src/core/district';
import { dayForecast, fullPatience } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { roomOf } from '../../src/core/room';
import { createGameState, heroStartCells, inHomeZone, type GameState } from '../../src/core/state';
import { closedTables } from '../../src/core/works';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { DistrictBulletin } from '../../src/ui/DistrictBulletin';

const pause = createPauseController();
const SEED = 1;
const OUTSIDE = ['table-7', 'table-8'];

/** The first day from `from` on whose weather is one of these. */
function dayOf(kinds: readonly string[], from = DISTRICT_FROM_DAY): number {
  for (let day = from; ; day++) if (kinds.includes(weatherOf(SEED, day).id)) return day;
}
const rainy = dayOf(['rain']), frosty = dayOf(['frost']), dry = dayOf(['clear', 'sunny', 'heat']);

/** A save and a load; the loaded state must be the saved one. */
function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick}, day ${state.day}, ${state.phase}`);
  expect(result.snapshot.state).toEqual(state);
  // The order of the tables decides which one is cleared first, so it survives a load too.
  expect(Object.keys(result.snapshot.state.tableWares)).toEqual(Object.keys(state.tableWares));
  return result.snapshot.state;
}

function order(state: GameState, command: Command): string | null {
  const result = dispatch(state, pause, command);
  return result.accepted ? null : result.reason;
}

function run(state: GameState, until: () => boolean): void {
  for (let i = 0; i < 20_000 && !until(); i++) expect(step(state, pause)).toBe(true);
  expect(until()).toBe(true);
}

/** Buys a project at night and lets its days pass with nobody served; ends in the morning it opens. */
function build(state: GameState, projectId: string): GameState {
  expect(order(state, { type: 'START_PROJECT', projectId })).toBeNull();
  state = reload(state);
  for (let day = 0; day < findProject(projectId)!.days; day++) {
    expect(order(state, { type: 'START_NEXT_DAY' })).toBeNull();
    expect(state.built).not.toContain(projectId);
    state = reload(state);
    run(state, () => state.phase === 'evening');
    expect(order(state, { type: 'GO_TO_NIGHT' })).toBeNull();
  }
  expect(order(state, { type: 'START_NEXT_DAY' })).toBeNull();
  expect(state.built).toContain(projectId);
  return reload(state);
}

function night(): GameState {
  const state = createGameState(SEED);
  Object.assign(state, { day: 2, phase: 'night', cashMinor: 1_000_000, ledger: { openingMinor: 1_000_000, entries: [] } });
  return state;
}

/** A morning of `day` with these projects built long ago. */
function morning(day: number, built: string[]): GameState {
  const state = createGameState(SEED);
  state.day = day;
  state.built = built;
  state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
  return state;
}

/** Opens to more students than there are tables, faster than any of them gets tired. */
function crowd(state: GameState): GameState {
  expect(order(state, { type: 'OPEN_BISTRO' })).toBeNull();
  state.arrivals = Array.from({ length: 6 }, (_, i) => ({ id: `g${state.day}-${i + 1}`, tick: state.tick + 1 + i * 30, type: 'student' as const, budgetMinor: guestTypes.find(type => type.id === 'student')!.budgetMax, returnsDishes: true, patience: fullPatience('student', state.day) }));
  run(state, () => !state.arrivals.length);
  run(state, () => state.guests.every(guest => guest.phase !== 'to-table' && !guest.path.length));
  return state;
}
const seatsTaken = (state: GameState) => state.guests.flatMap(guest => guest.tableId ? [guest.tableId] : []).sort();

describe('building the terrace', () => {
  it.each([['larger-hall', 'terrace'], ['terrace', 'larger-hall']])('works with %s first and %s second, one at a time', (first, second) => {
    let state = night();
    expect(order(state, { type: 'START_PROJECT', projectId: first })).toBeNull();
    expect(order(state, { type: 'START_PROJECT', projectId: second })).toBe('project-running');
    Object.assign(state, night());
    state = build(state, first);
    run(state, () => state.phase === 'evening');
    expect(order(state, { type: 'GO_TO_NIGHT' })).toBeNull();
    state = build(state, second);

    expect(state.built).toEqual([first, second]);
    expect(Object.keys(state.tableWares)).toEqual(['table-1', 'table-2', 'table-3', 'table-4', 'table-5', 'table-6', ...OUTSIDE]);
    expect(roomOf(state).layout).toEqual(roomOf({ built: [second, first] }).layout);
  });

  it('lies outside the hall, where guests and Mira walk and Lev does not', () => {
    const { layout, paths } = roomOf({ built: ['terrace'] });
    for (const id of OUTSIDE) {
      const seat = layout.guestCells.seats[id]!;
      expect(seat.x).toBeGreaterThanOrEqual(12);
      expect(paths.findPath(layout.guestCells.door, seat, 'dining')).not.toBeNull();
      expect(paths.findPath(seat, layout.guestCells.desk, 'dining')).not.toBeNull();
      expect(paths.pathToEntry(heroStartCells['hero-2'], id, 'dining')).not.toBeNull();
      expect(paths.pathToEntry(heroStartCells['hero-1'], id, 'kitchen')).toBeNull();
      expect(inHomeZone('hero-2', seat)).toBe(true);
      expect(inHomeZone('hero-1', seat)).toBe(false);
    }
  });
});

describe('the weather and the terrace', () => {
  it('closes it in rain and frost only, and never in the quiet first week', () => {
    for (let day = 1; day <= 80; day++) {
      const { weather } = districtOf(SEED, day);
      expect(weatherOf(SEED, day)).toBe(weather);
      expect(closedTables({ built: ['terrace'], seed: SEED, day })).toEqual(weather.id === 'rain' || weather.id === 'frost' ? OUTSIDE : []);
      if (day < DISTRICT_FROM_DAY) expect(weather.id).toBe('clear');
    }
    expect(closedTables({ built: ['larger-hall'], seed: SEED, day: rainy })).toEqual([]);
  });

  it('seats a guest outside on a dry day, through a reload', () => {
    const state = crowd(morning(dry, ['terrace']));
    expect(seatsTaken(state)).toEqual(['table-1', 'table-2', ...OUTSIDE]);
    expect(reload(state).guests.find(guest => guest.tableId === 'table-7')!.cell).toEqual(roomOf(state).layout.guestCells.seats['table-7']);
  });

  it.each([['rain', rainy], ['frost', frosty]] as const)('seats nobody outside in %s, through a reload', (_, day) => {
    let state = crowd(morning(day, ['terrace']));
    expect(seatsTaken(state)).toEqual(['table-1', 'table-2']);
    expect(state.guests.filter(guest => guest.phase === 'queue')).toHaveLength(3);
    state = reload(state);
    for (let i = 0; i < 500; i++) step(state, pause);
    expect(seatsTaken(state)).toEqual(['table-1', 'table-2']);
  });

  it('keeps the tables of the larger hall open in rain', () => {
    expect(seatsTaken(crowd(morning(rainy, ['larger-hall', 'terrace'])))).toEqual(['table-1', 'table-2', 'table-3', 'table-4', 'table-5', 'table-6']);
  });

  it('refuses a save with a guest at a closed table', () => {
    const state = crowd(morning(dry, ['terrace']));
    state.day = rainy;
    for (const list of [state.guests, state.arrivals]) list.forEach((guest, i) => { guest.id = `g${rainy}-${i + 1}`; });
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: false });
  });

  it('draws its own guests in good weather and nobody when closed', () => {
    const total = (day: number, built: string[]) => dayForecast(morning(day, built), 7200).total;
    for (const hall of [[], ['larger-hall']]) {
      expect(total(dry, [...hall, 'terrace'])).toBeGreaterThan(total(dry, hall) * 1.1);
      expect(total(rainy, [...hall, 'terrace'])).toBe(total(rainy, hall));
      expect(total(frosty, [...hall, 'terrace'])).toBe(total(frosty, hall));
    }
    // Works done tonight already count for tomorrow, whose weather decides.
    const tonight = { ...morning(dry, []), works: { projectId: 'terrace', daysLeft: 0 } };
    expect(dayForecast(tonight, 7200).total).toBe(total(dry, ['terrace']));
  });

  it('says so in the bulletin the night before and in the morning', () => {
    const bulletin = (day: number, finished: string[], morning = false) =>
      renderToStaticMarkup(createElement(DistrictBulletin, { seed: SEED, day, items: [], finished, morning }));
    expect(bulletin(rainy, ['terrace'])).toContain('Тераса завтра зачинена: дощ.');
    expect(bulletin(frosty, ['terrace'], true)).toContain('Тераса сьогодні зачинена: мороз.');
    expect(bulletin(dry, ['terrace'])).not.toContain('зачинена');
    expect(bulletin(rainy, [])).not.toContain('Тераса');
  });
});

describe('the whole room', () => {
  // The stress scene draws 20 guests (TR §6.1); the terrace must not let a real house outgrow it.
  it('holds no more guests than the stress scene', () => {
    const { seats, queue } = roomOf({ built: projects.map(({ id }) => id) }).layout.guestCells;
    expect(Object.keys(seats).length + queue.length).toBeLessThanOrEqual(20);
  });
});

describe('terrace validation', () => {
  const terrace = findProject('terrace')!;
  const with_ = (changes: Partial<Project>) => validateProjects(projects.map(project => project === terrace ? { ...terrace, ...changes } : project));

  it('refuses one away from the hall, over new floor, or closed by unknown weather', () => {
    expect(with_({ adds: { ...terrace.adds, floor: { ...terrace.adds.floor, x: 13 } } })).toContain('terrace: the terrace must lie beside the hall, outside it');
    expect(with_({ adds: { ...terrace.adds, floor: { zone: 'terrace', x: 8, y: 8, w: 3, h: 3 } } })).toContain('larger-hall+terrace: the terrace lies on new floor');
    expect(with_({ closedIn: ['snow'] })).toContain('terrace: unknown weather snow');
  });
});
