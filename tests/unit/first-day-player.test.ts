import { expect, it } from 'vitest';
import { createGameState } from '../../src/core/state';
import { ALONE, BY_HAND, playDay } from './player';

it.each([1, 2, 3, 4, 5].flatMap(seed => [ALONE, BY_HAND].map(habits => ({ seed, habits, byHand: habits.byHand }))))
('serves all day-one guests with a two-second reaction (seed $seed, hand work $byHand)', ({ seed, habits }) => {
  const { report } = playDay(createGameState(seed), habits);
  expect(Object.values(report.tally.served).reduce((sum, count) => sum + count, 0)).toBe(8);
  expect(report.tally.paid).toBe(8);
  expect(report.tally.lost).toEqual({});
});
