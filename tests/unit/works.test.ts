// Building works and the larger hall they open (TR §3.3 «T27 works»).
import { describe, expect, it } from 'vitest';
import { clockMinutes, step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { demandPlan } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { serviceTicks } from '../../src/core/shift';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { wareOf } from '../../src/core/wares';
import { plated } from './waiting';

const pause = createPauseController();
const HALL = 'larger-hall';
const build: Command = { type: 'START_PROJECT', projectId: HALL };
const next: Command = { type: 'START_NEXT_DAY' };

/** A save and a load; the loaded state must be the saved one. */
function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick}, day ${state.day}, ${state.phase}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

/** The command's refusal, or null once it is taken. */
function order(state: GameState, command: Command): string | null {
  const result = dispatch(state, pause, command);
  return result.accepted ? null : result.reason;
}

function run(state: GameState, until: () => boolean, events: StepEvent[] = []): void {
  for (let i = 0; i < 15_000 && !until(); i++) expect(step(state, pause, events)).toBe(true);
  expect(until()).toBe(true);
}

/** The night of Day 2 with this much in the till. */
function night(cashMinor = 1_000_000): GameState {
  const state = createGameState(1);
  Object.assign(state, { day: 2, phase: 'night', cashMinor, ledger: { openingMinor: cashMinor, entries: [] } });
  return state;
}

const upkeep = (state: GameState) => state.ledger.entries.filter(({ kind }) => kind === 'upkeep').map(({ amountMinor }) => amountMinor);
const tables = (state: GameState) => Object.keys(state.tableWares).length;

/** Buys the hall and lets its five days pass with nobody served; ends in the morning it opens. */
function builtHall(): GameState {
  const state = night();
  expect(order(state, build)).toBeNull();
  for (let day = 0; day < 5; day++) {
    expect(order(state, next)).toBeNull();
    run(state, () => state.phase === 'evening');
    expect(order(state, { type: 'GO_TO_NIGHT' })).toBeNull();
  }
  expect(order(state, next)).toBeNull();
  return state;
}

describe('building works', () => {
  it('are paid at once, count five closings once each and open the hall the next morning', () => {
    let state = night();
    state.skills = ['D03', 'D04', 'D05'];
    expect(order(state, build)).toBeNull();
    expect(state).toMatchObject({ cashMinor: 650_000, works: { projectId: HALL, daysLeft: 5 }, built: [] });
    expect(state.ledger.entries).toMatchObject([{ kind: 'equipment', amountMinor: 350_000, entityId: HALL }]);
    state = reload(state);

    for (let day = 3; day <= 7; day++) {
      expect(order(state, next)).toBeNull();
      expect(order(state, next)).toBe('wrong-phase');
      expect(state).toMatchObject({ day, works: { daysLeft: 8 - day }, built: [] });
      expect(tables(state)).toBe(2);
      // Six hours less a quarter.
      expect(serviceTicks(state)).toBe(5400);
      state = reload(state);
      expect(order(state, { type: 'OPEN_BISTRO' })).toBeNull();
      state = reload(state);
      // A day closed early counts like any other.
      if (day === 4) expect(order(state, { type: 'CLOSE_EARLY' })).toBeNull();
      else {
        state.arrivals = [];
        state.tick = state.phaseStartTick + 5399;
        run(state, () => state.phase !== 'service');
        // 09:00 and four and a half hours.
        expect(state.phase === 'closing' ? clockMinutes(state) : 13 * 60 + 30).toBe(13 * 60 + 30);
      }
      state = reload(state);
      run(state, () => state.phase === 'evening');
      expect(upkeep(state)).toEqual([10_000]);
      expect(state.works!.daysLeft).toBe(7 - day);
      expect(step(state, pause)).toBe(false);
      state = reload(state);
      expect(order(state, { type: 'GO_TO_NIGHT' })).toBeNull();
      expect(state.works!.daysLeft).toBe(7 - day);
      state = reload(state);
    }

    // Finished, not open yet: tomorrow has the whole shift and the guests of six tables.
    expect(state.works).toEqual({ projectId: HALL, daysLeft: 0 });
    expect(order(state, build)).toBe('project-running');
    expect(serviceTicks(state)).toBe(7200);
    // A long menu and the best name would bring more than two tables take in.
    const busy = { ...state, reputation: 10_000, menu: Array<string>(8).fill('tea') };
    expect(demandPlan(busy, 7200).length).toBeGreaterThan(demandPlan({ ...busy, works: null }, 7200).length);

    expect(order(state, next)).toBeNull();
    expect(state).toMatchObject({ day: 8, works: null, built: [HALL] });
    expect(tables(state)).toBe(6);
    state = reload(state);
    run(state, () => state.phase === 'evening');
    expect(upkeep(state)).toEqual([18_000]);
    expect(order(state, { type: 'GO_TO_NIGHT' })).toBeNull();
    expect(order(state, build)).toBe('already-built');
    reload(state);
  });

  it('refuses a second, an unpaid or an unknown project and works outside the night, changing nothing', () => {
    const poor = night(349_999);
    const before = structuredClone(poor);
    expect(order(poor, build)).toBe('not-enough-money');
    expect(order(poor, { type: 'START_PROJECT', projectId: 'terrace' })).toBe('unknown-project');
    expect(poor).toEqual(before);

    const state = night();
    state.phase = 'morning';
    expect(order(state, build)).toBe('wrong-phase');
    state.phase = 'night';
    expect(order(state, build)).toBeNull();
    const paid = structuredClone(state);
    expect(order(state, build)).toBe('project-running');
    expect(state).toEqual(paid);
  });

  it('refuses a save with works or rooms that cannot be', () => {
    const started = night();
    order(started, build);
    const changes: ((state: GameState) => void)[] = [
      state => { state.works!.daysLeft = 6; },
      state => { state.works!.daysLeft = 0; state.phase = 'morning'; },
      state => { state.works!.daysLeft = 3; },
      state => { state.works!.projectId = 'terrace'; },
      state => { state.built = [HALL]; },
      state => { state.works = null; state.built = [HALL]; state.tableWares = builtHall().tableWares; },
      state => { state.tableWares['table-6'] = null; },
    ];
    for (const change of changes) {
      const state = structuredClone(started);
      change(state);
      expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(false);
    }
  });
});

