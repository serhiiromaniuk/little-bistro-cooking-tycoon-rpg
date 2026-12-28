import { describe, expect, it } from 'vitest';
import { halfBody, Passing } from '../../src/scene/passing';

const walker = (id: string, x: number, y: number, dx: number, dy: number, type?: string) => ({ id, type, foot: { x, y }, step: { dx, dy } });
const person = halfBody({}), couple = halfBody({ type: 'couple' });

describe('drawn passing feet', () => {
  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]])('moves opposite walkers to opposite sides for direction %i,%i', (dx, dy) => {
    const first = walker('a', 4, 4, dx, dy), second = walker('b', 4, 4, -dx, -dy);
    const feet = new Passing().feet([first, second], 0);
    expect(feet.get('a')).toEqual({ x: 4 - dy * person, y: 4 + dx * person });
    expect(feet.get('b')).toEqual({ x: 4 + dy * person, y: 4 - dx * person });
    expect(first.foot).toEqual({ x: 4, y: 4 });
  });

  it.each([[undefined, undefined], [undefined, 'couple'], ['couple', 'couple']])('keeps the boxes of %s and %s apart all the way past', (one, two) => {
    const need = halfBody({ type: one }) + halfBody({ type: two });
    for (let x = -4; x <= 4; x += 0.05) {
      const feet = new Passing().feet([walker('a', 0, 0, 1, 0, one), walker('b', x, 0, -1, 0, two)], 0);
      const a = feet.get('a')!, b = feet.get('b')!;
      expect(Math.abs(a.x - b.x) >= need || Math.abs(a.y - b.y) >= need - 1e-9).toBe(true);
    }
    expect(couple).toBeGreaterThan(person);
  });

  it('eases in and out by distance and ignores other lines, stationary people and perpendicular paths', () => {
    const a = walker('a', 0, 0, 1, 0);
    const at = (x: number) => new Passing().feet([a, walker('b', x, 0, -1, 0)], 0).get('a')!.y;
    expect(at(3)).toBe(0);
    expect(at(2)).toBeCloseTo(person / 2);
    expect(at(0)).toBeCloseTo(person);
    expect(at(-2)).toBeCloseTo(person / 2);
    expect(at(-3)).toBe(0);
    const others = [walker('b', 0, 1, -1, 0), walker('c', 0, 0, 0, 1), { id: 'd', foot: { x: 0, y: 0 }, step: null }];
    expect(new Passing().feet([a, ...others], 0).get('a')).toEqual(a.foot);
  });

  it('steps back over several frames when the other stops or turns beside them', () => {
    const passing = new Passing(), a = walker('a', 0, 0, 1, 0);
    expect(passing.feet([a, walker('b', 0, 0, -1, 0)], 0).get('a')!.y).toBeCloseTo(person);
    const stopped = { id: 'b', foot: { x: 0, y: 0 }, step: null };
    expect(passing.feet([a, stopped], 0.5).get('a')!.y).toBeCloseTo(person - 0.15);
    expect(passing.feet([a, stopped], 0.5).get('a')!.y).toBeCloseTo(person - 0.15);
    expect(passing.feet([a, stopped], 10).get('a')!.y).toBe(0);
  });
});
