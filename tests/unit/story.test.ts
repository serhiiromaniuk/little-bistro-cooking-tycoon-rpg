import { describe, expect, it } from 'vitest';
import { dishes, findDish } from '../../src/content/dishes';
import { items } from '../../src/content/items';
import { skills } from '../../src/content/skills';
import { validateRelease } from '../../scripts/validate-content';
import { heatOf } from '../../src/core/heat';
import { startLayout } from '../../src/content/layout';
import { lessons, scenes, type LessonId } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, inHomeZone, type GameState, type HeroId } from '../../src/core/state';
import { adviceOf, explanationOf, hintOf, sceneOf, type Advice, type Hint } from '../../src/core/story';
import { countEvents, emptyTally } from '../../src/core/day';
import { pan, raw } from './waiting';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { expiryOf } from '../../src/core/stock';
import { budgetTicks, isSpent } from '../../src/core/shift';

const pause = createPauseController();

function reload(state: GameState): GameState {
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  if (!result.ok) throw Error(result.reason);
  return result.snapshot.state;
}

function send(state: GameState, command: Command): DomainEvent[] {
  const result = dispatch(state, pause, command);
  expect(result, JSON.stringify(command)).toMatchObject({ accepted: true });
  return result.events;
}

/** The move a hint asks for. */
function moveOf({ lessonId, characterId, targetId, operationId }: Hint): Command {
  if (lessonId === 'open') return { type: 'OPEN_BISTRO' };
  if (lessonId === 'discard' && !targetId) return { type: 'DISCARD_FOOD', characterId: characterId! };
  return operationId ? { type: 'ASSIGN_TASK', characterId: characterId!, operationId, targetId: targetId! }
    : { type: 'WALK', characterId: characterId!, targetId: targetId! };
}

const busy = (state: GameState) => state.characters.some(hero => hero.walk || hero.task);

function until(state: GameState, done: () => boolean, ticks = 2000): void {
  for (let i = 0; !done(); i += 1) {
    if (i > ticks) throw Error('it never happened');
    step(state, pause);
  }
}

/** Makes a move and waits until both heroes are done with it. */
function go(state: GameState, command: Command): void {
  send(state, command);
  until(state, () => !busy(state));
}

const walk = (state: GameState, characterId: HeroId, targetId: string) => go(state, { type: 'WALK', characterId, targetId });
const counter = (state: GameState, characterId: HeroId = 'hero-1') => go(state, { type: 'ASSIGN_TASK', characterId, operationId: 'assemble' });
const ready = (state: GameState) => until(state, () => state.tick - state.stations.stove!.startTick >= 80);

/** Plays by the hints alone until `done`, and returns each hint as it first showed. */
function followHints(state: GameState, done: () => boolean): string[] {
  const shown: string[] = [];
  until(state, () => {
    if (done()) return true;
    const hint = hintOf(state);
    if (hint) {
      shown.push([hint.lessonId, hint.characterId, hint.targetId].filter(Boolean).join(' '));
      go(state, moveOf(hint));
    }
    return false;
  });
  return shown;
}

/** The first guest seated and waiting to order, the bistro opened by hand. */
function seated(seed = 1): GameState {
  const state = createGameState(seed);
  send(state, { type: 'OPEN_BISTRO' });
  until(state, () => state.guests[0]?.phase === 'ordering');
  return state;
}

