// The critical moments of T22 and T23 against the real store (Q11–Q13, Q15): a write that fails, and
// a reload before and after the commit, leave one entry and the right till.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSession as createActualSession, type Session } from '../../src/app/session';
import { LOAN_MINOR, type LedgerKind } from '../../src/core/ledger';
import { createGameState, type GameState } from '../../src/core/state';
import { SaveDatabase } from '../../src/platform/save';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { createSaveWriter } from '../../src/platform/writer';

// These tests start after the comics; their behavior has its own session tests.
function createSession(onMinute: Parameters<typeof createActualSession>[0], options: Parameters<typeof createActualSession>[1] = {}) {
  const state = structuredClone(options.state ?? createGameState(options.seed ?? 0));
  for (const id of ['intro', 'first-evening', 'first-helper', 'first-week'] as const) {
    if (!state.story.learned.includes(id)) state.story.learned.push(id);
  }
  return createActualSession(onMinute, { ...options, state });
}

interface Moment {
  name: string;
  before: () => GameState;
  act: (session: Session) => void;
  /** The same tap once more. Differs from `act` only where the tap alone is what repeats. */
  again?: (session: Session) => void;
  cash: number;
  /** The ledger entries the moment adds, one of each kind. */
  entries: LedgerKind[];
  check?: (state: GameState) => void;
}

function night(change: (state: GameState) => void = () => {}): GameState {
  const state = createGameState(1);
  state.phase = 'night';
  change(state);
  state.ledger.openingMinor = state.cashMinor;
  return state;
}

/** Too little money and no food, which is what brings a loan or the emergency menu. */
function short(state: GameState): void {
  state.cashMinor = 10_000;
  state.batches = [];
}

const eggs = (state: GameState) => state.batches.reduce((sum, batch) => sum + (batch.ingredientId === 'eggs' ? batch.count : 0), 0);

const moments: Moment[] = [
  {
    name: 'buying stock',
    before: night,
    act: session => { session.changeBasket('eggs', 5); session.purchaseBasket(); },
    again: session => session.purchaseBasket(),
    cash: 81_000,
    entries: ['purchase'],
    check: state => expect(eggs(state)).toBe(eggs(night()) + 5),
  },
  {
    name: 'buying equipment',
    before: night,
    act: session => session.buyItem('chalkboard'),
    cash: 65_000,
    entries: ['equipment'],
    check: state => expect(state.items).toEqual(['chalkboard']),
  },
  {
    name: 'selling equipment',
    before: () => night(state => { state.items = ['chalkboard']; }),
    act: session => session.sellItem('chalkboard'),
    cash: 102_500,
    entries: ['resale'],
    check: state => expect(state.items).toEqual([]),
  },
  {
    name: 'the loan',
    before: () => night(short),
    act: session => session.takeLoan(),
    cash: 10_000 + LOAN_MINOR,
    entries: ['loan'],
    check: state => expect(state.loan).toEqual({ borrowedDay: 1, owedMinor: LOAN_MINOR, repaidDay: null }),
  },
  {
    name: 'the emergency menu',
    before: () => night(state => { short(state); state.loan = { borrowedDay: 1, owedMinor: LOAN_MINOR, repaidDay: null }; }),
    act: session => session.takeSupplies(),
    cash: 10_000,
    entries: [],
    check: state => expect(state.batches.map(batch => batch.ingredientId)).toEqual(['tea', 'water', 'bread', 'butter', 'cheese']),
  },
  {
    name: 'hiring',
    before: () => night(state => { state.skills = ['D03', 'D11']; }),
    act: session => session.hireWorker('helper-1'),
    cash: 90_000,
    entries: [],
    check: state => expect(state.staff.map(({ id, works }) => ({ id, works }))).toEqual([{ id: 'helper-1', works: true }]),
  },
  {
    name: 'the evening with a wage and a repayment',
    before: () => {
      const state = night(state => {
        state.day = 5;
        state.skills = ['D03', 'D11'];
        state.loan = { borrowedDay: 1, owedMinor: LOAN_MINOR, repaidDay: null };
      });
      const session = createSession(() => {}, { state });
      session.hireWorker('helper-1');
      // Closing with an empty house: the next tick is the evening.
      return { ...session.exportSave().state, phase: 'closing', tick: 7200, phaseStartTick: 6600 };
    },
    act: session => { session.frame(0); session.frame(100); },
    // Upkeep 100 ₴, the wage 120 ₴, the repayment 50 ₴.
    cash: 63_000,
    entries: ['upkeep', 'wages', 'repayment'],
    check: state => {
      expect(state.phase).toBe('evening');
      expect(state.loan?.owedMinor).toBe(LOAN_MINOR - 5_000);
    },
  },
];

