import { describe, expect, it } from 'vitest';
import { startLayout, type Cell } from '../../src/content/layout';
import { step } from '../../src/core/clock';
import { dispatch, type Command, type CommandResult } from '../../src/core/commands';
import { TICKS_PER_CELL } from '../../src/core/movement';
import { roomOf } from '../../src/core/room';
import { addPauseReason, createPauseController } from '../../src/core/pause';
import { createGameState, inHomeZone, worksAt, type GameState, type HeroId, type Phase } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { raw, awaitEggs } from './waiting';

function game() {
  const state = awaitEggs(createGameState(1));
  const pause = createPauseController();
  const hero = (id: HeroId = 'hero-1') => state.characters.find((character) => character.id === id)!;
  return {
    state,
    pause,
    hero,
    walk: (characterId: string, targetId: string) => {
      if (state.phase === 'morning' && characterId === 'hero-1' && ['stove', 'stove2', 'counter', 'cutting-board'].includes(targetId) && !hero().carrying)
        hero().carrying = raw(targetId === 'counter' ? 'toast' : targetId === 'cutting-board' ? 'salad' : 'fried-eggs');
      return dispatch(state, pause, { type: 'WALK', characterId, targetId });
    },
    cancel: (characterId: string) => dispatch(state, pause, { type: 'CANCEL_WALK', characterId }),
    run(ticks: number) { for (let i = 0; i < ticks; i += 1) step(state, pause); },
  };
}

/** A rejected command gives its reason and leaves the whole state alone. */
function expectRejected(state: GameState, command: () => CommandResult, reason: string) {
  const before = structuredClone(state);
  expect(command()).toEqual({ accepted: false, reason, changed: false, events: [] });
  expect(state).toStrictEqual(before);
}

const at = (x: number, y: number): Cell => ({ x, y });

describe('tick-based walks', () => {
  it('starts both heroes standing on free cells, one on each side of the pass', () => {
    const { state } = game();
    expect(state.characters).toEqual([
      { id: 'hero-1', cell: at(2, 3), walk: null, task: null, carrying: null },
      { id: 'hero-2', cell: at(7, 4), walk: null, task: null, carrying: null },
    ]);
    for (const { cell } of state.characters) expect(roomOf(state).paths.isFree(cell)).toBe(true);
  });

  it('reaches one cell every few ticks and releases the target on arrival', () => {
    const { hero, walk, run } = game();
    expect(walk('hero-1', 'stove')).toEqual({
      accepted: true, changed: true, events: [{ type: 'WALK_ORDERED', characterId: 'hero-1', targetId: 'stove' }],
    });
    expect(hero().walk).toEqual({ targetId: 'stove', path: [at(3, 3), at(3, 2), at(3, 1)], stepTicks: 0 });

    for (const [index, cell] of [at(3, 3), at(3, 2), at(3, 1)].entries()) {
      run(TICKS_PER_CELL - 1);
      expect(hero().cell).not.toEqual(cell);
      expect(hero().walk!.path).toHaveLength(3 - index);
      run(1);
      expect(hero().cell).toEqual(cell);
    }
    expect(hero().walk).toBeNull();
  });

  it.each<HeroId>(['hero-1', 'hero-2'])('can send %s to every target of their zone, never leaving it', (id) => {
    for (const { id: targetId, anchors } of startLayout.entries.filter(entry => worksAt(id, entry.id))) {
      const { hero, walk, run, state } = game();
      state.items.push('second-burner');
      expect(walk(id, targetId).accepted, targetId).toBe(true);
      for (let i = 0; i < TICKS_PER_CELL * 100; i += 1) {
        run(1);
        expect(inHomeZone(id, hero(id).cell), targetId).toBe(true);
      }
      expect(hero(id).walk).toBeNull();
      expect(anchors).toContainEqual(hero(id).cell);
    }
  });

  it('accepts but changes nothing when the hero already stands at the target', () => {
    const { walk, run, state } = game();
    walk('hero-1', 'fridge');
    run(TICKS_PER_CELL * 3);
    const before = structuredClone(state);

    expect(walk('hero-1', 'fridge')).toEqual({ accepted: true, changed: false, events: [] });
    expect(state).toStrictEqual(before);
  });

  it('does not move while paused, and takes no walk or cancel', () => {
    const { state, pause, walk, cancel, run } = game();
    walk('hero-1', 'stove');
    run(1);
    addPauseReason(pause, 'manual');
    const frozen = structuredClone(state);

    run(100);
    expect(state).toStrictEqual(frozen);
    expectRejected(state, () => walk('hero-1', 'sink'), 'paused');
    expectRejected(state, () => cancel('hero-1'), 'paused');
  });

  it.each<Phase>(['evening', 'night'])('takes no walk in %s, where no tick would finish it', (phase) => {
    const { state, walk } = game();
    state.phase = phase;
    expectRejected(state, () => walk('hero-1', 'stove'), 'wrong-phase');
  });

  it('rejects unknown heroes and targets, and a cancel without a walk', () => {
    const { state, walk, cancel } = game();
    expectRejected(state, () => walk('hero-3', 'stove'), 'unknown-character');
    expectRejected(state, () => walk('hero-1', 'piano'), 'unknown-target');
    expectRejected(state, () => cancel('hero-3'), 'unknown-character');
    expectRejected(state, () => cancel('hero-1'), 'not-walking');
  });
});

