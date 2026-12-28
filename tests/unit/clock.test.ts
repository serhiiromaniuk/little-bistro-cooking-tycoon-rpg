import { startingBatches } from '../../src/core/stock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { step, ticksToActiveMs, ticksToGameMinutes, ticksToGameSeconds } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState, type Phase } from '../../src/core/state';
import { awaitEggs } from './waiting';

function run(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i += 1) step(state, createPauseController());
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('new game state', () => {
  it('starts on day 1 in the morning with both heroes and the seed', () => {
    expect(createGameState(1234)).toEqual({
      seed: 1234,
      rngState: 1234,
      tick: 0,
      day: 1,
      phase: 'morning',
      phaseStartTick: 0,
      activeCharacterId: 'hero-1',
      view: 'focus',
      characters: [
        { id: 'hero-1', cell: { x: 2, y: 3 }, walk: null, task: null, carrying: null },
        { id: 'hero-2', cell: { x: 7, y: 4 }, walk: null, task: null, carrying: null },
      ],
      staff: [],
      training: { taught: [], learning: null },
      assistantPrep: null,
      familyDish: null,
      stations: { stove: null, stove2: null },
      batches: startingBatches(),
      deliveries: [],
      preps: [],
      wroteOff: false,
      works: null,
      built: [],
      dishwasher: null,
      fitted: {},
      wares: { plate: { clean: 6, dirty: 0 }, cup: { clean: 2, dirty: 0 } },
      rack: { plate: 0, cup: 0 },
      drainer: { plate: 0, cup: 0 },
      tableWares: { 'table-1': null, 'table-2': null },
      arrivals: [],
      seatingStopped: false,
      earlyCloseTicks: null,
      shiftHours: 6,
      devShift: null,
      breakTick: null,
      breaks: 0,
      guests: [],
      orders: [],
      pass: [],
      aside: null,
      cashMinor: 90_000,
      reachedBuildMoney: false,
      ledger: { openingMinor: 90_000, entries: [] },
      tally: { arrived: 0, paid: 0, lost: {}, served: {}, servedByStaff: {}, tipsMinor: 0, missing: {}, wasted: {}, helped: {} },
      history: [],
      items: [],
      soldItems: [],
      loan: null,
      menu: ['tea', 'toast', 'fried-eggs'],
      prices: { tea: 3000, toast: 5500, 'fried-eggs': 7000, salad: 7500, pasta: 10000, soup: 8500, pancakes: 9500, 'hot-sandwich': 8500, caprese: 10000, bruschetta: 9500, 'mushroom-pasta': 14000, pizza: 13000,
        'salad-cucumber-basil': 8000, 'soup-water-milk': 9500, 'toast-cheese-mozzarella': 7500, 'pancakes-milk-cream': 11000 },
      stopList: [],
      repairTick: null,
      patchTicks: [],
      reputation: 6500,
      reviews: [],
      growth: { 'hero-1': { level: 1, xp: 0, sp: 0, today: 0 }, 'hero-2': { level: 1, xp: 0, sp: 0, today: 0 } },
      story: { learned: [], opened: [], hints: true },
      newRecipes: { announced: ['tea', 'toast', 'fried-eggs'], seen: ['tea', 'toast', 'fried-eggs'], accepted: [], unbought: false },
      skills: [],
      lab: { sequence: 0, latest: null, book: [] },
      book: { visits: {}, facts: {}, orders: [], totals: {} },
      regular: { loyalty: 3, favorite: null, lastDay: null },
      criticPraiseDay: null,
      bistro: { name: 'Маленьке бістро', floor: 'honey', wall: 'sage' },
      mastery: {},
    });
  });
});

