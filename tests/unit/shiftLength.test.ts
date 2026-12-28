// The length of the day and Lev's budget in it (TR §3.3 «T26 shifts»).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { clockMinutes, step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { eveningReport, loanOffered } from '../../src/core/day';
import { flow } from '../../src/core/demand';
import { demandPlan, planDay } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { dayScores, reputationAfter } from '../../src/core/reviews';
import { nextStep } from '../../src/core/recipes';
import { budgetLeftTicks, isSpent, kitchenCoverage, serviceTicks, shiftOf, type ShiftHours } from '../../src/core/shift';
import { heatOf } from '../../src/core/heat';
import { startQueued } from '../../src/core/tasks';
import { createGameState, type GameState } from '../../src/core/state';
import { explanationOf, hintOf, wareHint } from '../../src/core/story';
import { lessons } from '../../src/content/story';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { ShiftTab } from '../../src/ui/ShiftTab';
import { toll } from '../../src/ui/SkillTab';
import { findSkill } from '../../src/content/skills';
import { awaitEggs, awaitToast, pan, plated, raw, takeWares } from './waiting';

const pause = createPauseController();
const HOUR = 1200;

/** A save and a load; the loaded state must be the saved one. */
function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(`${result.reason} at tick ${state.tick} in ${state.phase}`);
  expect(result.snapshot.state).toEqual(state);
  return result.snapshot.state;
}

function run(state: GameState, until: (state: GameState) => boolean): StepEvent[] {
  const events: StepEvent[] = [];
  for (let i = 0; i < 15_000 && !until(state); i++) expect(step(state, pause, events)).toBe(true);
  expect(until(state)).toBe(true);
  return events;
}

/** The command's refusal, or null once it is taken. */
function order(state: GameState, command: Command): string | null {
  const result = dispatch(state, pause, command);
  return result.accepted ? null : result.reason;
}