describe('the first order', () => {
  it.each([1, 2, 3, 4, 5])('is walked from the door to the money by the hints alone (seed %i)', (seed) => {
    const state = createGameState(seed);
    expect(followHints(state, () => state.story.learned.includes('pay'))).toEqual([
      'open', 'order hero-2 table-1', 'tea hero-1 tea-corner', 'load hero-1 stove', 'take hero-1 stove', 'plate hero-1 counter', 'pass hero-1 pass',
      'serve hero-2 pass', 'serve hero-2 table-1', 'rack hero-1 rack', 'pay hero-2 cash-desk',
    ]);
    expect(state.story.learned).toEqual(['open', 'order', 'tea', 'load', 'take', 'plate', 'pass', 'serve', 'rack', 'wash', 'pay']);
    expect(state.cashMinor).toBe(93_000);
    expect(state.tally.lost).toEqual({});
    expect(hintOf(state)).toBeNull();
  });

  it('teaches the same when the player wanders off the hints, and waits for none of them', () => {
    const state = seated();
    walk(state, 'hero-2', 'table-1');
    // She goes to the till with nobody to charge, while he cooks and then strolls with the tea.
    walk(state, 'hero-2', 'cash-desk');
    go(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'tea-corner' });
    walk(state, 'hero-1', 'stove');
    ready(state);
    walk(state, 'hero-1', 'stove');
    counter(state);
    walk(state, 'hero-1', 'fridge');
    expect(hintOf(state)).toMatchObject({ lessonId: 'pass', characterId: 'hero-1', targetId: 'pass' });
    walk(state, 'hero-1', 'pass');
    walk(state, 'hero-2', 'pass');
    walk(state, 'hero-2', 'table-1');
    expect(hintOf(state)).toBeNull();
    until(state, () => state.guests[0]!.phase === 'paying');
    // Washing before the payment, although the card asks for the money.
    expect(hintOf(state)!.lessonId).toBe('pay');
    walk(state, 'hero-1', 'rack');
    until(state, () => !state.characters[0]!.task);
    walk(state, 'hero-2', 'cash-desk');
    expect(state.story.learned).toEqual(['open', 'order', 'tea', 'load', 'take', 'plate', 'pass', 'serve', 'rack', 'wash', 'pay']);
    expect(state.cashMinor).toBe(93_000);
  });

  it('says where a toast begins and who has to clear a table', () => {
    const state = createGameState(1);
    state.story.learned = ['open', 'order'];
    state.phase = 'service';
    state.guests = seated().guests;
    state.guests[0]!.phase = 'waiting-food';
    state.orders = [{ id: 'g1-1', guestId: 'g1-1', dishId: 'toast', priceMinor: 5500 }];
    expect(hintOf(state)).toMatchObject({ lessonId: 'products', targetId: 'dry-shelf', operationId: 'take' });
    go(state, moveOf(hintOf(state)!));
    expect(hintOf(state)).toEqual({ lessonId: 'assemble', characterId: 'hero-1', targetId: 'counter', operationId: 'assemble' });
    counter(state);
    expect(hintOf(state)).toEqual({ lessonId: 'load', characterId: 'hero-1', targetId: 'stove', operationId: null });
    state.story.learned.push('load');
    state.tableWares['table-2'] = 'plate';
    expect(hintOf(state)).toEqual({ lessonId: 'clear', characterId: 'hero-2', targetId: 'table-2', operationId: 'clear' });
  });

  it('sends the cook to the board for a salad, and to the counter after it', () => {
    const state = createGameState(1);
    state.story.learned = ['open', 'order', 'load', 'take', 'pass', 'serve'];
    state.day = 2;
    state.menu = ['salad'];
    for (const ingredientId of ['tomato', 'cucumber', 'oil'] as const) state.batches.push({ id: ingredientId, ingredientId, count: 1, unitCostMinor: 100, expiresDay: expiryOf(ingredientId, 0) });
    state.phase = 'service';
    state.guests = seated().guests;
    state.guests[0]!.phase = 'waiting-food';
    state.orders = [{ id: 'g1-1', guestId: 'g1-1', dishId: 'salad', priceMinor: 7500 }];
    go(state, { type: 'PICKUP', characterId: 'hero-1', targetId: 'fridge' });
    expect(hintOf(state)).toEqual({ lessonId: 'chop', characterId: 'hero-1', targetId: 'cutting-board', operationId: 'chop' });
    go(state, moveOf(hintOf(state)!));
    expect(state.story.learned).toContain('chop');
    expect(hintOf(state)).toEqual({ lessonId: 'plate', characterId: 'hero-1', targetId: 'counter', operationId: 'assemble' });
  });

  it.each([
    ['pasta', ['products', 'chop', 'load', 'plate'], ['dry-shelf', 'cutting-board', 'stove', 'counter']],
    ['hot-sandwich', ['products', 'chop', 'assemble', 'load'], ['dry-shelf', 'cutting-board', 'counter', 'stove']],
  ])('names the next station of %s at every step', (dishId, lessonIds, targets) => {
    const state = createGameState(1);
    state.story.learned = ['open', 'order', 'take', 'pass', 'serve'];
    state.day = 5;
    state.menu = [dishId];
    for (const ingredientId of findDish(dishId)!.ingredients) state.batches.push({ id: `test-${ingredientId}`, ingredientId, count: 1, unitCostMinor: 100, expiresDay: expiryOf(ingredientId, 0) });
    state.phase = 'service';
    state.guests = seated().guests;
    state.guests[0]!.phase = 'waiting-food';
    state.orders = [{ id: 'g1-1', guestId: 'g1-1', dishId, priceMinor: 8500 }];
    targets.forEach((targetId, step) => {
      // Each hint stands for a move; what it has taught is forgotten to see the next one.
      state.story.learned = state.story.learned.filter(id => !lessonIds.includes(id));
      const hint = hintOf(state)!;
      expect(hint).toMatchObject({ lessonId: lessonIds[step], characterId: 'hero-1', targetId });
      go(state, moveOf(hint));
      if (targetId === 'stove') {
        until(state, () => heatOf(state.stations.stove!, state.tick).stage === 'ready');
        walk(state, 'hero-1', 'stove');
        until(state, () => !state.characters[0]!.walk);
      }
    });
  });

  it('says what the washing is while Lev does it, and points at the sink only for a job that was left', () => {
    const state = createGameState(1);
    state.story.learned = ['open', 'order', 'tea', 'load', 'take', 'plate', 'pass', 'serve', 'pay'];
    state.phase = 'service';
    state.wares.cup.clean -= 1;
    state.rack.cup = 1;
    expect(hintOf(state)).toEqual({ lessonId: 'rack', characterId: 'hero-1', targetId: 'rack', operationId: null });
    send(state, moveOf(hintOf(state)!));
    until(state, () => state.characters[0]!.task?.operationId === 'wash');
    expect(state.story.learned).toContain('rack');
    expect(hintOf(state)).toEqual({ lessonId: 'wash', characterId: null, targetId: null, operationId: null });
    send(state, { type: 'CANCEL_TASK', characterId: 'hero-1' });
    expect(hintOf(state)).toEqual({ lessonId: 'wash', characterId: 'hero-1', targetId: 'sink', operationId: 'wash' });
    // Stacking asks for nothing, so it is told after the first washing, until it is put away.
    expect(explanationOf(state)).toBeNull();
    go(state, moveOf(hintOf(state)!));
    until(state, () => !state.characters[0]!.task);
    expect([state.story.learned.includes('wash'), state.wares.cup.clean]).toEqual([true, 2]);
    expect(explanationOf(state)).toBe('stacking');
    send(state, { type: 'SKIP_HINT', lessonId: 'stacking' });
    expect(explanationOf(state)).toBeNull();
  });

  it('has Lev put dirty ware back when his time ran out on the way to the sink', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 2, phase: 'service', tick: budgetTicks(state) + 1, phaseStartTick: 0 });
    state.shiftHours = 15;
    state.staff = [{ id: 'cook-1', works: true, xp: 0, level: 1, jobs: ['cook'], cell: { x: 3, y: 4 }, walk: null, task: null, carrying: null }];
    state.wares.plate.clean -= 2;
    state.characters[0]!.load = ['plate', 'plate'];
    expect(isSpent(state)).toBe(true);
    expect(hintOf(state)).toEqual({ lessonId: 'wash', characterId: 'hero-1', targetId: 'rack', operationId: null });
    walk(state, 'hero-1', 'rack');
    expect([state.characters[0]!.load, state.rack.plate]).toEqual([undefined, 2]);
  });

  it('has a burnt pan emptied once it holds the only burner', () => {
    const state = seated();
    state.story.learned = lessons.map(({ id }) => id).filter(id => id !== 'load');
    state.stations.stove = pan(state.tick);
    expect(hintOf(state)).toBeNull();
    until(state, () => heatOf(state.stations.stove!, state.tick).stage === 'burnt');
    expect(hintOf(state)).toEqual({ lessonId: 'load', characterId: 'hero-1', targetId: 'stove', operationId: null });
    walk(state, 'hero-1', 'stove');
    expect(state.stations.stove).toBeNull();
    // With a second burner free there is no hurry.
    state.stations.stove = pan(state.tick - 1000);
    state.items.push('second-burner');
    state.stations.stove2 = null;
    expect(hintOf(state)).toBeNull();
  });

  it('keeps quiet about a station somebody is already seeing to', () => {
    const state = seated();
    send(state, { type: 'WALK', characterId: 'hero-2', targetId: 'table-1' });
    expect(hintOf(state)).toBeNull();
  });
});

