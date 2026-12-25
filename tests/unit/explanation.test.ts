import { expect, it } from 'vitest';
import { lessons } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { fullPatience } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { explanationOf } from '../../src/core/story';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

it('explains dwindling patience once, after hints, and remembers it on reload', () => {
  const state = createGameState(1);
  const pause = createPauseController();
  dispatch(state, pause, { type: 'OPEN_BISTRO' });
  while (state.guests[0]?.phase !== 'ordering') step(state, pause);
  const guest = state.guests[0]!;
  state.story.learned = lessons.map(({ id }) => id);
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

it('offers each new explanation at its moment, once, and respects hints off and reload', () => {
  const state = createGameState(3);
  const pause = createPauseController();
  state.story.learned = lessons.map(({ id }) => id);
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
