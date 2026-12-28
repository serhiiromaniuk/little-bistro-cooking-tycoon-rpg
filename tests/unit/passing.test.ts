import { describe, expect, it } from 'vitest';
import { passingFeet } from '../../src/scene/passing';

const walker = (id: string, x: number, y: number, dx: number, dy: number) => ({ id, foot: { x, y }, step: { dx, dy } });

describe('drawn passing feet', () => {
  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]])('moves opposite walkers to opposite sides for direction %i,%i', (dx, dy) => {
    const first = walker('a', 4, 4, dx, dy), second = walker('b', 4, 4, -dx, -dy);
    const feet = passingFeet([first, second]);
    expect(feet.get('a')).toEqual({ x: 4 - dy / 4, y: 4 + dx / 4 });
    expect(feet.get('b')).toEqual({ x: 4 + dy / 4, y: 4 - dx / 4 });
    expect(first.foot).toEqual({ x: 4, y: 4 });
  });
  it('eases in and out by distance and ignores other lines, stationary people and perpendicular paths', () => {
    const a = walker('a', 0, 0, 1, 0);
    const at = (x: number) => passingFeet([a, walker('b', x, 0, -1, 0)]).get('a')!.y;
    expect(at(2)).toBe(0);
    expect(at(1.125)).toBeCloseTo(0.125);
    expect(at(0)).toBeCloseTo(0.25);
    expect(at(-1.125)).toBeCloseTo(0.125);
    expect(at(-2)).toBe(0);
    expect(passingFeet([a, walker('b', 0, 1, -1, 0), walker('c', 0, 0, 0, 1), { id: 'd', foot: { x: 0, y: 0 }, step: null }]).get('a')).toEqual(a.foot);
  });
});