describe('skipping and turning off', () => {
  it('skips one hint, which stays away after a reload', () => {
    let state = createGameState(1);
    expect(hintOf(state)!.lessonId).toBe('open');
    expect(send(state, { type: 'SKIP_HINT', lessonId: 'open' })).toEqual([{ type: 'HINT_SKIPPED', lessonId: 'open' }]);
    expect(send(state, { type: 'SKIP_HINT', lessonId: 'open' })).toEqual([]);
    state = reload(state);
    expect(state.story).toEqual({ learned: ['open'], opened: [], hints: true });
    expect(hintOf(state)).toBeNull();
    // The other lessons still come.
    until(state, () => state.guests[0]?.phase === 'ordering');
    expect(hintOf(state)!.lessonId).toBe('order');
  });

  it('turns hints off and on from a paused game, keeping what was learned meanwhile', () => {
    let state = createGameState(1);
    const paused = createPauseController();
    dispatch(state, paused, { type: 'PAUSE' });
    expect(dispatch(state, paused, { type: 'SKIP_HINT', lessonId: 'open' })).toMatchObject({ accepted: false, reason: 'paused' });
    expect(dispatch(state, paused, { type: 'SET_HINTS', on: false })).toMatchObject({ accepted: true, events: [{ type: 'HINTS_SET', on: false }] });
    expect(hintOf(state)).toBeNull();
    state = reload(state);
    expect(state.story).toEqual({ learned: [], opened: [], hints: false });
    send(state, { type: 'OPEN_BISTRO' });
    until(state, () => state.guests[0]?.phase === 'ordering');
    walk(state, 'hero-2', 'table-1');
    expect(state.story.learned).toEqual(['open', 'order']);
    send(state, { type: 'SET_HINTS', on: true });
    state = reload(state);
    expect(hintOf(state)!.lessonId).toBe('tea');
  });

  it('refuses a lesson that does not exist', () => {
    const state = createGameState(1);
    expect(dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'fly' })).toMatchObject({ accepted: false, reason: 'unknown-hint' });
    expect(state).toEqual(createGameState(1));
  });
});

