import { describe, expect, it } from 'vitest';
import { createStroke } from '../../src/ui/stroke';
import { swipePx } from '../../src/content/skills';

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
  it('counts the swipe its operation asks for, with F02 shorter only for mixing and assembly', () => {
    const stroke = createStroke();
    const counts = (operationId: string, owned: string[], distance: number) => {
      stroke.start(1, 0, 0);
      return stroke.end(1, distance, 0, true, swipePx(operationId, owned));
    };
    for (const operationId of ['assemble', 'mix']) {
      expect([31, 32, 40].map(distance => counts(operationId, ['F01', 'F02'], distance))).toEqual([false, true, true]);
      expect([31, 32, 40].map(distance => counts(operationId, ['F01'], distance))).toEqual([false, false, true]);
    }
    for (const operationId of ['chop', 'wash', 'clear', 'board']) {
      expect([31, 32, 40].map(distance => counts(operationId, ['F01', 'F02'], distance))).toEqual([false, false, true]);
    }
    // The tap fallback stays: under 10 px and released on the pad.
    expect([9, 10].map(distance => counts('assemble', ['F01', 'F02'], distance))).toEqual([true, false]);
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