describe('target reservations (Q06)', () => {
  it.each([['pass', at(4, 3), at(6, 3)], ['rack', at(4, 4), at(6, 4)]] as const)('lets both heroes use the %s at once, each from their side', (target, left, right) => {
    const { walk, run, hero } = game();
    expect(walk('hero-1', target).accepted).toBe(true);
    expect(walk('hero-2', target).accepted).toBe(true);
    run(TICKS_PER_CELL * 12);
    expect([hero('hero-1').cell, hero('hero-2').cell]).toEqual([left, right]);
  });

  it('rejects a duplicate tap, in the same tick and later', () => {
    const { state, walk, run } = game();
    walk('hero-1', 'stove');
    expectRejected(state, () => walk('hero-1', 'stove'), 'already-walking');
    run(TICKS_PER_CELL + 1);
    expectRejected(state, () => walk('hero-1', 'stove'), 'already-walking');
  });

  it('releases on cancel at a cell, stopping the hero there', () => {
    const { hero, walk, cancel, run } = game();
    walk('hero-1', 'pass');
    run(TICKS_PER_CELL);

    expect(cancel('hero-1')).toEqual({
      accepted: true, changed: true, events: [{ type: 'WALK_CANCELLED', characterId: 'hero-1', targetId: 'pass' }],
    });
    expect(hero()).toEqual({ id: 'hero-1', cell: at(3, 3), walk: null, task: null, carrying: null });
    expect(walk('hero-2', 'pass').accepted).toBe(true);
  });

  it('releases on cancel at once, while the hero finishes the begun step', () => {
    const { state, hero, walk, cancel, run } = game();
    walk('hero-1', 'pass');
    run(1);
    cancel('hero-1');
    expect(hero().walk).toEqual({ targetId: null, path: [at(3, 3)], stepTicks: 1 });
    expectRejected(state, () => cancel('hero-1'), 'not-walking');
    expect(walk('hero-2', 'pass').accepted).toBe(true);

    run(TICKS_PER_CELL - 1);
    expect(hero()).toEqual({ id: 'hero-1', cell: at(3, 3), walk: null, task: null, carrying: null });
  });

  it('redirects in one change, releasing the old target and claiming the new one', () => {
    const { hero, walk, run } = game();
    walk('hero-1', 'pass');

    expect(walk('hero-1', 'sink').accepted).toBe(true);
    expect(hero().walk).toEqual({ targetId: 'sink', path: [at(1, 3), at(1, 2)], stepTicks: 0 });
    expect(walk('hero-2', 'pass').accepted).toBe(true);
    run(TICKS_PER_CELL * 2);
    expect(hero()).toEqual({ id: 'hero-1', cell: at(1, 2), walk: null, task: null, carrying: null });
  });

  it('keeps the old walk and reservation when the redirect is rejected', () => {
    const { state, walk, run } = game();
    state.staff.push({ id: 'cook-1', works: true, xp: 0, level: 1, jobs: ['cook'], cell: at(1, 4), walk: null, carrying: null,
      task: { operationId: 'assemble', targetId: 'counter', stage: 'working', progress: 0, dishId: 'tea' } });
    walk('hero-1', 'stove');
    walk('hero-2', 'pass');
    run(1);
    expectRejected(state, () => walk('hero-1', 'counter'), 'target-reserved');
    expectRejected(state, () => walk('hero-2', 'stove'), 'other-hero');
  });

  it('finishes the begun step before turning, without losing its ticks', () => {
    const { hero, walk, run } = game();
    walk('hero-1', 'stove');
    run(2);
    walk('hero-1', 'sink');
    expect(hero().cell).toEqual(at(2, 3));
    expect(hero().walk).toMatchObject({ targetId: 'sink', stepTicks: 2 });
    expect(hero().walk!.path[0]).toEqual(at(3, 3));

    run(1);
    expect(hero().cell).toEqual(at(3, 3));
    run(TICKS_PER_CELL * 10);
    expect(hero()).toEqual({ id: 'hero-1', cell: at(1, 2), walk: null, task: null, carrying: raw() });
  });

  it('turns back to the cell it is leaving after the begun step', () => {
    const { hero, walk, run } = game();
    walk('hero-1', 'stove');
    run(TICKS_PER_CELL * 2 + 1); // on the last step, from (3,2) to the stove's anchor
    walk('hero-1', 'sink');
    expect(hero().walk!.path[0]).toEqual(at(3, 1));
    run(TICKS_PER_CELL * 100);
    expect(hero()).toEqual({ id: 'hero-1', cell: at(1, 2), walk: null, task: null, carrying: raw() });
  });
});

describe('saved mid-walk (Q11)', () => {
  const commands: [string, Command[]][] = [
    ['walking', [{ type: 'WALK', characterId: 'hero-1', targetId: 'counter' }, { type: 'WALK', characterId: 'hero-2', targetId: 'cash-desk' }]],
    ['cancelled', [{ type: 'WALK', characterId: 'hero-1', targetId: 'counter' }, { type: 'CANCEL_WALK', characterId: 'hero-1' }]],
  ];

  it.each(commands)('restores a %s hero to the same cells on the same ticks', (name, orders) => {
    // Every offset within a step, and one several cells in.
    for (const before of [1, 2, TICKS_PER_CELL, TICKS_PER_CELL * 4 + 1]) {
      const { state, pause, run } = game();
      dispatch(state, pause, orders[0]!);
      run(before);
      for (const order of orders.slice(1)) dispatch(state, pause, order);
      const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
      if (!result.ok) throw new Error(`${name} after ${before} ticks rejected as ${result.reason}`);
      const restored = result.snapshot.state;
      expect(restored).toStrictEqual(state);

      for (let i = 0; i < TICKS_PER_CELL * 30; i += 1) {
        step(state, pause);
        step(restored, createPauseController());
        expect(restored).toStrictEqual(state);
      }
      expect(restored.characters.every(({ walk }) => walk === null)).toBe(true);
    }
  });
});
