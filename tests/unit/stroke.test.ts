import { describe, expect, it } from 'vitest';
import { createStroke } from '../../src/ui/stroke';

describe('pad strokes', () => {
  it('accepts a tap and a swipe at 40 CSS pixels, but not a partial swipe', () => {
    const stroke = createStroke();
    stroke.start(1, 0, 0);
    expect(stroke.end(1, 2, 0, true)).toBe(true);
    stroke.start(1, 0, 0);
    expect(stroke.end(1, 39, 0, true)).toBe(false);
    stroke.start(1, 0, 0);
    expect(stroke.end(1, 40, 0, false)).toBe(true);
    stroke.start(1, 0, 0);
    stroke.move(1, 40, 0);
    expect(stroke.end(1, 0, 0, true)).toBe(true);
    stroke.start(1, 0, 0);
    expect(stroke.end(1, 0, 0, false)).toBe(false);
  });
  it('ignores a second pointer, including its cancellation and release', () => {
    const stroke = createStroke();
    expect(stroke.start(1, 0, 0)).toBe(true);
    expect(stroke.start(2, 0, 0)).toBe(false);
    stroke.cancel(2);
    expect(stroke.end(2, 50, 0, true)).toBe(false);
    expect(stroke.end(1, 50, 0, true)).toBe(true);
    expect(stroke.end(1, 50, 0, true)).toBe(false);
  });
  for (const cause of ['pointercancel', 'lost capture', 'blur', 'resize', 'pause', 'unmount']) {
    it(`drops the unfinished gesture on ${cause} and accepts another`, () => {
      const stroke = createStroke();
      stroke.start(1, 0, 0);
      stroke.move(1, 50, 0);
      stroke.cancel(cause === 'pointercancel' || cause === 'lost capture' ? 1 : undefined);
      expect(stroke.end(1, 50, 0, true)).toBe(false);
      expect(stroke.start(2, 0, 0)).toBe(true);
      expect(stroke.end(2, 50, 0, true)).toBe(true);
    });
  }
});