const pickup: Command = { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' };
const stove: Command = { type: 'WALK', characterId: 'hero-1', targetId: 'stove' };
const wash: Command = { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' };
const assemble: Command = { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'assemble' };
const skipped = (events: readonly (StepEvent | DomainEvent)[]) => events.flatMap(event => event.type === 'ACTION_SKIPPED' ? [event.reason] : []);

/** Day 5 in service on an eight-hour shift, this far into it, with F11 and F12 learned. */
function longDay(elapsed: number): GameState {
  const state = createGameState(1);
  Object.assign(state, { day: 5, phase: 'service', tick: elapsed, shiftHours: 8, breaks: 3, skills: ['F11', 'F12'] });
  return state;
}

type Played = StepEvent | DomainEvent;

/** Plays by the game's own hints, both heroes' work left passive, until the condition holds. */
function play(state: GameState, until: (state: GameState, events: Played[]) => boolean, kitchen = true): Played[] {
  const events: Played[] = [];
  const send = (command: Command) => {
    const result = dispatch(state, pause, command);
    expect(result, `${command.type} at tick ${state.tick}`).toMatchObject({ accepted: true });
    events.push(...result.events);
  };
  for (let i = 0; i < 20_000 && !until(state, events); i++) {
    const hint = i % 5 ? null : hintOf({ ...state, story: { learned: [], opened: [], hints: true } });
    if (hint?.characterId && (kitchen || hint.characterId !== 'hero-1')) {
      const { characterId, targetId, operationId, lessonId } = hint;
      if (lessonId === 'discard' && !targetId) send({ type: 'DISCARD_FOOD', characterId });
      else send(operationId ? { type: 'ASSIGN_TASK', characterId, targetId: targetId!, operationId } : { type: 'WALK', characterId, targetId: targetId! });
    }
    expect(step(state, pause, events as StepEvent[])).toBe(true);
  }
  expect(until(state, events)).toBe(true);
  return events;
}

const toEvening = (state: GameState) => play(state, ({ phase }) => phase === 'evening');

/** The evening report against what the day's events paid and said, and against the till. */
function reconciled(state: GameState, events: readonly Played[]) {
  const report = eveningReport(state);
  const paid = events.flatMap(event => event.type === 'ORDER_PAID' ? [event.priceMinor + (event.tipMinor ?? 0)] : []);
  expect(report.tally.paid).toBe(paid.length);
  expect(report.revenueMinor).toBe(paid.reduce((sum, amount) => sum + amount, 0));
  expect(report.closingMinor).toBe(state.cashMinor);
  expect(report.closingMinor).toBe(report.openingMinor + report.revenueMinor + report.resaleMinor + report.loanMinor
    - report.purchasesMinor - report.equipmentMinor - report.upkeepMinor - report.repairMinor - report.wagesMinor - report.repaymentMinor);
  expect(report.resultMinor).toBe(report.revenueMinor - report.cogsMinor - report.wasteMinor - report.upkeepMinor - report.repairMinor - report.wagesMinor);
  expect(report.groups.reduce((sum, group) => sum + group.count, 0)).toBe(state.reviews.length);
  expect(report.reviewCount).toBe(state.reviews.length + Number(report.closedEarly));
  expect(report.reputation).toBe(reputationAfter(report.reputationBefore, dayScores(state.reviews, report.closedEarly)));
  return report;
}

function send(state: GameState, ...commands: Command[]) {
  for (const command of commands) expect(order(state, command), command.type).toBeNull();
}

const basket = (counts: Record<string, number>): Command => ({ type: 'BUY_STOCK', supplierId: 'market',
  lines: Object.entries(counts).map(([ingredientId, count]) => ({ ingredientId, count }) as never) });

it('works a staffed 15-hour day, then comes back from an early close and a short wage', () => {
  let state = createGameState(3);
  Object.assign(state, { day: 5, phase: 'night', skills: ['F07', 'F09', 'F10', 'D03', 'D04', 'D05', 'D11'], wroteOff: true, cashMinor: 150_000 });
  state.ledger.openingMinor = state.cashMinor;
  send(state, { type: 'HIRE_WORKER', workerId: 'cook-1' }, { type: 'HIRE_WORKER', workerId: 'helper-1' }, { type: 'HIRE_WORKER', workerId: 'assistant-1' },
    { type: 'SET_MENU', dishIds: ['tea', 'toast', 'fried-eggs'] }, { type: 'SET_SHIFT_HOURS', hours: 15 },
    basket({ tea: 20, water: 20, eggs: 4, butter: 4 }),
    { type: 'START_NEXT_DAY' }, { type: 'OPEN_BISTRO' });
  expect(serviceTicks(state)).toBe(15 * HOUR);
  expect(state.arrivals.length).toBeGreaterThan(demandPlan(state, 6 * HOUR).length);

  const early = play(state, isSpent);
  expect(state.tick - state.phaseStartTick).toBe(6 * HOUR);
  state = reload(state);
  expect(budgetLeftTicks(state)).toBe(0);
  const opened = state.phaseStartTick;
  const late = toEvening(state);
  expect(state.tick - opened).toBeGreaterThanOrEqual(15 * HOUR);
  // What Lev had in hand he may still finish; after that everything served is Ostap's.
  const served = late.flatMap(event => event.type === 'FOOD_SERVED' ? [event] : []);
  expect(served.length).toBeGreaterThan(3);
  expect(served.slice(-3).every(event => event.byStaff)).toBe(true);
  expect(late.filter(event => event.type === 'WORKER_DONE' && event.workerId === 'cook-1').length).toBeGreaterThan(3);
  expect(late.filter(event => event.type === 'ORDER_PAID' && event.characterId === 'hero-2').length).toBeGreaterThan(3);
  const long = reconciled(state, [...early, ...late]);
  expect(long.wagesMinor).toBe(50_000);
  expect(long.shifts).toEqual([{ workerId: 'cook-1', short: false }, { workerId: 'helper-1', short: false }, { workerId: 'assistant-1', short: false }]);

  // The till goes on comforts and on pasta nobody has on the menu.
  send(state, { type: 'GO_TO_NIGHT' }, ...['record-player', 'chalkboard', 'comfy-chairs', 'lamp', 'plant'].map(itemId => ({ type: 'BUY_ITEM' as const, itemId })));
  send(state, basket({ pasta: Math.floor(state.cashMinor / 1800) }), { type: 'START_NEXT_DAY' }, { type: 'OPEN_BISTRO' });
  const morning = play(state, (_, events) => events.some(event => event.type === 'ORDER_PAID'));
  send(state, { type: 'CLOSE_EARLY' });
  const short = reconciled(state, [...morning, ...toEvening(state)]);
  expect(short.closedEarly).toBe(true);
  expect(short.reputation).toBeLessThan(short.reputationBefore);
  expect(short.shifts).toEqual([{ workerId: 'cook-1', short: true }, { workerId: 'helper-1', short: true }, { workerId: 'assistant-1', short: true }]);
  expect(short.wagesMinor).toBeLessThan(50_000);
  expect(state.cashMinor).toBe(0);
  expect(state.staff.map(worker => worker.works)).toEqual([false, false, false]);

  send(state, { type: 'GO_TO_NIGHT' });
  expect(shiftOf(state)).toBe(6);
  expect(order(state, { type: 'SET_SHIFT_HOURS', hours: 15 })).toBe('shift-too-long');
  expect(loanOffered(state)).toBe(true);
  send(state, { type: 'TAKE_LOAN' }, basket({ tea: 8, water: 8, bread: 6, cheese: 6, eggs: 6, butter: 6 }), { type: 'START_NEXT_DAY' });
  state = reload(state);
  send(state, { type: 'OPEN_BISTRO' });
  expect(serviceTicks(state)).toBe(6 * HOUR);
  const alone = toEvening(state);
  expect(alone.filter(event => event.type === 'ORDER_PAID').length).toBeGreaterThan(3);
  expect(alone.some(event => event.type === 'WORKER_DONE')).toBe(false);
  const resumed = reconciled(state, alone);
  expect(resumed).toMatchObject({ wagesMinor: 0, shifts: [], debtMinor: 40_000 });
  expect(resumed.resultMinor).toBeGreaterThan(0);

  // The chosen 15 hours come back with the cook.
  send(state, { type: 'GO_TO_NIGHT' }, { type: 'SET_SHIFT', workerId: 'cook-1', works: true }, { type: 'SET_SHIFT', workerId: 'helper-1', works: true }, { type: 'SET_SHIFT', workerId: 'assistant-1', works: true });
  expect(shiftOf(state)).toBe(15);
  send(state, basket({ tea: 6, water: 6, bread: 3, cheese: 3, eggs: 3, butter: 3 }), { type: 'START_NEXT_DAY' }, { type: 'OPEN_BISTRO' });
  expect(serviceTicks(state)).toBe(15 * HOUR);
  const back = play(state, (_, events) => events.some(event => event.type === 'FOOD_SERVED' && !!event.byStaff), false);
  expect(back.some(event => event.type === 'FOOD_SERVED' && event.byStaff)).toBe(true);
});

it('keeps Ostap on plates once every cup is dirty and nobody on the shift washes', () => {
  const state = createGameState(3);
  Object.assign(state, { day: 5, phase: 'night', skills: ['F07', 'F09', 'F10'], wroteOff: true, cashMinor: 150_000 });
  state.ledger.openingMinor = state.cashMinor;
  send(state, { type: 'HIRE_WORKER', workerId: 'cook-1' }, { type: 'SET_MENU', dishIds: ['tea', 'toast', 'fried-eggs'] },
    { type: 'SET_SHIFT_HOURS', hours: 15 }, basket({ tea: 18, water: 18, bread: 20, cheese: 20, eggs: 20, butter: 20 }),
    { type: 'START_NEXT_DAY' }, { type: 'OPEN_BISTRO' });
  play(state, isSpent);
  const late = play(state, ({ phase }) => phase !== 'service');
  expect(state.wares.cup.clean).toBe(0);
  const stuck = state.staff[0]!.carrying;
  expect(stuck && nextStep(stuck)).toBeFalsy();
  const served = late.flatMap(event => event.type === 'FOOD_SERVED' ? [event] : []);
  // He served four of these before, holding a tea for the rest of the day.
  expect(served.filter(event => event.byStaff).length).toBeGreaterThan(6);
  reload(state);
});

it('throws out a dish Ostap can no longer plate, and only then', () => {
  const state = createGameState(1);
  Object.assign(state, { day: 5, phase: 'night', skills: ['F07', 'F09', 'F10', 'D11'], wroteOff: true });
  send(state, { type: 'HIRE_WORKER', workerId: 'cook-1' });
  Object.assign(state, { phase: 'service', tick: 7 * HOUR, shiftHours: 15 });
  awaitEggs(state);
  state.wares.cup = { clean: 0, dirty: 2 };
  state.staff[0]!.carrying = { ...raw('tea'), stepsDone: 2, doneness: 100, byStaff: true };
  const held = state.staff[0]!.carrying;
  // While Lev still washes, or a washer is on the shift with the cups at the sink, the tea waits.
  for (const waiting of [{ ...structuredClone(state), tick: HOUR }, structuredClone(state)]) {
    if (waiting.tick > HOUR) send({ ...waiting, phase: 'night' }, { type: 'HIRE_WORKER', workerId: 'assistant-1' });
    step(waiting, pause);
    expect(waiting.staff[0]!.carrying).toEqual(held);
  }
  step(state, pause);
  expect(state.staff[0]!.carrying).toBeNull();
  expect(state.ledger.entries.at(-1)).toMatchObject({ kind: 'waste', amountMinor: held.costMinor });
  run(state, ({ pass }) => pass.length > 0);
  expect(state.pass[0]!.dishId).toBe('fried-eggs');
});

it('says on the shift screen who washes after Lev, or that nobody will', () => {
  const state = createGameState(1);
  Object.assign(state, { day: 5, phase: 'night', skills: ['F07', 'F09', 'F10', 'D11'], wroteOff: true, menu: ['tea', 'toast'] });
  send(state, { type: 'HIRE_WORKER', workerId: 'cook-1' });
  const screen = () => renderToStaticMarkup(createElement(ShiftTab, { data: { ...state, pending: false } as never, session: {} as never }));
  expect(screen()).toContain('Далі сам готує Остап. Мити посуд тоді нікому');
  send(state, { type: 'HIRE_WORKER', workerId: 'assistant-1' });
  expect(screen()).toContain('Далі сам готує Остап. Носити посуд до мийки тоді нікому.');
  send(state, { type: 'HIRE_WORKER', workerId: 'helper-1' });
  expect(screen()).toContain('Далі сам готує Остап. Посуд носить Тарас, миє Оля.');
  expect(screen()).not.toContain('нікому');
});

describe('the length of the day', () => {
  it('requires one working cook to know the entire menu for late shifts, and falls back when coverage changes', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 5, phase: 'night', skills: ['F07', 'F09', 'F10'], wroteOff: true, menu: ['tea', 'toast', 'salad'] });
    expect(order(state, { type: 'HIRE_WORKER', workerId: 'cook-1' })).toBeNull();
    expect(kitchenCoverage(state)[0]!.missing).toEqual(['salad']);
    expect(order(state, { type: 'SET_SHIFT_HOURS', hours: 13 })).toBe('shift-too-long');
    const warning = renderToStaticMarkup(createElement(ShiftTab, { data: { ...state, pending: false } as never, session: {} as never }));
    expect(warning).toContain('Кухар ще не знає страви з меню: Остап:');
    expect(warning).toContain('Овочевий салат');
    state.training.taught.push('salad');
    expect(order(state, { type: 'SET_SHIFT_HOURS', hours: 13 })).toBeNull();
    expect(serviceTicks(state)).toBe(15_600);
    expect(order(state, { type: 'SET_SHIFT_HOURS', hours: 15 })).toBeNull();
    expect(shiftOf(reload(state))).toBe(15);
    state.menu.push('soup');
    expect(shiftOf(state)).toBe(10);
    state.menu.pop();
    expect(shiftOf(state)).toBe(15);
    state.staff[0]!.works = false;
    expect(shiftOf(state)).toBe(6);
  });

  it('runs all 18,000 ticks to midnight, survives reload and applies construction consistently', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 5, phase: 'night', skills: ['F07', 'F09', 'F10'], wroteOff: true, menu: ['tea', 'toast'], cashMinor: 100_000 });
    state.ledger.openingMinor = state.cashMinor;
    expect(order(state, { type: 'HIRE_WORKER', workerId: 'cook-1' })).toBeNull();
    expect(order(state, { type: 'SET_SHIFT_HOURS', hours: 15 })).toBeNull();
    state.phase = 'morning';
    expect(order(state, { type: 'OPEN_BISTRO' })).toBeNull();
    state.arrivals = [];
    for (let i = 0; i < 17_999; i++) step(state, pause);
    expect(state.phase).toBe('service');
    expect(clockMinutes(state)).toBe(23 * 60 + 59);
    const loaded = reload(state);
    awaitEggs(loaded);
    step(loaded, pause);
    expect(loaded.phase).toBe('closing');
    expect(clockMinutes(reload(loaded))).toBe(0);
    state.works = { projectId: 'larger-hall', daysLeft: 1 };
    expect(serviceTicks(state)).toBe(13_500);
  });
  it.each([[4, 4800, 13], [6, 7200, 15], [8, 9600, 17], [10, 12_000, 19]] as const)('closes a %i-hour shift after %i ticks, at %i:00', (hours, ticks, closes) => {
    const state = createGameState(1);
    Object.assign(state, { day: 5, shiftHours: hours, breaks: 3, skills: ['F11', 'F12', 'F13'] });
    expect(serviceTicks(state)).toBe(ticks);
    dispatch(state, pause, { type: 'OPEN_BISTRO' });
    expect(state.arrivals).toHaveLength(demandPlan(state, ticks).length);
    // The last one may be a little late, as any guest.
    expect(state.arrivals.at(-1)!.tick).toBeLessThan(ticks + 200);
    // With somebody waiting, closing has a clock to show.
    state.arrivals = [];
    awaitEggs(state);
    state.tick = ticks - 1;
    expect(clockMinutes(state)).toBe(closes * 60 - 1);
    step(state, pause);
    expect(state.phase).toBe('closing');
    expect(clockMinutes(reload(state))).toBe(closes * 60);
  });

  it('keeps Day 1 at its five hours, whatever is chosen', () => {
    const state = createGameState(1);
    Object.assign(state, { shiftHours: 4 });
    expect(serviceTicks(state)).toBe(5 * HOUR);
  });

  it('brings the guests of the evening wave to a long day', () => {
    const offsets = demandPlan(createGameState(1), 10 * HOUR);
    const between = (from: number, to: number) => offsets.filter(tick => tick > from * HOUR && tick <= to * HOUR).length;
    // 18:00–19:00 against 16:00–18:00: twice the flow in half the time.
    expect(flow(65, 3, 18 * 60)).toBe(2 * flow(65, 3, 17 * 60));
    expect(between(9, 10)).toBeGreaterThan(between(8, 9));
    expect(offsets.slice(0, demandPlan(createGameState(1), 6 * HOUR).length)).toEqual(demandPlan(createGameState(1), 6 * HOUR));
  });

  it('is chosen at night from what Lev can last, the break counted', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 4, phase: 'night' });
    const choose = (hours: number) => order(state, { type: 'SET_SHIFT_HOURS', hours });
    expect([4, 8, 10, 5].map(choose)).toEqual([null, 'shift-too-long', 'shift-too-long', 'unknown-shift']);
    state.skills = ['F11'];
    expect(choose(8)).toBe('shift-too-long');
    Object.assign(state, { skills: ['F11', 'F12'], breaks: 3 });
    expect([8, 10].map(choose)).toEqual([null, 'shift-too-long']);
    state.skills.push('F13');
    expect(choose(10)).toBeNull();
    expect(reload(state).shiftHours).toBe(10);
    expect(order({ ...state, phase: 'service' }, { type: 'SET_SHIFT_HOURS', hours: 4 })).toBe('wrong-phase');
  });

  it('falls to the longest allowed while the chosen one is out of reach', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 4, phase: 'night', shiftHours: 10 as ShiftHours });
    expect(shiftOf(state)).toBe(6);
    Object.assign(state, { skills: ['F11', 'F12'], breaks: 3 });
    expect(serviceTicks(reload(state))).toBe(8 * HOUR);
    const data = { ...createGameState(1), day: 4, shiftHours: 10 as const, skills: ['F11', 'F12'], pending: false };
    const html = renderToStaticMarkup(createElement(ShiftTab, { data: data as never, session: {} as never }));
    expect(html).toContain('Обрано 10 год, але зараз Лев стільки не витягне: зміна триватиме 8 год.');
    expect(html).toContain('Потрібна навичка «Здоровий темп».');
    expect(html).toContain('Лев відпрацює о 16:00, з перервою — о 16:45.');
  });
});

