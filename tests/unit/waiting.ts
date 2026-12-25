// Guests seated with an accepted order, for tests that need something to cook.
import { startLayout } from '../../src/content/layout';
import type { GameState } from '../../src/core/state';

export function awaitEggs(state: GameState, count = 1): GameState {
  for (const [tableId, cell] of Object.entries(startLayout.guestCells.seats).slice(0, count)) {
    const id = `g${state.day}-${state.guests.length + 1}`;
    state.guests.push({ id, tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2700,
      phase: 'waiting-food', sinceTick: 0, tableId, cell: { ...cell }, path: [], stepTicks: 0 });
    state.orders.push({ id, guestId: id, dishId: 'fried-eggs', priceMinor: 7000 });
  }
  return state;
}
