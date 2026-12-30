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
    expect(g.move(1, 120, 100)).toEqual({ x: 20, y: 0 });
    expect(g.move(1, 100, 100)).toEqual({ x: -20, y: 0 });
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
