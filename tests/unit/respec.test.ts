import { describe, expect, it } from 'vitest';
import { items } from '../../src/content/items';
import { findSkill, skills } from '../../src/content/skills';
import { findWorker, staff } from '../../src/content/staff';
import { sellItem } from '../../src/core/items';
import { respecQuote, RESPEC_MINOR, type RespecQuote } from '../../src/core/respec';
import { dismissWorker, hireWorker } from '../../src/core/staff';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';

/** A night on which these nodes are learned and nothing is bought or hired. */
function night(learned: readonly string[]): GameState {
  const state = createGameState(1);
  state.phase = 'night';
  state.skills = [...learned];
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

/** What wiring the quote in will do with it; here only to walk the graph. */
function giveBack(state: GameState, quote: RespecQuote): void {
  expect(quote.allowed).toBe(true);
  state.skills = state.skills.filter(id => id !== quote.skillId);
  state.growth[quote.owner].sp += quote.sp;
  expect(orphans(state)).toEqual([]);
}

const spOf = (owner: HeroId) => skills.filter(skill => skill.owner === owner).reduce((sum, skill) => sum + skill.costSp, 0);

describe('giving skills back', () => {
  it('quotes the price and the owner’s SP for every node that nothing stands on, and changes nothing', () => {
    for (const { id, owner, costSp } of skills) {
      const state = night(withBefore(id));
      const before = structuredClone(state);
      const quote = quoteOf(state, id);
      expect(quote).toEqual({ skillId: id, priceMinor: RESPEC_MINOR, owner, sp: costSp, neededBy: { skills: [], items: [], workers: [] }, allowed: true });
      expect(state).toEqual(before);
      giveBack(state, quote);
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