/** Day 1 played to the night: the first guest by the hints, the rest of the day left alone. */
function night(seed = 1): GameState {
  const state = createGameState(seed);
  followHints(state, () => state.story.learned.includes('pay'));
  until(state, () => state.phase === 'evening', 7000);
  expect(hintOf(state)).toBeNull();
  send(state, { type: 'GO_TO_NIGHT' });
  return state;
}

const shopping = (targetId: string, lessonId: LessonId = 'shop') => ({ lessonId, characterId: null, targetId, operationId: null });
const bookSkill = shopping('D01', 'skill');

describe('the night', () => {
  it('leads to an item the till can pay for, once', () => {
    let state = night();
    expect(hintOf(state)).toEqual(shopping('comfy-chairs'));
    send(state, { type: 'BUY_ITEM', itemId: 'comfy-chairs' });
    expect(state.story.learned).toContain('shop');
    state = reload(state);
    expect(hintOf(state)).toEqual(bookSkill);
  });

  it('leads to the guest book after the shopping, while the daughter has a point for it', () => {
    let state = night();
    state.items = ['chalkboard', 'comfy-chairs'];
    expect(hintOf(state)).toEqual(bookSkill);
    state.growth['hero-2'].sp = 0;
    expect(hintOf(state)).toBeNull();
    state.growth['hero-2'].sp = 1;
    send(state, { type: 'ALLOCATE_SKILL', skillId: 'D01' });
    expect(state.story.learned).toContain('skill');
    state = reload(state);
    expect(hintOf(state)).toBeNull();
  });

  it('names the board after a guest left for want of food, and only an item still to be had', () => {
    const state = night();
    state.tally.lost.stockout = 1;
    expect(hintOf(state)).toEqual(shopping('chalkboard'));
    state.items = ['chalkboard'];
    expect(hintOf(state)).toEqual(shopping('comfy-chairs'));
    state.items = ['chalkboard', 'comfy-chairs'];
    expect(hintOf(state)).toEqual(bookSkill);
    state.items = [];
    state.cashMinor = 24_999;
    expect(hintOf(state)).toEqual(bookSkill);
  });

  it('puts an ingredient the menu is running out of before the item', () => {
    const state = night();
    for (const batch of state.batches) if (batch.ingredientId === 'eggs') batch.count = 3;
    expect(hintOf(state)).toEqual(shopping('eggs', 'stock'));
    // A dish off the menu needs nothing.
    send(state, { type: 'SET_MENU', dishIds: ['tea'] });
    expect(hintOf(state)).toEqual(shopping('comfy-chairs'));
    send(state, { type: 'SET_MENU', dishIds: ['tea', 'fried-eggs'] });
    send(state, { type: 'BUY_STOCK', supplierId: 'market', lines: [{ ingredientId: 'eggs', count: 1 }] });
    expect(state.story.learned).toContain('stock');
    expect(hintOf(state)).toEqual(shopping('comfy-chairs'));
  });

  it('can be skipped and turned off like any hint', () => {
    const state = night();
    send(state, { type: 'SET_HINTS', on: false });
    expect(hintOf(state)).toBeNull();
    send(state, { type: 'SET_HINTS', on: true });
    send(state, { type: 'SKIP_HINT', lessonId: 'shop' });
    expect(hintOf(state)).toEqual(bookSkill);
    send(state, { type: 'SKIP_HINT', lessonId: 'skill' });
    expect(hintOf(state)).toBeNull();
  });
});

