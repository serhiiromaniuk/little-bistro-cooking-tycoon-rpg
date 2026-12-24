import { describe, expect, it } from 'vitest';
import { screenReducer } from '../../src/app/App';

describe('screen navigation', () => {
  it('opens the game when play is selected', () => {
    expect(screenReducer('title', { type: 'play' })).toBe('game');
  });

  it('returns to the title', () => {
    expect(screenReducer('game', { type: 'leave' })).toBe('title');
  });

  it('keeps the game open if play is selected again', () => {
    expect(screenReducer('game', { type: 'play' })).toBe('game');
  });
});
