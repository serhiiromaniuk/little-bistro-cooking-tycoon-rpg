import { describe, expect, it } from 'vitest';
import { findSkill } from '../../src/content/skills';
import { missing } from '../../src/ui/SkillTab';
import { dispatch } from '../../src/core/commands';
import { labQuote } from '../../src/core/lab';
import { STABLE_SERVINGS } from '../../src/core/skills';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

function setup() {
  const s = createGameState(1); s.phase = 'night';
  s.skills = ['F05', 'F06', 'D01', 'D02'];
  s.mastery = { toast: STABLE_SERVINGS };
  s.growth['hero-1'].level = 2; s.growth['hero-1'].sp = 1; s.growth['hero-2'].sp = 1;
  s.batches = [
    { id: 'bread-old', ingredientId: 'bread', count: 1, unitCostMinor: 80, expiresDay: 2 },
    { id: 'bread-new', ingredientId: 'bread', count: 4, unitCostMinor: 700, expiresDay: 2 },
    { id: 'butter', ingredientId: 'butter', count: 2, unitCostMinor: 60, expiresDay: 10 },
    { id: 'mozzarella', ingredientId: 'mozzarella', count: 2, unitCostMinor: 120, expiresDay: 12 },
    { id: 'tomato', ingredientId: 'tomato', count: 2, unitCostMinor: 140, expiresDay: 4 },
    { id: 'cheese', ingredientId: 'cheese', count: 2, unitCostMinor: 150, expiresDay: 7 },
  ];
  return s;
}
const pause = createPauseController();
describe('family lab', () => {
  it('waits until Lev has one dish at «стабільність»', () => {
    const s = setup();
    for (const mastery of [{}, { toast: STABLE_SERVINGS - 1, tea: STABLE_SERVINGS - 1 }] as Record<string, number>[]) {
      s.mastery = mastery;
      expect(dispatch(s, pause, { type: 'ALLOCATE_SKILL', skillId: 'J01' })).toMatchObject({ accepted: false, reason: 'skill-locked' });
      expect(missing(findSkill('J01')!, s.skills, { 'hero-1': 1, 'hero-2': 1 }, s, 0)).toEqual([expect.stringContaining('стабільності')]);
    }
    expect(readSnapshot(createSnapshot({ ...s, skills: [...s.skills, 'J01'] }, 1))).toMatchObject({ ok: false });
    s.mastery = { tea: STABLE_SERVINGS };
    expect(dispatch(s, pause, { type: 'ALLOCATE_SKILL', skillId: 'J01' }).accepted).toBe(true);
    expect(readSnapshot(createSnapshot(s, 1))).toMatchObject({ ok: true });
  });
  it('charges both heroes atomically and refunds them before work', () => {
    const s = setup(); s.growth['hero-2'].sp = 0;
    expect(dispatch(s, pause, { type: 'ALLOCATE_SKILL', skillId: 'J01' })).toMatchObject({ accepted: false, reason: 'not-enough-sp' });
    expect(s.growth['hero-1'].sp).toBe(1); s.growth['hero-2'].sp = 1;
    expect(dispatch(s, pause, { type: 'ALLOCATE_SKILL', skillId: 'J01' }).accepted).toBe(true);
    expect(dispatch(s, pause, { type: 'RESPEC_SKILL', skillId: 'J01' }).accepted).toBe(true);
    expect([s.growth['hero-1'].sp, s.growth['hero-2'].sp]).toEqual([1, 1]);
  });
  it('quotes FIFO, spends once, names a success and keeps it after reload', () => {
    const s = setup(); dispatch(s, pause, { type: 'ALLOCATE_SKILL', skillId: 'J01' });
    const command = { type: 'TRY_VARIANT', variantId: 'toast-cheese-mozzarella', sequence: 0 } as const;
    expect(labQuote(s, command.variantId)).toBe(260);
    expect(dispatch(s, pause, command).accepted).toBe(true);
    const after = structuredClone(s);
    expect(dispatch(s, pause, command)).toMatchObject({ accepted: false, reason: 'stale-trial' });
    expect(s).toEqual(after);
    expect(s.ledger.entries.at(-1)).toMatchObject({ kind: 'waste', amountMinor: 260 });
    for (const name of ['', 'Hello', 'Тост із сиром', 'Дуже довга назва для цієї страви']) {
      expect(dispatch(s, pause, { type: 'NAME_VARIANT', sequence: 1, name })).toMatchObject({ accepted: false, reason: 'invalid-name' });
    }
    expect(dispatch(s, pause, { type: 'NAME_VARIANT', sequence: 1, name: 'Тепла мрія' }).accepted).toBe(true);
    expect(dispatch(s, pause, { type: 'NAME_VARIANT', sequence: 1, name: 'Інша назва' })).toMatchObject({ accepted: false, reason: 'already-saved' });
    expect(dispatch(s, pause, { type: 'RESPEC_SKILL', skillId: 'J01' })).toMatchObject({ accepted: false, reason: 'respec-blocked' });
    const loaded = readSnapshot(createSnapshot(s, 1));
    expect(loaded.ok && loaded.snapshot.state.lab).toEqual(s.lab);
    if (!loaded.ok) throw Error(loaded.reason);
    const restored = loaded.snapshot.state;
    expect(dispatch(restored, pause, { type: 'START_NEXT_DAY' }).accepted).toBe(true);
    expect(restored.history.at(-1)).toMatchObject({ wasteMinor: 260, tally: { wasted: { trial: 260 } } });
    expect(restored.tally.wasted.trial).toBeUndefined();
    const corrupted = createSnapshot(s, 1);
    corrupted.state.lab.book[0]!.name = 'Invalid';
    expect(readSnapshot(corrupted)).toMatchObject({ ok: false, reason: 'corrupt' });
  });
  it('records failure without reputation loss, permits refund and refuses missing stock', () => {
    const s = setup(); dispatch(s, pause, { type: 'ALLOCATE_SKILL', skillId: 'J01' });
    const rep = s.reputation;
    expect(dispatch(s, pause, { type: 'TRY_VARIANT', variantId: 'toast-bread-tomato', sequence: 0 }).accepted).toBe(true);
    expect(s.reputation).toBe(rep);
    expect(dispatch(s, pause, { type: 'NAME_VARIANT', sequence: 1, name: 'Невдача' }).accepted).toBe(false);
    s.batches = []; const before = structuredClone(s);
    expect(dispatch(s, pause, { type: 'TRY_VARIANT', variantId: 'toast-bread-tomato', sequence: 1 })).toMatchObject({ accepted: false, reason: 'no-stock' });
    expect(s).toEqual(before);
    expect(dispatch(s, pause, { type: 'RESPEC_SKILL', skillId: 'J01' }).accepted).toBe(true);
    expect(readSnapshot(createSnapshot(s, 1)).ok).toBe(true);
  });
});