/** Puts up whatever scene is due, as the session does. */
function see(state: GameState): string | null {
  const sceneId = sceneOf(state);
  if (sceneId) send(state, { type: 'SEE_SCENE', sceneId });
  return sceneId;
}

describe('the scenes', () => {
  it('come at the first morning, payment, evening and second morning, each once over reloads', () => {
    let state = createGameState(1);
    expect(see(state)).toBeNull();
    state = reload(state);
    expect(see(state)).toBeNull();
    followHints(state, () => state.story.learned.includes('pay'));
    expect(see(state)).toBe('first-payment');
    expect(see(state)).toBeNull();
    until(state, () => state.phase === 'evening', 7000);
    expect(see(state)).toBeNull();
    state = reload(state);
    expect(see(state)).toBeNull();
    send(state, { type: 'GO_TO_NIGHT' });
    expect(see(state)).toBeNull();
    send(state, { type: 'START_NEXT_DAY' });
    expect(see(state)).toBe('second-morning');
    state = reload(state);
    expect(see(state)).toBeNull();
    expect(state.story.learned).toEqual(expect.arrayContaining(['first-payment', 'second-morning']));
    // Its evening has nothing more to say.
    until(state, () => state.phase === 'evening', 9000);
    expect(see(state)).toBeNull();
  });

  it('greet the first payment on a later day, but no payment after it', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 3, phase: 'service' });
    state.tally.paid = 1;
    state.history = [{ day: 2, tally: { paid: 0 } }] as GameState['history'];
    expect(sceneOf(state)).toBe('first-payment');
    state.history = [{ day: 2, tally: { paid: 4 } }] as GameState['history'];
    expect(sceneOf(state)).toBeNull();
  });

  it('are seen with hints off too, and an unknown one is refused', () => {
    const state = createGameState(1);
    state.story.hints = false;
    expect(see(state)).toBeNull();
    expect(send(state, { type: 'SEE_SCENE', sceneId: 'first-payment' })).toHaveLength(1);
    expect(dispatch(state, pause, { type: 'SEE_SCENE', sceneId: 'finale' })).toMatchObject({ accepted: false, reason: 'unknown-scene' });
  });

  it('are three short lines at the most', () => {
    for (const { lines } of scenes) {
      expect(lines.length).toBeLessThanOrEqual(3);
      for (const { text } of lines) expect(text.length).toBeLessThanOrEqual(60);
    }
  });
});

describe('the later milestones', () => {
  const cases: [string, (state: GameState) => void][] = [
    ['critic-praise', state => { state.phase = 'evening'; state.reviews = [{ guestId: 'critic', type: 'critic', score: 85, scores: { quality: 85 } }]; }],
    ['critic-blame', state => { state.phase = 'evening'; state.reviews = [{ guestId: 'critic', type: 'critic', score: 84, scores: { quality: 84 } }]; }],
    ['larger-hall', state => { state.built = ['larger-hall']; }],
    ['terrace-open', state => { state.built = ['terrace']; }],
    ['first-late-shift', state => { state.phase = 'service'; state.shiftHours = 13; state.skills = ['F10', 'D12']; state.staff = [{ id: 'cook-1', works: true, cell: { x: 3, y: 4 } }, { id: 'waiter-1', works: true, cell: { x: 7, y: 6 } }] as GameState['staff']; }],
    ['first-named-sale', state => {
      state.lab.book = [{ variantId: 'toast-cheese-mozzarella', name: 'Мрія' }];
      state.book.orders = [{ id: 'order', type: 'grandma', day: 8, dishId: 'toast-cheese-mozzarella', priceMinor: 100, budgetMinor: 1000, orderedTick: 0, servedTick: 1 }];
      state.ledger.entries = [{ id: '8-1', day: 8, kind: 'sale', amountMinor: 100, entityId: 'order' }];
    }],
    ['first-joint-skill', state => { state.skills = ['J01']; }],
    ['marko-loyal', state => { state.regular.loyalty = 5; }],
  ];
  it.each(cases)('%s appears once and its seen flag survives a reload', (id, trigger) => {
    let state = createGameState(1);
    state.day = 8;
    state.story.hints = false;
    expect(sceneOf(state)).not.toBe(id);
    trigger(state);
    expect(see(state)).toBe(id);
    expect(see(state)).not.toBe(id);
    const saved = createGameState(1);
    saved.story = state.story;
    state.story = reload(saved).story;
    expect(sceneOf(state)).not.toBe(id);
    expect(state.story.learned.filter(item => item === id)).toHaveLength(1);
  });

  it('waits for a real payment of the named dish', () => {
    const state = createGameState(1);
    state.day = 8;
    cases.find(([id]) => id === 'first-named-sale')![1](state);
    state.ledger.entries = [];
    expect(sceneOf(state)).not.toBe('first-named-sale');
    state.ledger.entries.push({ id: '8-1', day: 8, kind: 'sale', amountMinor: 100, entityId: 'other' });
    expect(sceneOf(state)).not.toBe('first-named-sale');
    state.ledger.entries[0]!.entityId = 'order';
    state.book.orders[0]!.servedTick = null;
    expect(sceneOf(state)).not.toBe('first-named-sale');
    state.book.orders[0]!.servedTick = 1;
    expect(sceneOf(state)).toBe('first-named-sale');
  });
});

