import { expect } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { dishes } from '../../src/content/dishes';
import { knownDishes } from '../../src/core/items';
import { guestTypes } from '../../src/content/guests';
import { suppliers } from '../../src/content/suppliers';
import { LOAN_MINOR, post } from '../../src/core/ledger';
import { beginEvening, todayRecord } from '../../src/core/day';
import { supplierExpiry } from '../../src/core/suppliers';
import { openRooms } from '../../src/core/works';
import { hireWorker } from '../../src/core/staff';
import { staff } from '../../src/content/staff';
import { skills } from '../../src/content/skills';
import { strips } from '../../src/content/comics';
import { explanations, lessons, scenes } from '../../src/content/story';

const everyNote = [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id);

/** A Day-40 night that puts as much on every tab as one save can hold. */
export function fullNight(): GameState {
  const state = createGameState(1);
  Object.assign(state, { day: 40, phase: 'night', tick: 1000, phaseStartTick: 1000, cashMinor: 1_000_000,
    skills: skills.filter(({ id, comingSoon }) => !comingSoon && id !== 'J04' && id !== 'J05').map(({ id }) => id),
    story: { learned: everyNote, opened: [], hints: false } });
  state.works = { projectId: 'larger-hall', daysLeft: 0 }; openRooms(state);
  state.works = { projectId: 'terrace', daysLeft: 0 }; openRooms(state);
  state.wroteOff = true; state.breaks = 3;
  state.mastery = Object.fromEntries(dishes.map(({ id }) => [id, 100]));
  state.items = ['containers', 'italian-book', 'breakfast-book', 'comfy-chairs', 'dishwasher', 'record-player'];
  state.fitted = { stove: 'turbo-burner' };
  state.bistro.name = 'Затишний куточок бабусі';
  state.batches = [
    { id: 'old', ingredientId: 'tomato', count: 12, unitCostMinor: 900, expiresDay: 40 },
    { id: 'new', ingredientId: 'tomato', count: 8, unitCostMinor: 900, expiresDay: 43 },
    { id: 'aid', ingredientId: 'bread', count: 6, unitCostMinor: 0, expiresDay: null, emergency: true },
  ];
  state.preps = [{ id: 'prep', dishId: 'soup', costsMinor: [900, 900, 900], lastDay: 40, boosted: 0, worked: 1 }, { id: 'prep-2', dishId: 'salad', costsMinor: [900], lastDay: 42, boosted: 0, worked: 1 }];
  state.deliveries = [{ supplierId: suppliers[1]!.id, day: 42, batches: [{ id: 'coming', ingredientId: 'mozzarella', count: 10, unitCostMinor: 900, expiresDay: supplierExpiry('wholesaler', 'mozzarella', 40) }] }];
  state.loan = { borrowedDay: 38, owedMinor: LOAN_MINOR, repaidDay: null };
  state.ledger.openingMinor = state.cashMinor;
  state.lab = { sequence: 2, latest: { sequence: 2, variantId: 'pancakes-milk-cream', costMinor: 4200 }, book: [{ variantId: 'toast-cheese-mozzarella', name: 'Тепла мрія' }] };
  state.familyDish = 'mushroom-pasta';
  // By Day 40 every recipe has had its card.
  state.newRecipes.announced = knownDishes(state).map(({ id }) => id);
  state.assistantPrep = { dishId: 'salad', count: 6 };
  for (const guest of guestTypes) {
    state.book.visits[guest.id] = 120;
    for (const kind of Object.keys(guest.factLines)) state.book.facts[`${guest.id}:${kind}`] = { count: 12, day: 39 };
    state.book.totals[guest.id] = { dishes: { 'mushroom-pasta': 80, 'hot-sandwich': 40 }, cheap: 30, fast: 50 };
  }
  state.book.orders = [{ id: 'order', type: 'student', day: 39, dishId: 'mushroom-pasta', priceMinor: 12000, budgetMinor: 15000, orderedTick: 10, servedTick: 200 }];
  for (const worker of staff) expect(hireWorker(state, worker.id)).toEqual([{ type: 'WORKER_HIRED', workerId: worker.id }]);
  return state;
}


/** A closed, busy day with real ledger entries and earlier days in the report. */
export function busyEvening(): GameState {
  const state = fullNight();
  const dish = 'toast-cheese-mozzarella';
  state.lab.book[0]!.name = 'Бабусина затишна мрія';
  state.phase = 'closing';
  state.arrivals = [];
  state.batches = [];
  state.deliveries = [];
  state.ledger = { openingMinor: state.cashMinor, entries: [] };
  post(state, 'sale', 240_000, 'orders');
  post(state, 'cogs', 75_000, 'orders');
  post(state, 'waste', 4_000, 'burnt');
  Object.assign(state.tally, { arrived: 25, paid: 20, tipsMinor: 4000,
    served: { [dish]: 12, soup: 8 }, missing: { [dish]: 4, soup: 2 },
    lost: { stockout: 3, queue: 2 }, wasted: { burnt: 4000 }, helped: { clear: 12, wash: 18, cook: 8 } });
  state.reviews = [
    { guestId: 'g40-1', type: 'critic', dishId: dish, score: 80, scores: { quality: 95, speed: 45, hospitality: 85 } },
    { guestId: 'g40-2', type: 'student', score: 45, scores: { speed: 45 } },
  ];
  state.history = Array.from({ length: 7 }, (_, i) => ({ ...structuredClone(todayRecord(state)), day: 33 + i }));
  beginEvening(state, []);
  return state;
}
