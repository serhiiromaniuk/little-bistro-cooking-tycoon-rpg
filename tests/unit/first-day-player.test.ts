import { expect, it } from 'vitest';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';

it.each([1, 2, 3, 4, 5])('serves all day-one guests with a two-second reaction (seed %i)', seed => {
  const state = createGameState(seed);
  const pause = createPauseController();
  let pending = '', since = 0;
  for (let tick = 0; state.phase !== 'evening' && tick < 10000; tick++) {
    const hint = hintOf({ ...state, story: { ...state.story, learned: [], hints: true } });
    let command: Command | null = null;
    if (hint?.lessonId === 'open') command = { type: 'OPEN_BISTRO' };
    else if (hint?.lessonId === 'discard') command = { type: 'DISCARD_FOOD', characterId: hint.characterId! };
    else if (hint?.characterId && hint.targetId) command = hint.operationId
      ? { type: 'ASSIGN_TASK', characterId: hint.characterId, targetId: hint.targetId, operationId: hint.operationId }
      : { type: 'WALK', characterId: hint.characterId, targetId: hint.targetId };
    const key = command ? JSON.stringify(command) : '';
    if (key !== pending) { pending = key; since = tick; }
    if (command && tick - since >= 20) {
      expect(dispatch(state, pause, command).accepted).toBe(true);
      pending = '';
    }
    step(state, pause);
  }
  expect(state.phase).toBe('evening');
  expect(Object.values(state.tally.served).reduce((sum, count) => sum + count, 0)).toBe(8);
  expect(state.tally.lost).toEqual({});
});