/**
 * A week of mornings, evenings and nights with a save between each, seeing whatever scene is due.
 * `trouble` is what happens during the service of a day; a quiet week has nobody in at all.
 */
function week(trouble: (state: GameState) => void = () => {}) {
  let state = createGameState(1);
  // The starting bread would expire on Day 3 and be the week's first write-off.
  state.batches = state.batches.filter(batch => batch.ingredientId !== 'bread');
  const seen: string[] = [];
  const advice: Advice[] = [];
  const look = () => {
    for (let sceneId; (sceneId = see(state));) {
      seen.push(sceneId);
      state = reload(state);
      // Reloaded, it does not come back.
      expect(sceneOf(state)).not.toBe(sceneId);
    }
  };
  for (let day = 1; day <= 7; day += 1) {
    expect(state.day).toBe(day);
    look();
    send(state, { type: 'OPEN_BISTRO' });
    state.arrivals = [];
    trouble(state);
    state.tick += 6000;
    look();
    until(state, () => state.phase === 'evening');
    look();
    const told = adviceOf(state);
    if (told) advice.push(told);
    expect(adviceOf(reload(state))).toEqual(told);
    send(state, { type: 'GO_TO_NIGHT' });
    look();
    expect(adviceOf(state)).toBeNull();
    if (day < 7) send(state, { type: 'START_NEXT_DAY' });
  }
  return { state, seen, advice };
}

const mornings = ['second-morning', 'third-morning', 'fourth-morning', 'fifth-morning', 'sixth-morning', 'seventh-morning'];