describe('clock (Q01)', () => {
  it.each([
    { ticks: 6000, gameHours: 5, realMinutes: 10 },
    { ticks: 7200, gameHours: 6, realMinutes: 12 },
    { ticks: 12000, gameHours: 10, realMinutes: 20 },
    { ticks: 18000, gameHours: 15, realMinutes: 30 },
  ])('$ticks ticks are $gameHours game hours and $realMinutes real minutes', ({ ticks, gameHours, realMinutes }) => {
    expect(ticksToGameSeconds(ticks)).toBe(gameHours * 3600);
    expect(ticksToGameMinutes(ticks)).toBe(gameHours * 60);
    expect(ticksToActiveMs(ticks)).toBe(realMinutes * 60_000);
  });

  it('spends 600 ticks on the 30 minute morning', () => {
    const state = createGameState(1);

    run(state, 600);

    expect(state.tick).toBe(600);
    expect(state.phase).toBe('service');
    expect(state.phaseStartTick).toBe(600);
    expect(ticksToGameMinutes(state.tick)).toBe(30);
    expect(ticksToActiveMs(state.tick)).toBe(60_000);
  });


  it.each([[1, 6000], [2, 7200], [3, 7200]])('closes on Day %i after %i service ticks', (day, ticks) => {
    const state = createGameState(1);
    state.day = day;
    run(state, 600);
    // One guest who is being served keeps the bistro open past the boundary.
    awaitEggs(state);
    state.arrivals = [];
    state.guests[0]!.patience = 100_000;
    run(state, ticks - 1);
    expect(state.phase).toBe('service');
    run(state, 1);
    expect(state).toMatchObject({ tick: 600 + ticks, phase: 'closing', phaseStartTick: 600 + ticks });
  });

  it('moves a save stopped at the former end of service on to the evening, without a tick', () => {
    const state = createGameState(1);
    Object.assign(state, { tick: 6600, phase: 'service', phaseStartTick: 600 });
    expect(step(state, createPauseController())).toBe(true);
    expect(state).toMatchObject({ tick: 6600, phase: 'evening', phaseStartTick: 6600 });
    expect(step(state, createPauseController())).toBe(false);
    expect(dispatch(state, createPauseController(), { type: 'WALK', characterId: 'hero-1', targetId: 'fridge' })).toMatchObject({ accepted: false, reason: 'wrong-phase' });
  });

  it('continues a save stopped at the old morning boundary', () => {
    const state = createGameState(1);
    state.tick = 600;
    expect(step(state, createPauseController())).toBe(true);
    expect(state).toMatchObject({ tick: 601, phase: 'service', phaseStartTick: 600 });
  });

  it('turns a game minute only on every 20th tick', () => {
    expect([0, 19, 20, 39, 40].map(ticksToGameMinutes)).toEqual([0, 0, 1, 1, 2]);
  });

  it.each<Phase>(['morning', 'service'])('advances one tick per step in %s', (phase) => {
    const state = createGameState(1);
    state.phase = phase;

    expect(step(state, createPauseController())).toBe(true);
    expect(state).toEqual({ ...createGameState(1), phase, tick: 1 });
  });

  it('advances one tick per step in closing while a guest is left', () => {
    const state = awaitEggs(createGameState(1));
    state.phase = 'closing';

    expect(step(state, createPauseController())).toBe(true);
    expect(state).toMatchObject({ phase: 'closing', tick: 1 });
  });

  it('advances a walk by the tick it steps', () => {
    const state = createGameState(1);
    state.characters[0]!.walk = { targetId: 'stove', path: [{ x: 3, y: 3 }], stepTicks: 0 };

    run(state, 1);

    expect(state.tick).toBe(1);
    expect(state.characters[0]!.walk?.stepTicks).toBe(1);
  });

  it.each<Phase>(['evening', 'night'])('leaves the state untouched in %s', (phase) => {
    const state = createGameState(1);
    state.phase = phase;

    expect(step(state, createPauseController())).toBe(false);
    expect(state).toEqual({ ...createGameState(1), phase });
  });

  it('continues the same way after a JSON round trip, without a wall clock', () => {
    const state = createGameState(987654321);
    vi.stubGlobal('Date', undefined);
    vi.stubGlobal('performance', undefined);
    run(state, 250);

    const restored = JSON.parse(JSON.stringify(state)) as GameState;
    expect(restored).toStrictEqual(state);

    run(state, 350);
    run(restored, 350);
    expect(restored).toStrictEqual(state);
    expect(restored.tick).toBe(600);
  });
});

describe('opening the bistro', () => {
  it('starts service at the current tick, keeps work in progress and ignores a second opening', () => {
    const state = createGameState(42);
    run(state, 123);
    state.characters[0]!.walk = { targetId: 'stove', path: [{ x: 3, y: 3 }], stepTicks: 1 };
    const walk = structuredClone(state.characters[0]!.walk);
    const pause = createPauseController();
    expect(dispatch(state, pause, { type: 'OPEN_BISTRO' })).toMatchObject({ accepted: true, changed: true, events: [{ type: 'BISTRO_OPENED' }] });
    expect(state).toMatchObject({ phase: 'service', phaseStartTick: 123, tick: 123 });
    expect(state.arrivals).toHaveLength(8);
    expect(state.arrivals[0]!.tick).toBe(143);
    expect(state.characters[0]!.walk).toEqual(walk);
    const opened = structuredClone(state);
    expect(dispatch(state, pause, { type: 'OPEN_BISTRO' })).toMatchObject({ accepted: false, reason: 'wrong-phase', changed: false });
    expect(state).toEqual(opened);
  });

  it('does not open while paused and matches the automatic transition for the same tick and seed', () => {
    const state = createGameState(123);
    const pause = createPauseController();
    dispatch(state, pause, { type: 'PAUSE' });
    expect(dispatch(state, pause, { type: 'OPEN_BISTRO' })).toMatchObject({ accepted: false, reason: 'paused' });
    expect(state).toEqual(createGameState(123));
    dispatch(state, pause, { type: 'RESUME' });
    state.tick = 600;
    const automatic = structuredClone(state);
    expect(dispatch(state, pause, { type: 'OPEN_BISTRO' }).accepted).toBe(true);
    step(automatic, pause);
    step(state, pause);
    // Only the tap itself teaches the player where «Відкрити» is.
    automatic.story.learned.push('open');
    expect(state).toEqual(automatic);
  });
});

it('displays the phase clock at boundaries and when opening early', async () => {
  const { clockMinutes } = await import('../../src/core/clock');
  const state = createGameState(1);
  expect(clockMinutes(state)).toBe(510);
  state.tick = 200;
  expect(clockMinutes(state)).toBe(520);
  dispatch(state, createPauseController(), { type: 'OPEN_BISTRO' });
  expect(clockMinutes(state)).toBe(540);
  state.tick += 6000;
  expect(clockMinutes(state)).toBe(840);
  state.phase = 'closing'; state.phaseStartTick = state.tick;
  expect(clockMinutes(state)).toBe(840);
  state.tick += 600;
  expect(clockMinutes(state)).toBe(870);
  state.phase = 'evening'; expect(clockMinutes(state)).toBeNull();
  state.phase = 'night'; expect(clockMinutes(state)).toBeNull();
  state.day = 2; state.phase = 'closing'; state.phaseStartTick = state.tick;
  expect(clockMinutes(state)).toBe(900);
});
