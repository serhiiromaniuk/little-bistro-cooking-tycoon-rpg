import { describe, expect, it } from 'vitest';
import { observe } from '../../src/core/book';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { items } from '../../src/content/items';
import { findSkill, payersOf, skills } from '../../src/content/skills';
import { findWorker, staff } from '../../src/content/staff';
import { sellItem } from '../../src/core/items';
import { respecQuote, respecSkill, RESPEC_MINOR, type RespecQuote } from '../../src/core/respec';
import { dismissWorker, hireWorker } from '../../src/core/staff';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';

/** A night on which these nodes are learned and nothing is bought or hired. */
function night(learned: readonly string[]): GameState {
  const state = createGameState(1);
  state.phase = 'night';
  state.skills = [...learned];
  Object.assign(state, { cashMinor: 1_000_000, ledger: { openingMinor: 1_000_000, entries: [] } });
  return state;
}

/** Every node, everything in the shop and everyone for hire. */
function everything(): GameState {
  const state = night(skills.map(skill => skill.id));
  state.items = items.map(item => item.id);
  for (const worker of staff) expect(hireWorker(state, worker.id)).not.toBeTypeOf('string');
  return state;
}

/** A node with all that stands before it. */
const withBefore = (id: string): string[] => [...new Set([...findSkill(id)!.prerequisites.flatMap(withBefore), id])];
const follows = (later: string, earlier: string) => later !== earlier && withBefore(later).includes(earlier);

function quoteOf(state: GameState, id: string): RespecQuote {
  const quote = respecQuote(state, id);
  if (typeof quote === 'string') throw new Error(`${id}: ${quote}`);
  return quote;
}

/** What is left standing on a node that is not learned. */
const orphans = (state: GameState) => [
  ...state.skills.filter(id => findSkill(id)!.prerequisites.some(before => !state.skills.includes(before))),
  ...items.filter(item => item.requires && state.items.includes(item.id) && !state.skills.includes(item.requires)).map(item => item.id),
  ...state.staff.filter(worker => !state.skills.includes(findWorker(worker.id)!.requires)).map(worker => worker.id),
];

function giveBack(state: GameState, quote: RespecQuote): void {
  expect(quote.allowed).toBe(true);
  expect(respecSkill(state, quote.skillId)).toEqual([{ type: 'SKILL_REFUNDED', skillId: quote.skillId }]);
  expect(orphans(state)).toEqual([]);
}

const spOf = (hero: HeroId) => skills.filter(skill => payersOf(skill).includes(hero)).reduce((sum, skill) => sum + skill.costSp, 0);

