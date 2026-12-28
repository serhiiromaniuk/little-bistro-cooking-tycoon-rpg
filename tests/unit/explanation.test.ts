import { expect, it } from 'vitest';
import { explanations, lessons } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { findProject } from '../../src/content/projects';
import { fullPatience } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { explanationOf } from '../../src/core/story';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs } from './waiting';

/** Every move hint learned, and the card on stacking put away. */
const taught = () => [...lessons.map(({ id }) => id), 'stacking' as const];

it('explains dwindling patience once, after hints, and remembers it on reload', () => {
  const state = createGameState(1);
  const pause = createPauseController();
  dispatch(state, pause, { type: 'OPEN_BISTRO' });
  while (state.guests[0]?.phase !== 'ordering') step(state, pause);
  const guest = state.guests[0]!;
  state.story.learned = taught();
  guest.patience = fullPatience(guest.type, state.day) / 2 + 1;
  expect(explanationOf(state)).toBeNull();
  guest.patience -= 1;
  state.story.learned = state.story.learned.filter(id => id !== 'order');
  expect(explanationOf(state)).toBeNull();
  state.story.learned.push('order');
  state.story.hints = false;
  expect(explanationOf(state)).toBeNull();
  state.story.hints = true;
  expect(explanationOf(state)).toBe('patience');
  expect(dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'patience' }).accepted).toBe(true);
  expect(explanationOf(state)).toBeNull();
  const loaded = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  expect(loaded.ok).toBe(true);
  if (loaded.ok) expect(explanationOf(loaded.snapshot.state)).toBeNull();
});

it('explains each purchased machine once, after move hints and with hints enabled', () => {
  const state = createGameState(1);
  const pause = createPauseController();
  state.phase = 'night';
  state.cashMinor = 1_000_000;
  state.skills = ['F05', 'F14', 'D03', 'D11'];
  state.story.learned = [...taught(), 'prices', 'rating', 'works'];
  for (const [itemId, explanation] of [['second-burner', 'machine-burner'], ['dishwasher', 'machine-dishwasher'], ['e-queue', 'machine-queue']] as const) {
    expect(explanationOf(state)).toBeNull();
    expect(dispatch(state, pause, { type: 'BUY_ITEM', itemId }).accepted).toBe(true);
    state.story.hints = false;
    expect(explanationOf(state)).toBeNull();
    state.story.hints = true;
    expect(explanationOf(state)).toBe(explanation);
    expect(dispatch(state, pause, { type: 'SKIP_HINT', lessonId: explanation }).accepted).toBe(true);
    expect(explanationOf(state)).toBeNull();
  }
});

it('offers the queued job when Mira is busy, the warning when offered, and the hired helper', () => {
  const state = createGameState(1);
  const pause = createPauseController();
  state.story.learned = [...taught(), 'prices', 'rating', 'passive-work'];
  state.skills = ['D03', 'D11'];
  state.phase = 'service';
  expect(explanationOf(state)).toBeNull();
  const mira = state.characters[1]!;
  mira.task = { operationId: 'clear', targetId: 'table-1', stage: 'working', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: null };
  expect(explanationOf(state)).toBe('queued-job');
  state.story.hints = false;
  expect(explanationOf(state)).toBeNull();
  state.story.hints = true;
  dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'queued-job' });
  mira.task = null;
  awaitEggs(state);
  expect(explanationOf(state)).toBeNull();
  state.skills.push('D04');
  expect(explanationOf(state)).toBe('delay-warning');
  dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'delay-warning' });
  expect(explanationOf(state)).toBeNull();
  state.phase = 'night';
  expect(dispatch(state, pause, { type: 'HIRE_WORKER', workerId: 'helper-1' }).accepted).toBe(true);
  expect(explanationOf(state)).toBe('helper');
  dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'helper' });
  expect(explanationOf(state)).toBeNull();
});

it('persists all new dismissed cards and accepts them after reload', () => {
  const state = createGameState(1);
  const pause = createPauseController();
  const ids = explanations.filter(({ id }) => ['machine-burner', 'machine-dishwasher', 'machine-queue', 'queued-job', 'delay-warning', 'helper'].includes(id)).map(({ id }) => id);
  for (const lessonId of ids) expect(dispatch(state, pause, { type: 'SKIP_HINT', lessonId }).accepted).toBe(true);
  const loaded = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  expect(loaded.ok).toBe(true);
  if (loaded.ok) {
    const restored = loaded.snapshot.state;
    expect(restored.story.learned).toEqual(expect.arrayContaining(ids));
    restored.story.learned.push(...taught());
    restored.items.push('second-burner', 'dishwasher', 'e-queue');
    expect(explanationOf(restored)).toBeNull();
  }
});

it('offers each new explanation at its moment, once, and respects hints off and reload', () => {
  const state = createGameState(3);
  const pause = createPauseController();
  state.story.learned = taught();
  expect(explanationOf(state)).toBeNull();
  state.characters[0]!.task = { operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: null };
  expect(explanationOf(state)).toBe('passive-work');
  state.story.hints = false;
  expect(explanationOf(state)).toBeNull();
  state.story.hints = true;
  expect(dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'passive-work' }).accepted).toBe(true);
  state.characters[0]!.task = null;
  state.items.push('chalkboard');
  expect(explanationOf(state)).toBe('board');
  dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'board' });
  expect(explanationOf(state)).toBeNull();
  state.phase = 'night';
  expect(explanationOf(state)).toBe('prices');
  dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'prices' });
  expect(explanationOf(state)).toBe('rating');
  dispatch(state, pause, { type: 'SKIP_HINT', lessonId: 'rating' });
  expect(explanationOf(state)).toBeNull();
  const loaded = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  expect(loaded.ok).toBe(true);
  if (loaded.ok) {
    expect(loaded.snapshot.state.story.learned).toEqual(expect.arrayContaining(['passive-work', 'board', 'prices', 'rating']));
    expect(explanationOf(loaded.snapshot.state)).toBeNull();
  }
});

it('leads from the first write-off through F07 to the containers, one card each', () => {
  const state = createGameState(3);
  state.story.learned = [...taught(), 'prices', 'rating'];
  state.phase = 'night';
  const pause = createPauseController();
  const read = (id: string) => {
    expect(explanationOf(state)).toBe(id);
    dispatch(state, pause, { type: 'SKIP_HINT', lessonId: id });
    expect(explanationOf(state)).toBeNull();
  };
  expect(explanationOf(state)).toBeNull();
  state.wroteOff = true;
  read('write-off');
  state.skills.push('F07');
  read('prep-skill');
  state.items.push('containers');
  read('containers');
});

it('explains building once, when the till first reaches its price or the works are on', () => {
  const state = createGameState(3);
  state.story.learned = [...taught(), 'prices', 'rating'];
  state.phase = 'night';
  const price = findProject('terrace')!.priceMinor;
  state.cashMinor = price - 1;
  expect(explanationOf(state)).toBeNull();
  state.cashMinor = price;
  expect(explanationOf(state)).toBe('works');
  state.cashMinor = 0;
  state.works = { projectId: 'larger-hall', daysLeft: 5 };
  expect(explanationOf(state)).toBe('works');
  dispatch(state, createPauseController(), { type: 'SKIP_HINT', lessonId: 'works' });
  expect(explanationOf(state)).toBeNull();
});