describe('Lev’s budget', () => {
  it.each(['drainer', 'dishwasher'] as const)('lets spent Lev stack clean plates from the %s without Olia', source => {
    let state = longDay(7 * HOUR);
    state.arrivals = [];
    state.story.learned = ['open', 'order', 'tea', 'load', 'take', 'plate', 'pass', 'serve', 'pay', 'clear', 'rack'];
    state.items.push('dishwasher');
    state.wares.plate = { clean: 0, dirty: 1 };
    if (source === 'drainer') state.drainer.plate = 5;
    else state.dishwasher = { plate: 5, cup: 0, remaining: 0 };
    awaitEggs(state);
    expect(isSpent(state)).toBe(true);
    expect(wareHint(state)).toBe('sink');
    expect(hintOf(state)).toEqual({ lessonId: 'wash', characterId: 'hero-1', targetId: 'sink', operationId: 'wash' });
    expect(order(state, { type: 'WALK', characterId: 'hero-1', targetId: 'rack' })).toBeNull();
    state = reload(state);
    run(state, s => !s.characters[0]!.task && !s.characters[0]!.walk);
    state = reload(state);
    expect(state.wares.plate).toEqual({ clean: 5, dirty: 1 });
    expect(state.drainer.plate).toBe(0);
    expect(state.dishwasher).toBeNull();
    expect(order(state, wash)).toBe('spent');
  });
  it('leaves a six-hour day as it was, to its last tick', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 2, phase: 'service', tick: 6 * HOUR - 1 });
    awaitEggs(state);
    expect(isSpent(state)).toBe(false);
    expect(order(state, pickup)).toBeNull();
  });

  it('lets what is begun be finished and passed, and begins nothing new', () => {
    const state = longDay(7 * HOUR - 20);
    awaitToast(state);
    state.wares.cup = { clean: 1, dirty: 1 };
    state.wares.plate = { clean: 6, dirty: 0 };
    state.characters[0]!.carrying = raw('toast');
    expect(order(state, assemble)).toBeNull();
    // The budget runs out with the toast half assembled.
    run(state, isSpent);
    expect(state.characters[0]!.task).toMatchObject({ operationId: 'assemble' });
    const cook = state.characters[0]!;
    const loaded = reload(state);
    run(loaded, ({ characters }) => !characters[0]!.task);
    expect(loaded.characters[0]!.carrying).toMatchObject({ dishId: 'toast', stepsDone: 2 });
    expect(order(loaded, stove)).toBeNull();
    run(loaded, ({ characters, stations }) => !characters[0]!.walk && stations.stove !== null);
    run(loaded, current => order(structuredClone(current), stove) === null);
    expect(order(loaded, stove)).toBeNull();
    run(loaded, ({ characters }) => characters[0]!.carrying !== null);
    expect(order(loaded, assemble)).toBeNull();
    run(loaded, ({ characters }) => characters[0]!.carrying?.platedTick !== null && !characters[0]!.task);
    expect(order(loaded, { type: 'WALK', characterId: 'hero-1', targetId: 'pass' })).toBeNull();
    run(loaded, ({ pass }) => pass.length === 1);
    expect(isSpent(reload(loaded))).toBe(true);
    expect(cook.id).toBe('hero-1');
  });

  it('refuses a new dish, the dishes and a prep, and takes them again in closing', () => {
    const state = longDay(7 * HOUR);
    awaitEggs(state);
    state.wares.plate = { clean: 4, dirty: 2 };
    Object.assign(state, { items: ['containers'], menu: ['tea', 'fried-eggs', 'salad', 'omelette'] });
    expect(order(state, pickup)).toBe('spent');
    expect(order(state, wash)).toBe('spent');
    awaitToast(state);
    expect(order(state, pickup)).toBe('spent');
    expect(order(state, { type: 'PREP', characterId: 'hero-1', dishId: 'salad', portions: 2 })).toBe('spent');
    expect(state.characters[0]).toMatchObject({ walk: null, task: null });
    state.story.learned = [];
    expect(hintOf(state)?.characterId).not.toBe('hero-1');
    state.story.learned = ['containers', ...lessons.map(({ id }) => id)];
    expect(explanationOf(state)).toBe('spent');
    state.tick = 8 * HOUR - 1;
    step(state, pause);
    expect(state.phase).toBe('closing');
    expect(order(state, pickup)).toBeNull();
  });

  it('judges a walk for a new dish or to the sink on arrival', () => {
    for (const [command, station] of [[pickup, 'fridge'], [wash, 'sink']] as const) {
      const state = longDay(7 * HOUR - 2);
      awaitEggs(state);
      state.wares.plate = { clean: 4, dirty: 2 };
      expect(order(state, command)).toBeNull();
      const events = run(state, ({ characters }) => !characters[0]!.walk && !characters[0]!.task);
      expect(skipped(events), station).toEqual(['spent']);
      expect(state.stations.stove).toBeNull();
    }
  });
});