const settle = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

let db: SaveDatabase;
/** While true, writing the primary slot fails as a full disk does, after the backup was rotated. */
let full: boolean;

function open() {
  db = new SaveDatabase(`critical-${crypto.randomUUID()}`);
  full = false;
  db.slots.hook('updating', (_changes, key) => {
    if (full && key === 'primary') throw new DOMException('Quota exceeded', 'QuotaExceededError');
  });
}

async function stored() {
  const read = await db.read();
  if (read.kind !== 'saved') throw Error(read.kind);
  return read.snapshot;
}

/** A page load: whatever the last one held in memory is gone. */
async function load() {
  const snapshot = await stored();
  const writer = createSaveWriter(db, snapshot);
  const session = createSession(() => {}, { state: snapshot.state, restored: true, writer });
  session.resume();
  /** Lets every write asked for so far end, well or badly, and the screen answer it. */
  const written = async () => { await writer.drain().catch(() => {}); await settle(); };
  return { session, written };
}

beforeEach(open);
afterEach(async () => { await db.delete(); });

describe.each(moments)('$name', ({ before, act, again = act, cash, entries, check }) => {
  let start: GameState;
  beforeEach(async () => {
    start = before();
    expect(readSnapshot(createSnapshot(start, 1)).ok).toBe(true);
    await db.write(createSnapshot(start, 1), null);
  });

  /** The one right outcome, in the slot and on the screen. */
  async function expectOnce(session: Session) {
    const { state } = await stored();
    expect(state.cashMinor).toBe(cash);
    expect(state.ledger.entries.map(entry => entry.kind)).toEqual(entries);
    expect(session.cash()).toBe(cash);
    check?.(state);
    return state;
  }

  it('is committed once, and a reload after the commit does not repeat it', async () => {
    const first = await load();
    act(first.session);
    again(first.session);
    await first.written();
    const committed = await expectOnce(first.session);

    const reloaded = await load();
    again(reloaded.session);
    await reloaded.written();
    expect(await expectOnce(reloaded.session)).toEqual(committed);
  });

  it('leaves the save alone when the write fails, and a reload then does it once', async () => {
    const first = await load();
    full = true;
    act(first.session);
    await first.written();
    expect(first.session.saveFailed()).toBe(true);
    expect(first.session.cash()).toBe(start.cashMinor);
    expect((await stored()).state).toEqual(start);

    full = false;
    const reloaded = await load();
    expect(reloaded.session.cash()).toBe(start.cashMinor);
    act(reloaded.session);
    await reloaded.written();
    await expectOnce(reloaded.session);
  });

  it('is written once by the retry of a failed write, also across a reload', async () => {
    const first = await load();
    full = true;
    act(first.session);
    await first.written();
    again(first.session);
    await expect(first.session.retrySave()).rejects.toThrow('Quota exceeded');
    expect((await stored()).state).toEqual(start);

    full = false;
    await first.session.retrySave();
    await first.written();
    first.session.resume();
    again(first.session);
    await first.written();
    const committed = await expectOnce(first.session);

    const reloaded = await load();
    again(reloaded.session);
    await reloaded.written();
    expect(await expectOnce(reloaded.session)).toEqual(committed);
  });
});
