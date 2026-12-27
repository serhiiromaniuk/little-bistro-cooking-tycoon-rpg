import { expect, test } from 'vitest';
import { createSession } from '../../src/app/session';
import { createGameState } from '../../src/core/state';

function session() {
  const state = createGameState(42);
  state.story.learned.push('intro', 'first-evening', 'first-helper', 'first-week');
  return createSession(() => {}, { state });
}

test('the daytime view freezes the clock and resumes at the same moment', () => {
  const game = session();
  game.frame(0);
  game.frame(100);
  expect(game.openBistroView()).toBe(true);
  expect(game.viewingBistro()).toBe(true);
  game.resume();
  for (let now = 200; now <= 2000; now += 100) game.frame(now);
  expect(game.snapshot()).toMatchObject({ tick: 1, paused: true, reasons: ['bistro-view'] });
  game.closeBistroView();
  game.frame(2100);
  game.frame(2200);
  expect(game.snapshot()).toMatchObject({ tick: 2, paused: false, reasons: [] });
});

test.each(['blur', 'hidden', 'portrait', 'display-change'] as const)('%s during the view requires a manual resume even after it clears', reason => {
  const game = session();
  game.clear('portrait');
  expect(game.openBistroView()).toBe(true);
  game.interrupt(reason);
  game.clear(reason);
  game.closeBistroView();
  expect(game.snapshot()).toMatchObject({ paused: true, reasons: [] });
  game.resume();
  expect(game.paused()).toBe(false);
});

test('the view cannot open while paused or outside a timed phase', () => {
  const game = session();
  game.pause();
  expect(game.openBistroView()).toBe(false);
  const state = createGameState(42);
  state.phase = 'night';
  const night = createSession(() => {}, { state });
  expect(night.openBistroView()).toBe(false);
});