describe('the break (F11)', () => {
  it('holds a spent cook’s queued washing through a break while the pan burns, then starts it once', () => {
    const state = longDay(7 * HOUR + 300);
    state.skills.push('F09');
    state.arrivals = [];
    awaitEggs(state);
    state.stations.stove = pan(state.tick);
    state.wares.plate.dirty = 1;
    const hero = state.characters[0]!;
    hero.queued = { operationId: 'wash', targetId: 'sink' };
    expect(isSpent(state)).toBe(true);
    expect(startQueued(state)).toEqual([]);
    expect(hero.queued).toBeDefined();
    expect(order(state, { type: 'TAKE_BREAK' })).toBeNull();
    const events = run(state, ({ tick }) => tick === state.breakTick! + 299);
    expect(hero.queued).toBeDefined();
    expect(hero.task).toBeNull();
    expect(heatOf(state.stations.stove!, state.tick).stage).toBe('burnt');
    step(state, pause, events);
    expect(hero.queued).toBeUndefined();
    expect(hero.task?.operationId).toBe('wash');
    expect(events.filter(event => event.type === 'TASK_ASSIGNED' && event.operationId === 'wash')).toHaveLength(1);
  });
  it('rests Lev once a shift, across a reload, while the pan goes on heating', () => {
    const state = longDay(2 * HOUR);
    awaitEggs(state, 2);
    state.breaks = 0;
    state.skills = ['F11'];
    state.stations.stove = pan(state.tick);
    const before = budgetLeftTicks(state);
    expect(order(state, { type: 'TAKE_BREAK' })).toBeNull();
    expect(state.breaks).toBe(1);
    expect(budgetLeftTicks(state)).toBe(before + 900);
    for (const command of [stove, wash, assemble, { type: 'PREP', characterId: 'hero-1', dishId: 'salad', portions: 1 } as const]) {
      expect(order(state, command)).toBe('on-break');
    }
    expect(order(state, { type: 'TAKE_BREAK' })).toBe('break-taken');
    expect(order(state, { type: 'WALK', characterId: 'hero-2', targetId: 'entrance' })).toBeNull();

    const loaded = reload(state);
    run(loaded, ({ tick }) => tick === 2 * HOUR + 299);
    expect(order(loaded, stove)).toBe('on-break');
    step(loaded, pause);
    // The eggs were heating all along.
    expect(order(loaded, stove)).toBeNull();
    expect(order(loaded, { type: 'TAKE_BREAK' })).toBe('break-taken');

    // Another day, another break.
    loaded.tick = loaded.phaseStartTick + 6 * HOUR;
    loaded.guests = [];
    loaded.orders = [];
    run(loaded, ({ phase }) => phase === 'evening');
    order(loaded, { type: 'GO_TO_NIGHT' });
    order(loaded, { type: 'START_NEXT_DAY' });
    expect(reload(loaded)).toMatchObject({ breakTick: null, breaks: 1 });
    expect(order(loaded, { type: 'TAKE_BREAK' })).toBe('wrong-phase');
    order(loaded, { type: 'OPEN_BISTRO' });
    expect(order(loaded, { type: 'TAKE_BREAK' })).toBeNull();
    expect(loaded.breaks).toBe(2);
  });

  it('gives its 45 minutes from the moment he sits down when the budget is already gone', () => {
    const state = longDay(7 * HOUR + 300);
    expect(isSpent(state)).toBe(true);
    order(state, { type: 'TAKE_BREAK' });
    expect(budgetLeftTicks(state)).toBe(900);
    expect(isSpent(state)).toBe(false);
  });

  it('gives an hour with F13', () => {
    const state = longDay(HOUR);
    state.skills.push('F13');
    const before = budgetLeftTicks(state);
    order(state, { type: 'TAKE_BREAK' });
    expect(budgetLeftTicks(state)).toBe(before + HOUR);
  });

  it('waits for empty hands of work and for F11', () => {
    const state = longDay(HOUR);
    state.breaks = 3;
    awaitEggs(state);
    order(state, pickup);
    expect(order(state, { type: 'TAKE_BREAK' })).toBe('hero-busy');
    expect(order({ ...state, skills: [] }, { type: 'TAKE_BREAK' })).toBe('skill-locked');
  });

  it('shows on the portrait, and only where the budget can matter', () => {
    const cook = (state: GameState) => JSON.parse(createSession(() => {}, { state }).cookSnapshot()) as unknown;
    const six = createGameState(1);
    Object.assign(six, { day: 2, phase: 'service' });
    expect(cook(six)).toBeNull();
    expect(cook(longDay(HOUR))).toEqual({ left: 360, resting: 0, offer: true, busy: false });
    const rested = longDay(HOUR);
    order(rested, { type: 'TAKE_BREAK' });
    expect(cook(rested)).toEqual({ left: 405, resting: 15, offer: false, busy: false });
    const food = longDay(7 * HOUR);
    food.characters[1]!.carrying = plated();
    takeWares(food);
    expect(cook(food)).toMatchObject({ left: 0 });
  });
});

