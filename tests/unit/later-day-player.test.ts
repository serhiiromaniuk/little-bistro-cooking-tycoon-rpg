// A player follows the same hints as the day-one player, with a two-second reaction.
import { expect, it } from 'vitest';
import { ingredients } from '../../src/content/ingredients';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';
import { waresWhole } from '../../src/core/wares';

const additions = ['salad', 'pasta', 'soup', 'hot-sandwich'];
/** Days 6 and 7 bring no dish of Lev's own; the breakfast book adds pancakes. */
const newest = (day: number) => additions[day - 2] ?? 'pancakes';

it.each([2, 3, 4, 5, 6, 7].flatMap(day => [false, true].map(byHand => ({ day, byHand }))))
('plays day $day across five seeds, hand work $byHand', ({ day, byHand }) => {
  let newDishServed = 0, served = 0, lost = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const state = createGameState(seed);
    state.day = day;
    state.menu.push(...additions.slice(0, day - 1));
    if (day > 5) {
      state.menu.push('pancakes');
      state.items.push('breakfast-book');
    }
    // Isolate service from the preceding nights' shopping and expiry.
    state.batches = ingredients.map(({ id, unitCostMinor }) => ({ id, ingredientId: id, count: 40, unitCostMinor, expiresDay: null }));
    const pause = createPauseController();
    let pending = '', since = 0;
    for (let tick = 0; state.phase !== 'evening' && tick < 15000; tick++) {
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
      if (byHand && tick % 5 === 0) for (const hero of state.characters) {
        if (hero.task?.stage === 'working') dispatch(state, pause, { type: 'GESTURE_PROGRESS', characterId: hero.id });
      }
      step(state, pause);
      expect(waresWhole(state)).toBe(true);
    }
    expect(state.phase).toBe('evening');
    newDishServed += state.tally.served[newest(day)] ?? 0;
    served += Object.values(state.tally.served).reduce((sum, count) => sum + count, 0);
    lost += Object.values(state.tally.lost).reduce((sum, count) => sum + count!, 0);
    expect(state.characters.every(hero => !hero.carrying)).toBe(true);
    expect(state.pass).toEqual([]);
    expect(state.aside).toBeNull();
    expect(Object.values(state.stations).every(station => !station)).toBe(true);
  }
  expect(newDishServed).toBeGreaterThan(0);
  // The record against Playtest2 §3 «paper run»; T58 balances it.
  console.log(`day ${day} ${byHand ? 'strokes' : 'alone'}: served ${served / 5}, lost ${lost / 5}`);
});