describe('the larger hall', () => {
  it('has no table-6 before it is built', () => {
    const state = createGameState(1);
    state.phase = 'service';
    expect(order(state, { type: 'WALK', characterId: 'hero-2', targetId: 'table-6' })).toBe('unknown-target');
    expect(order(state, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'clear', targetId: 'table-6' })).toBe('nothing-to-clear');
  });

  it('serves a guest at table-6, with a reload on the way', () => {
    let state = builtHall();
    expect(order(state, { type: 'OPEN_BISTRO' })).toBeNull();
    state.arrivals = state.arrivals.slice(0, 1);
    // The other five tables still have their plates on them.
    for (const id of ['table-1', 'table-2', 'table-3', 'table-4', 'table-5']) state.tableWares[id] = 'plate';
    state.wares.plate.clean -= 5;
    const guest = () => state.guests[0]!;
    const walk = (characterId: HeroId, targetId: string) => expect(order(state, { type: 'WALK', characterId, targetId })).toBeNull();
    const arrive = () => run(state, () => !state.characters[1]!.walk);

    run(state, () => guest()?.phase === 'to-table' && guest().cell.y > 7);
    expect(guest().tableId).toBe('table-6');
    state = reload(state);
    run(state, () => guest().phase === 'ordering');
    expect(guest().cell).toEqual({ x: 9, y: 10 });
    expect(order(state, { type: 'WALK', characterId: 'hero-1', targetId: 'table-6' })).toBe('other-hero');

    walk('hero-2', 'table-6');
    run(state, () => state.characters[1]!.cell.y > 7);
    state = reload(state);
    arrive();
    expect(guest().phase).toBe('waiting-food');

    const { dishId } = state.orders[0]!;
    state.pass.push(plated(100, dishId));
    state.wares[wareOf(dishId)].clean -= 1;
    walk('hero-2', 'pass');
    arrive();
    walk('hero-2', 'table-6');
    arrive();
    expect(guest().phase).toBe('eating');
    state = reload(state);
    run(state, () => guest().phase === 'paying');
    walk('hero-2', 'cash-desk');
    arrive();
    expect(state.tally.paid).toBe(1);
    reload(state);
  });
});