describe('F12', () => {
  it('asks for three shifts with a break and 500 ₴, paid once as equipment', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 4, phase: 'night', skills: ['F11'], breaks: 2, cashMinor: 40_000, ledger: { openingMinor: 40_000, entries: [] } });
    state.growth['hero-1'] = { level: 4, xp: 0, sp: 2, today: 0 };
    const learn = () => order(state, { type: 'ALLOCATE_SKILL', skillId: 'F12' });
    expect(toll(findSkill('F12')!, state.skills, state.breaks)).toBe('500 ₴ · перерв 2/3');
    expect(learn()).toBe('skill-locked');
    state.breaks = 3;
    expect(learn()).toBe('not-enough-money');
    expect(state).toMatchObject({ skills: ['F11'], cashMinor: 40_000 });
    Object.assign(state, { cashMinor: 60_000, ledger: { openingMinor: 60_000, entries: [] } });
    expect(learn()).toBeNull();
    expect(state.cashMinor).toBe(10_000);
    expect(state.ledger.entries).toMatchObject([{ kind: 'equipment', amountMinor: 50_000, entityId: 'F12' }]);
    expect(reload(state).skills).toEqual(['F11', 'F12']);
    expect(learn()).toBe('already-owned');
    expect(readSnapshot(createSnapshot({ ...state, breaks: 2 }, 1)).ok).toBe(false);
  });
});

it('keeps the chosen length for the day that is played', () => {
  const state = createGameState(1);
  Object.assign(state, { day: 2, shiftHours: 4 });
  planDay(state);
  expect(state.arrivals.at(-1)!.tick).toBeLessThan(4 * HOUR + 200);
});