describe('the first week', () => {
  it('has its scenes and a next step every day when nothing goes wrong', () => {
    const { seen, advice } = week();
    expect(seen).toEqual(mornings);
    expect(advice.map(({ title }) => title)).toEqual(['Кілька гостей водночас', 'Чи вистачає продуктів', 'Посуд', 'Списання', 'Домашні сніданки', 'У що вкласти далі']);
    expect(advice.map(({ text }) => text)).toEqual(expect.arrayContaining([
      expect.stringContaining('Усіх дочекалися'), expect.stringContaining('Продуктів вистачило'), expect.stringContaining('Увесь посуд чистий'), expect.stringContaining('Нічого не списано'),
    ]));
    for (const { choices } of advice) expect(choices.length).toBeGreaterThanOrEqual(2);
  });

  it('tells the actual losses of a busy week, each first trouble once', () => {
    const { seen, advice, state } = week((state) => {
      // Told as the core tells it: the events of the day are counted and written off.
      if (state.day === 2) state.tally.lost = { food: 2 };
      if (state.day === 3) countEvents(state.tally, [{ type: 'DISH_UNAVAILABLE', dishId: 'tea' }, { type: 'DISH_UNAVAILABLE', dishId: 'tea' }] as DomainEvent[]);
      if (state.day === 3) state.tally.lost = { stockout: 1 };
      if (state.day === 4) {
        state.wares.cup = { clean: 0, dirty: 2 };
        state.tableWares['table-1'] = 'plate';
        state.wares.plate.clean -= 1;
      }
      if (state.day === 5) {
        state.wares.cup = { clean: 2, dirty: 0 };
        state.characters[0]!.carrying = raw('toast');
        send(state, { type: 'DISCARD_FOOD', characterId: 'hero-1' });
        state.stations.stove = pan(state.tick, 'fried-eggs');
      }
    });
    expect(seen).toEqual(['second-morning', 'third-morning', 'first-shortage', 'fourth-morning', 'first-dirty',
      'fifth-morning', 'first-waste', 'sixth-morning', 'seventh-morning']);
    const [second, third, fourth, fifth] = advice.map(({ text }) => text);
    expect(second).toContain('Не дочекалися: 2');
    expect(third).toContain('Чай ×2. Пішли без страви: 1');
    expect(fourth).toContain('Немитого посуду лишилося: 3');
    expect(fifth).toBe(`Списано 48 ₴: викинуто на 24 ₴, не продано на 24 ₴. Це Тост із сиром, Яєчня. Готуй під замовлення й стеж за плитою.`);
    expect(state.history[4]!.tally.wasted).toEqual({ thrown: 2400, unsold: 2400 });
  });

  it('ships with its skills, 12 items and whole recipes', () => {
    expect(validateRelease(skills, items, dishes)).toEqual([]);
    expect(validateRelease(skills.slice(1), items, dishes.filter(dish => dish.id !== 'soup'))).toEqual([
      expect.stringContaining('skills'), 'carrot: in no recipe', 'potato: in no recipe', 'broth: in no recipe',
    ]);
  });

  it('counts a burnt pan by its cause', () => {
    const tally = emptyTally();
    countEvents(tally, [{ type: 'DISH_DISCARDED', costMinor: 2400 }, { type: 'DISH_DISCARDED', costMinor: 0 }, { type: 'BOOKS_CLOSED', wasteMinor: 0 }] as unknown as DomainEvent[]);
    expect(tally.wasted).toEqual({ burnt: 2400 });
  });

  it('never advises on Day 2 a skill that is already learned', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 2, phase: 'evening', skills: ['D03'] });
    expect(adviceOf(state)!.choices[1]!.label).toBe('Навичка «Точна рука»');
    state.skills.push('F01');
    expect(adviceOf(state)!.choices[1]!.label).toBe('Докупити продукти');
  });

  it.each([
    ['the skill not yet learned', [], [], 'Навичка «Кулінарні спогади»', 'в Лева ще немає очка'],
    ['the book still to buy', ['F05'], [], 'Книга «Домашні сніданки» · 300 ₴', undefined],
    ['the pancakes to put on', ['F05'], ['breakfast-book'], 'Переглянути меню', undefined],
  ])('leads to the breakfast book on Day 6: %s', (_name, skills, items, label, note) => {
    const state = createGameState(1);
    Object.assign(state, { day: 6, phase: 'evening', skills, items });
    expect(adviceOf(state)!.choices[0]).toEqual({ tab: expect.any(String), label, ...(note ? { note } : {}) });
  });

  it('offers on Day 7 the helper, something for Lev and for the room, and always a way on', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 7, phase: 'evening' });
    expect(adviceOf(state)!.choices.map(({ tab }) => tab)).toEqual(['skills', 'shop', 'shop', 'stock']);
    // «Персонал» is still hidden, so the helper leads to the skill that opens it.
    expect(adviceOf(state)!.choices[0]).toEqual({ tab: 'skills', skill: 'D11', label: 'Найняти: Тарас · 120 ₴ за зміну', note: 'спершу навичка «Я не можу розірватися»' });
    state.skills = ['D03', 'D11'];
    expect(adviceOf(state)!.choices.slice(0, 2)).toEqual([{ tab: 'staff', label: 'Найняти: Тарас · 120 ₴ за зміну' }, expect.objectContaining({ tab: 'shop' })]);
    // Everything bought and the helper hired: the groceries are left.
    state.staff = [{ id: 'helper-1', works: true, xp: 0, level: 1, jobs: ['clear', 'wash'], cell: { x: 3, y: 6 }, walk: null, task: null, carrying: null }];
    Object.assign(state, { skills: ['D03', 'D11', 'F05', 'F14'], items: ['e-queue', 'second-burner', 'dishwasher', 'comfy-chairs', 'plant', 'lamp', 'record-player'] });
    expect(adviceOf(state)!.choices).toEqual([{ tab: 'stock', label: 'Просто докупити продукти' }]);
  });
});

/** A card that asks for no tap: it says what is going on. */
const isNote = ({ lessonId, targetId }: Hint) => lessonId === 'wash' && !targetId;

/** What has to happen when the move of a hint is made by a hero who is already there. */
function expected({ lessonId, targetId }: Hint): string[] {
  switch (lessonId) {
    case 'open': return ['BISTRO_OPENED'];
    case 'order': return ['ORDER_TAKEN', 'GUEST_LEFT'];
    case 'load': return targetId === 'stove' ? ['DISH_LOADED', 'DISH_DISCARDED'] : targetId === 'shelf' ? ['FOOD_TAKEN_BACK'] : ['TASK_ASSIGNED'];
    case 'take': return ['DISH_TAKEN'];
    case 'pass': return ['FOOD_PASSED'];
    case 'serve': return targetId === 'pass' ? ['FOOD_PICKED'] : ['FOOD_SERVED'];
    case 'pay': return ['ORDER_PAID'];
    case 'return': return ['FOOD_PASSED'];
    case 'discard': return targetId === 'pass' ? ['FOOD_PICKED'] : ['FOOD_DISCARDED'];
    case 'tea': case 'products': case 'assemble': case 'plate': case 'chop': case 'clear': case 'rack': return ['TASK_ASSIGNED'];
    case 'wash': return targetId === 'rack' ? ['WARE_PUT'] : ['TASK_ASSIGNED'];
    // Night hints are bought, not walked to; they have their own tests above.
    case 'stock': return ['STOCK_BOUGHT'];
    case 'shop': return ['ITEM_BOUGHT'];
    case 'skill': return ['SKILL_ALLOCATED'];
  }
}

