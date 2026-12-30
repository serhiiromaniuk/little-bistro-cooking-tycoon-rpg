import { describe, expect, it } from 'vitest';
import { roomGesture } from '../../src/scene/gesture';

describe('room gesture', () => {
  it('keeps the original target through jitter', () => {
    const g = roomGesture<string>();
    g.down(1, 100, 100, 'stove');
    expect(g.move(1, 104, 103)).toBeNull();
    expect(g.up(1, 104, 103)).toEqual({ target: 'stove' });
  });
  it('pans from a station and never taps after returning', () => {
    const g = roomGesture<string>();
    g.down(1, 100, 100, 'stove');
    expect(g.move(1, 120, 100)).toEqual({ from: { x: 100, y: 100 }, to: { x: 120, y: 100 }, scale: 1 });
    expect(g.move(1, 100, 100)).toEqual({ from: { x: 120, y: 100 }, to: { x: 100, y: 100 }, scale: 1 });
    expect(g.up(1, 100, 100)).toBeNull();
  });
  it('drops a cancelled gesture and accepts a fresh tap', () => {
    const g = roomGesture<string>();
    g.down(1, 0, 0, 'stove'); g.cancel();
    expect(g.up(1, 0, 0)).toBeNull();
    g.down(2, 0, 0, 'table');
    expect(g.up(2, 0, 0)).toEqual({ target: 'table' });
  });
});

it.each(['pause', 'modal', 'blur', 'pointer loss', 'resize', 'teardown', 'camera request'])(
  'drops all captures on %s and accepts a fresh tap', () => {
    const g = roomGesture<string>();
    g.down(1, 0, 0, 'stove');
    g.down(2, 5, 0, 'table');
    expect(g.cancel()).toEqual([1, 2]);
    expect(g.up(1, 0, 0)).toBeNull();
    expect(g.up(2, 5, 0)).toBeNull();
    g.down(1, 0, 0, 'fresh');
    expect(g.up(1, 0, 0)).toEqual({ target: 'fresh' });
  },
);

describe('multiple fingers', () => {
  it('moves and scales around the midpoint, rebasing a coincident pair', () => {
    const g = roomGesture<string>();
    g.down(1, 100, 100, 'stove'); g.down(2, 100, 100, 'table');
    expect(g.move(2, 120, 100)).toEqual({ from: { x: 100, y: 100 }, to: { x: 110, y: 100 }, scale: 1 });
    expect(g.move(2, 140, 100)).toEqual({ from: { x: 110, y: 100 }, to: { x: 120, y: 100 }, scale: 2 });
  });
  it('rebases after a third finger joins and either member of the pair leaves', () => {
    for (const lifted of [1, 2, 3]) {
      const g = roomGesture<string>();
      g.down(1, 0, 0, 'a'); g.down(2, 20, 0, 'b'); g.down(3, 40, 0, 'c');
      expect(g.move(3, 50, 0)).toEqual({ from: { x: 10, y: 0 }, to: { x: 10, y: 0 }, scale: 1 });
      expect(g.up(lifted, 0, 0)).toBeNull();
      const remaining = [1, 2, 3].filter(id => id !== lifted);
      expect(g.move(remaining[0]!, remaining[0] === 1 ? 0 : 20, 0)?.scale).toBe(1);
      expect(g.up(remaining[0]!, 0, 0)).toBeNull();
      expect(g.up(remaining[1]!, 0, 0)).toBeNull();
    }
  });
  it('never taps in either lift order and pans immediately with the remaining finger', () => {
    for (const first of [1, 2]) {
      const g = roomGesture<string>();
      g.down(1, 0, 0, 'a'); g.down(2, 20, 0, 'b');
      expect(g.up(first, first === 1 ? 0 : 20, 0)).toBeNull();
      const last = first === 1 ? 2 : 1, x = last === 1 ? 0 : 20;
      expect(g.move(last, x + 2, 0)).toEqual({ from: { x, y: 0 }, to: { x: x + 2, y: 0 }, scale: 1 });
      expect(g.up(last, x + 2, 0)).toBeNull();
    }
  });
});
