import { describe, expect, it } from 'vitest';
import { demandOffsets, flow, gatedAttraction, ratingFactor } from '../../src/core/demand';
import { dayForecast } from '../../src/core/guests';
import { createGameState } from '../../src/core/state';

describe('demand', () => {
  it('integrates twelve guests on Day 2 and concentrates them in the lunch wave', () => {
    const offsets = demandOffsets(65, 3, 7200);
    expect(offsets).toHaveLength(12);
    expect(offsets.filter(t => t >= 3600 && t < 6000)).toHaveLength(6);
    expect(offsets.filter(t => t < 2400)).toHaveLength(3);
  });
  it('draws P(R) as straight lines through its points', () => {
    for (const [rating, factor] of [[0, 0.3], [25, 0.5], [30, 0.54], [50, 0.7], [65, 1], [80, 1.25], [90, 1.375], [100, 1.5]] as const) {
      expect(ratingFactor(rating), `R ${rating}`).toBeCloseTo(factor);
    }
  });
  it('lets rooms and staff add guests only from a rating of 40, in full from 65', () => {
    expect([30, 40, 52.5, 65, 100].map(rating => gatedAttraction(rating, 2))).toEqual([1, 1, 1.5, 2, 2]);
  });
  it('clamps the menu factor and concentrates both waves, with no ceiling by tables', () => {
    expect(flow(65, 3, 12 * 60)).toBe(3);
    expect(flow(65, 3, 11 * 60)).toBe(1.5);
    expect(flow(65, 3, 18 * 60)).toBe(flow(65, 3, 12 * 60));
    expect(flow(65, 100, 0)).toBeCloseTo(2 * 1.3 * 0.75);
    expect(flow(100, 8, 12 * 60, 3)).toBeCloseTo(2 * 1.5 * 1.3 * 1.5 * 3);
  });
});

describe('the same bistro at another rating (quiet 6 h day)', () => {
  const eight = ['tea', 'toast', 'fried-eggs', 'salad', 'pasta', 'soup', 'pancakes', 'hot-sandwich'];
  it.each([
    { bistro: 'two tables, three dishes', built: [], staff: [], dishes: 3, guests: [6.5, 12, 15] },
    { bistro: 'the larger hall, six dishes', built: ['larger-hall'], staff: [], dishes: 6, guests: [7.6, 21.2, 26.5] },
    { bistro: 'hall, terrace, Sofiia, Olia, eight dishes', built: ['larger-hall', 'terrace'], staff: ['waiter-1', 'assistant-1'], dishes: 8, guests: [8.4, 40.4, 50.5] },
  ])('$bistro', ({ built, staff, dishes, guests }) => {
    const at = (reputation: number) => {
      const state = { ...createGameState(1), day: 2, built, menu: eight.slice(0, dishes), staff: staff.map(id => ({ id, works: true })), reputation };
      return +dayForecast(state, 7200).total.toFixed(1);
    };
    expect([3000, 6500, 8000].map(at)).toEqual(guests);
  });
});