describe('giving skills back', () => {
  it('quotes the price and the payers’ SP for every node that nothing stands on, then gives it back', () => {
    for (const skill of skills) {
      const { id, costSp } = skill;
      const state = night(withBefore(id));
      const before = structuredClone(state);
      const quote = quoteOf(state, id);
      expect(quote).toEqual({ skillId: id, priceMinor: RESPEC_MINOR, owners: payersOf(skill), sp: costSp, neededBy: { skills: [], items: [], workers: [] }, holds: [], allowed: true });
      expect(state).toEqual(before);
      giveBack(state, quote);
      expect(state.cashMinor).toBe(before.cashMinor - RESPEC_MINOR);
      for (const hero of ['hero-1', 'hero-2'] as const) expect(state.growth[hero].sp).toBe(payersOf(skill).includes(hero) ? costSp : 0);
    }
    expect(RESPEC_MINOR).toBe(20_000);
  });

  it('refuses every node with the list of all that needs it first', () => {
    const state = everything();
    for (const { id } of skills) {
      const later = skills.filter(skill => follows(skill.id, id)).map(skill => skill.id);
      const chain = [id, ...later];
      const quote = quoteOf(state, id);
      expect([...quote.neededBy.skills].sort(), id).toEqual(later.sort());
      expect(quote.neededBy.items, id).toEqual(items.filter(item => chain.includes(item.requires!)).map(item => item.id));
      expect(quote.neededBy.workers, id).toEqual(staff.filter(worker => chain.includes(worker.requires)).map(worker => worker.id));
      expect(quote.allowed, id).toBe(!later.length && !items.some(item => item.requires === id) && !staff.some(worker => worker.requires === id));
    }
  });

  it('is refused for one following node, owned item or hired worker alone', () => {
    for (const { id, prerequisites } of skills) {
      for (const before of prerequisites) expect(quoteOf(night(withBefore(id)), before)).toMatchObject({ allowed: false, neededBy: { skills: expect.arrayContaining([id]) } });
    }
    for (const item of items) {
      if (!item.requires) continue;
      const state = night(withBefore(item.requires));
      state.items = [item.id];
      expect(quoteOf(state, item.requires)).toMatchObject({ allowed: false, neededBy: { skills: [], items: [item.id], workers: [] } });
    }
    for (const worker of staff) {
      const state = night(withBefore(worker.requires));
      hireWorker(state, worker.id);
      // Off the shift, he is still on the books.
      state.staff[0]!.works = false;
      expect(quoteOf(state, worker.requires)).toMatchObject({ allowed: false, neededBy: { skills: [], items: [], workers: [worker.id] } });
    }
  });

  it('gives back every SP, node by node, once what is in the way is sold and dismissed', () => {
    const state = everything();
    while (state.skills.length) {
      const quotes = state.skills.map(id => quoteOf(state, id));
      const next = quotes.find(quote => quote.allowed);
      if (next) { giveBack(state, next); continue; }
      // A node with no node after it can always be cleared by selling and dismissing.
      const held = quotes.find(quote => !quote.neededBy.skills.length)!;
      for (const id of held.neededBy.items) expect(sellItem(state, id)).not.toBeTypeOf('string');
      for (const id of held.neededBy.workers) expect(dismissWorker(state, id)).not.toBeTypeOf('string');
    }
    expect([state.growth['hero-1'].sp, state.growth['hero-2'].sp]).toEqual([spOf('hero-1'), spOf('hero-2')]);
  });

  it('answers only at night, about a known node that is learned', () => {
    const state = night(['F01']);
    expect(respecQuote(state, 'nothing')).toBe('unknown-skill');
    expect(respecQuote(state, 'F03')).toBe('not-owned');
    state.phase = 'service';
    expect(respecQuote(state, 'F01')).toBe('wrong-phase');
  });
});

const pause = createPauseController();
const reload = (state: GameState) => readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).ok;
const refund = (state: GameState, skillId: string) => dispatch(state, pause, { type: 'RESPEC_SKILL', skillId });

