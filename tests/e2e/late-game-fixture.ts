import { expect } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { dishes } from '../../src/content/dishes';
import { guestTypes } from '../../src/content/guests';
import { suppliers } from '../../src/content/suppliers';
import { LOAN_MINOR } from '../../src/core/ledger';
import { supplierExpiry } from '../../src/core/suppliers';
import { openRooms } from '../../src/core/works';
import { hireWorker } from '../../src/core/staff';
import { staff } from '../../src/content/staff';
import { skills } from '../../src/content/skills';
import { strips } from '../../src/content/comics';
import { explanations, lessons } from '../../src/content/story';

const everyNote = [...strips.map(x => x.id), ...lessons.map(x => x.id), ...explanations.map(x => x.id)];

/** A Day-40 night that puts as much on every tab as one save can hold. */
export function fullNight(): GameState {
  const state = createGameState(1);
  Object.assign(state, { day: 40, phase: 'night', tick: 1000, phaseStartTick: 1000, cashMinor: 1_000_000,
    skills: skills.filter(({ id, comingSoon }) => !comingSoon && id !== 'J04' && id !== 'J05').map(({ id }) => id),
    story: { learned: everyNote, hints: false } });
  state.works = { projectId: 'larger-hall', daysLeft: 0 }; openRooms(state);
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

