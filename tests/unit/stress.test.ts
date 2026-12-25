import { expect, it } from 'vitest';
import { startLayout } from '../../src/content/layout';
import { step, type StepEvent } from '../../src/core/clock';
import { dispatch, type Command, type DomainEvent } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const heroes: HeroId[] = ['hero-1', 'hero-2'];
const targets = startLayout.entries.map(({ id }) => id);

// A separate deterministic input stream: saving the game must not consume or change it.
function random(seed: number) {
  let value = seed;
  return (limit: number) => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return Math.floor(value / 0x1_0000_0000 * limit);
  };
}

function command(next: (limit: number) => number): Command {
  const characterId = heroes[next(2)];
  switch (next(11)) {
    case 0: case 1: return { type: 'WALK', characterId, targetId: targets[next(targets.length)] };
    case 2: return { type: 'WALK', characterId, targetId: 'stove' };
    case 3: return { type: 'ASSIGN_TASK', characterId, operationId: 'chop' };
    case 4: return { type: 'GESTURE_PROGRESS', characterId };
    case 5: return { type: 'SELECT_CHARACTER', characterId };
    case 6: return { type: 'TOGGLE_OVERVIEW' };
    case 7: return { type: 'CANCEL_TASK', characterId };
    case 8: return { type: 'CANCEL_WALK', characterId };
    case 9: return { type: 'SET_PASSIVE', characterId };
    default: return { type: next(2) ? 'PAUSE' : 'RESUME' };
  }
}

function invariants(state: GameState, seed: number, tick: number) {
  let manual = 0;
  const owners = new Set<string>();
  for (const hero of state.characters) {
    const task = hero.task;
    if (task) {
      if (task.progress < 0 || task.progress >= 240 || !Number.isInteger(task.progress)) throw Error(`progress: seed ${seed}, tick ${tick}`);
      if (task.mode === 'manual') manual++;
    }
    // A walk and task to the same station are the same owner.
    const held = new Set([hero.walk?.targetId, task && 'cutting-board']);
    for (const station of held) {
      if (!station || Object.hasOwn(startLayout.guestCells.seats, station)) continue;
      if (owners.has(station)) throw Error(`duplicate owner ${station}: seed ${seed}, tick ${tick}`);
      owners.add(station);
    }
  }
  if (manual > 1) throw Error(`multiple manual tasks: seed ${seed}, tick ${tick}`);
}

it('preserves random sessions across saves without breaking task and station invariants', () => {
  const start = performance.now();
  const counts = { saves: 0, completed: 0, loaded: 0, taken: 0, discarded: 0, walking: 0, working: 0, boosted: 0, heating: 0, paused: 0 };
  const accepted = new Set<Command['type']>();
  for (let seed = 1; seed <= 200; seed++) {
    const next = random(seed);
    const uninterrupted = createGameState(seed);
    let reloaded = createGameState(seed);
    const pauseA = createPauseController();
    const pauseB = createPauseController();
    const pending = new Set<HeroId>();
    const observe = (events: (DomainEvent | StepEvent)[], tick: number) => {
      for (const event of events) {
        if (event.type === 'TASK_ASSIGNED') pending.add(event.characterId);
        if (event.type === 'TASK_CANCELLED') pending.delete(event.characterId);
        if (event.type === 'TASK_COMPLETED') {
          if (!pending.delete(event.characterId)) throw Error(`repeated completion: seed ${seed}, tick ${tick}`);
          counts.completed++;
        }
        if (event.type === 'DISH_LOADED') counts.loaded++;
        if (event.type === 'DISH_TAKEN') counts.taken++;
        if (event.type === 'DISH_DISCARDED') counts.discarded++;
      }
    };
    for (let tick = 0; tick < 2000; tick++) {
      if (next(20) === 0) {
        const input = command(next);
        const a = dispatch(uninterrupted, pauseA, input);
        const b = dispatch(reloaded, pauseB, input);
        if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`command mismatch: seed ${seed}, tick ${tick}`);
        if (a.accepted && a.changed) accepted.add(input.type);
        observe(a.events, tick);
      }
      const eventsA: StepEvent[] = [];
      const eventsB: StepEvent[] = [];
      const advancedA = step(uninterrupted, pauseA, eventsA);
      const advancedB = step(reloaded, pauseB, eventsB);
      if (advancedA !== advancedB || JSON.stringify(eventsA) !== JSON.stringify(eventsB)) throw Error(`step mismatch: seed ${seed}, tick ${tick}`);
      observe(eventsA, tick);
      invariants(uninterrupted, seed, tick);
      invariants(reloaded, seed, tick);
      if (next(100) === 0) {
        const saved = createSnapshot(reloaded, 1, '2026-01-01T00:00:00.000Z');
        const result = readSnapshot(JSON.parse(JSON.stringify(saved)));
        if (!result.ok) throw Error(`invalid save: seed ${seed}, tick ${tick}: ${JSON.stringify(saved.state)}`);
        reloaded = result.snapshot.state;
        counts.saves++;
        if (reloaded.characters.some(({ walk }) => walk)) counts.walking++;
        if (reloaded.characters.some(({ task }) => task?.stage === 'working')) counts.working++;
        if (reloaded.characters.some(({ task }) => task && task.boostTicks > 0)) counts.boosted++;
        if (reloaded.stations.stove) counts.heating++;
        if (pauseB.latched) counts.paused++;
      }
    }
    expect(reloaded, `final state for seed ${seed}`).toEqual(uninterrupted);
    expect(pauseB, `pause for seed ${seed}`).toEqual(pauseA);
  }
  expect(counts.saves).toBeGreaterThan(0);
  expect(counts.completed).toBeGreaterThan(0);
  expect(counts.loaded).toBeGreaterThan(0);
  expect(counts.taken).toBeGreaterThan(0);
  expect(counts.discarded).toBeGreaterThan(0);
  for (const count of Object.values(counts)) expect(count).toBeGreaterThan(0);
  expect([...accepted].sort()).toEqual(['ASSIGN_TASK', 'CANCEL_TASK', 'CANCEL_WALK', 'GESTURE_PROGRESS', 'PAUSE', 'RESUME', 'SELECT_CHARACTER', 'SET_PASSIVE', 'TOGGLE_OVERVIEW', 'WALK']);
  expect(performance.now() - start).toBeLessThan(5000);
}, 10000);