describe('safe refunds', () => {
  /** A saved night with these nodes, with hero levels high enough for any SP that comes back. */
  function saved(learned: readonly string[]): GameState {
    const state = night(learned);
    for (const growth of Object.values(state.growth)) growth.level = 30;
    state.wroteOff = true;
    return state;
  }

  it('returns a point to each hero for the joint node, for money, and lets it be bought again', () => {
    const state = saved(withBefore('J02'));
    expect(refund(state, 'J02').accepted).toBe(true);
    expect([state.growth['hero-1'].sp, state.growth['hero-2'].sp]).toEqual([1, 1]);
    expect(state.ledger.entries).toMatchObject([{ kind: 'equipment', amountMinor: RESPEC_MINOR, entityId: 'respec-J02' }]);
    expect(reload(state)).toBe(true);
    expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'J02' }).accepted).toBe(true);
    // A second time on the same night is another entry.
    expect(refund(state, 'J02').accepted).toBe(true);
    expect(state.cashMinor).toBe(1_000_000 - 2 * RESPEC_MINOR);
    expect(reload(state)).toBe(true);
  });

  it('takes nothing without the money, outside the night or while something stands on the node', () => {
    const attempt = (state: GameState, id: string, reason: string) => {
      const before = structuredClone(state);
      expect(refund(state, id)).toMatchObject({ accepted: false, reason });
      expect(state).toEqual(before);
    };
    const poor = saved(['F01']);
    Object.assign(poor, { cashMinor: RESPEC_MINOR - 100, ledger: { openingMinor: RESPEC_MINOR - 100, entries: [] } });
    attempt(poor, 'F01', 'not-enough-money');
    attempt(saved(['F01', 'F03']), 'F01', 'respec-blocked');
    const open = saved(['F01']);
    open.phase = 'morning';
    attempt(open, 'F01', 'wrong-phase');
  });

  /** Each of these leaves saved data that only the node keeps valid. */
  const held: [string, string, (state: GameState) => void, (state: GameState) => void][] = [
    ['preps', 'F08', state => { state.items = ['containers']; state.preps = [{ id: 'prep-1', dishId: 'salad', costsMinor: [100], boosted: 0, worked: 210, lastDay: state.day + 2 }]; },
      state => { state.preps[0]!.lastDay = state.day + 1; }],
    ['lessons', 'F10', state => { state.training.learning = 'soup'; }, state => { state.training.learning = null; }],
    ['fittings', 'D09', state => { state.day = 8; state.fitted = { stove: 'turbo-burner' }; }, state => { state.fitted = {}; }],
    ['priorities', 'D12', state => { hireWorker(state, 'helper-1'); state.staff[0]!.jobs.reverse(); }, state => { state.staff[0]!.jobs.reverse(); }],
    ['dish', 'J02', state => { state.familyDish = 'tea'; }, state => { state.familyDish = null; }],
  ];

  it.each(held)('refuses while %s hold %s, which the save would not survive without', (hold, id, use, clear) => {
    const state = saved(withBefore(id));
    use(state);
    // Workers stand on the nodes that hire them, which are asked separately.
    expect(quoteOf(state, id)).toMatchObject({ holds: [hold] });
    expect(refund(state, id)).toMatchObject({ accepted: false, reason: 'respec-blocked' });
    expect(reload(state)).toBe(true);
    const without = { ...state, skills: state.skills.filter(other => other !== id) };
    expect(reload(without)).toBe(false);
    clear(state);
    expect(quoteOf(state, id).holds).toEqual([]);
    expect(refund(state, id).accepted).toBe(true);
    expect(reload(state)).toBe(true);
  });

  it('keeps D10 while today has a paid patch', () => {
    const state = saved(withBefore('D10'));
    state.patchTicks = [0];
    expect(quoteOf(state, 'D10')).toMatchObject({ allowed: false, holds: ['patches'] });
  });

  it('keeps the record of breaks, an early closing and the guest book, so relearning earns nothing twice', () => {
    const breaks = saved(['F11']);
    Object.assign(breaks, { day: 4, breaks: 3 });
    expect(refund(breaks, 'F11').accepted).toBe(true);
    expect(breaks.breaks).toBe(3);
    expect(reload(breaks)).toBe(true);

    const early = saved(['D03', 'D04', 'D05']);
    early.earlyCloseTicks = 0;
    expect(refund(early, 'D05').accepted).toBe(true);
    expect(early.earlyCloseTicks).toBe(0);
    expect(reload(early)).toBe(true);
    expect(reload({ ...early, phase: 'evening' })).toBe(false);

    const book = saved(['D01']);
    observe(book, 'student:returns');
    book.book.visits.student = 1;
    const xp = book.growth['hero-2'].xp;
    expect(refund(book, 'D01').accepted).toBe(true);
    expect(reload(book)).toBe(true);
    expect(dispatch(book, pause, { type: 'ALLOCATE_SKILL', skillId: 'D01' }).accepted).toBe(true);
    observe(book, 'student:returns');
    expect(book.growth['hero-2'].xp).toBe(xp);
  });
});