/** The core takes the move from where the hero is, and on arrival it does what the hint promises. */
function check(state: GameState, hint: Hint): void {
  const where = `${hint.lessonId} ${hint.targetId} at tick ${state.tick}`;
  const now = dispatch(structuredClone(state), createPauseController(), moveOf(hint));
  expect(now, where).toMatchObject({ accepted: true });
  const there = structuredClone(state);
  const hero = there.characters.find(({ id }) => id === hint.characterId);
  if (hero && hint.targetId) {
    const { anchors } = startLayout.entries.find(({ id }) => id === hint.targetId)!;
    hero.cell = { ...anchors.find(anchor => inHomeZone(hero.id, anchor))! };
    hero.walk = null;
  }
  const types = dispatch(there, createPauseController(), moveOf(hint)).events.map(event => event.type);
  expect(types, where).not.toContain('ACTION_SKIPPED');
  expect(types.some(type => expected(hint).includes(type)), `${where}: ${types}`).toBe(true);
}

it('hints at no move the core would refuse, whatever the player has done', () => {
  const stations = ['stove', 'pass', 'table-1', 'table-2', 'cash-desk', 'counter', 'sink', 'cutting-board'];
  const found = new Set<string>();
  for (let seed = 1; seed <= 20; seed += 1) {
    let value = seed;
    const next = (limit: number) => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) % 997 % limit;
    const state = createGameState(seed);
    // Some begin with a table to clear, which only a guest who leaves a dish makes otherwise.
    if (seed % 3 === 0) { state.tableWares['table-2'] = 'plate'; state.wares.plate.clean -= 1; }
    // Every other one is a Day 2 with the salad on the menu.
    if (seed % 2 === 0) {
      state.day = 2;
      state.menu.push('salad');
      for (const ingredientId of ['tomato', 'cucumber', 'oil'] as const) state.batches.push({ id: ingredientId, ingredientId, count: 9, unitCostMinor: 100, expiresDay: expiryOf(ingredientId, 0) });
    }
    for (let tick = 0; tick < 2500; tick += 1) {
      // Mostly the hints are followed, or the day would not get far; the rest is anything at all.
      if (next(8) === 0) {
        const hint = hintOf({ ...state, story: { learned: [], opened: [], hints: true } });
        const characterId = next(2) ? 'hero-1' : 'hero-2';
        const any: Command[] = [
          { type: 'WALK', characterId, targetId: stations[next(stations.length)]! },
          { type: 'ASSIGN_TASK', characterId, operationId: next(2) ? next(2) ? 'assemble' : 'chop' : 'wash' },
          { type: 'DISCARD_FOOD', characterId },
          { type: 'CANCEL_TASK', characterId },
          { type: 'REFUSE_ORDER', orderId: state.orders[0]?.id ?? 'none' },
        ];
        dispatch(state, pause, hint && !isNote(hint) && next(4) ? moveOf(hint) : any[next(next(3) ? 2 : any.length)]!);
      }
      step(state, pause);
      if (tick % 6) continue;
      // Each lesson as if it were the only one left.
      for (const { id } of lessons) {
        const only = lessons.map(lesson => lesson.id).filter((other): other is LessonId => other !== id);
        const view: GameState = { ...state, story: { learned: only, opened: [], hints: true } };
        const hint = hintOf(view);
        if (!hint || isNote(hint)) continue;
        found.add(`${hint.lessonId} ${hint.targetId}`);
        check(view, hint);
      }
    }
  }
  // A jammed pass hardly comes up by chance; it has a test of its own.
  const byDay = lessons.map(({ id }) => id).filter(id => id !== 'stock' && id !== 'shop' && id !== 'skill' && id !== 'discard');
  expect([...found].map(key => key.split(' ')[0])).toEqual(expect.arrayContaining(byDay));
  expect([...found]).toEqual(expect.arrayContaining(['products dry-shelf', 'tea tea-corner', 'assemble counter', 'load stove', 'serve pass', 'serve table-1', 'clear table-2']));
}, 20_000);
