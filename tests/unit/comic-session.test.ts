import { expect, test } from 'vitest';
import { createSession } from '../../src/app/session';
import { comicOf, explanationOf } from '../../src/core/story';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

test('each comic appears at its moment and is remembered in a valid save', () => {
  const state = createGameState(1);
  expect(comicOf(state)).toBe('intro');
  state.story.learned.push('intro');
  expect(comicOf(state)).toBeNull();
  state.phase = 'evening';
  expect(comicOf(state)).toBe('first-evening');
  state.story.learned.push('first-evening');
  state.phase = 'night';
  state.staff.push({ id: 'helper-1', works: true, cell: { x: 3, y: 6 }, walk: null, task: null } as typeof state.staff[number]);
  expect(comicOf(state)).toBe('first-helper');
  state.story.learned.push('first-helper');
  state.day = 7;
  state.phase = 'evening';
  expect(comicOf(state)).toBe('first-week');
  state.story.learned.push('first-week');
  expect(comicOf(state)).toBeNull();
  const valid = createGameState(1);
  valid.story.learned = [...state.story.learned];
  expect(readSnapshot(createSnapshot(valid, 1)).ok).toBe(true);
});

test('comic holds the clock, marks only on closing, and replay preserves pause', () => {
  const session = createSession(() => {});
  expect(session.comic()).toBe('intro');
  session.frame(0); session.frame(1000);
  expect(session.snapshot()).toMatchObject({ tick: 0, paused: true, reasons: ['story'] });
  expect(session.exportSave().state.story.learned).not.toContain('intro');
  const reloaded = createSession(() => {}, { state: session.exportSave().state, restored: true });
  expect(reloaded.comic()).toBe('intro');
  session.closeComic();
  expect(session.exportSave().state.story.learned).toContain('intro');
  expect(session.paused()).toBe(false);
  session.frame(2000); session.frame(2100);
  expect(session.snapshot().tick).toBe(1);
  session.pause(); session.readComic('intro'); session.closeComic();
  expect(session.paused()).toBe(true);
  session.resume();
  expect(session.paused()).toBe(false);
});

test('an interruption during a comic still requires resume', () => {
  const session = createSession(() => {});
  session.interrupt('hidden'); session.clear('hidden'); session.closeComic();
  expect(session.paused()).toBe(true);
  session.resume();
  expect(session.paused()).toBe(false);
});

test('starting upright lets the intro lead straight into the morning after rotation', () => {
  const session = createSession(() => {});
  session.interrupt('portrait');
  session.clear('portrait');
  session.closeComic();
  expect(session.paused()).toBe(false);
  expect(session.snapshot().phase).toBe('morning');
});

test.each([['first-evening', 1, 'evening'], ['first-week', 7, 'evening'], ['first-month', 30, 'evening']] as const)('%s opens and holds its report', (id, day, phase) => {
  const state = createGameState(1);
  state.day = day; state.phase = phase;
  state.story.learned = ['intro'];
  const session = createSession(() => {}, { state });
  expect(session.comic()).toBe(id);
  session.frame(0); session.frame(5000);
  expect(session.snapshot().tick).toBe(state.tick);
  session.closeComic();
  expect(session.exportSave().state.story.learned).toContain(id);
});

test('naming the first family dish opens its strip, and skip, reload and replay keep the dish and stock', () => {
  const state = createGameState(1);
  state.phase = 'night'; state.skills = ['F05', 'F06', 'D01', 'D02', 'J01']; state.story.learned = ['intro', 'first-evening'];
  state.mastery = { toast: 8 };
  state.batches = [
    { id: 'bread', ingredientId: 'bread', count: 2, unitCostMinor: 700, expiresDay: 3 },
    { id: 'butter', ingredientId: 'butter', count: 2, unitCostMinor: 600, expiresDay: 11 },
    { id: 'mozzarella', ingredientId: 'mozzarella', count: 2, unitCostMinor: 2000, expiresDay: 13 },
  ];
  const session = createSession(() => {}, { state });
  session.tryVariant('toast-cheese-mozzarella', 0);
  expect(session.comic()).toBeNull();
  session.nameVariant(1, 'Тепла мрія');
  expect(session.comic()).toBe('first-dish');
  const unread = session.exportSave().state;
  const kept = { lab: unread.lab, batches: unread.batches, ledger: unread.ledger };
  expect(kept.lab.book).toEqual([{ variantId: 'toast-cheese-mozzarella', name: 'Тепла мрія' }]);

  const loaded = readSnapshot(createSnapshot(unread, 1));
  if (!loaded.ok) throw new Error(loaded.reason);
  const reloaded = createSession(() => {}, { state: loaded.snapshot.state, restored: true });
  expect(reloaded.comic()).toBe('first-dish');
  // The one way out is the same for «Пропустити» and for the last panel.
  reloaded.closeComic();
  expect(reloaded.comic()).toBeNull();
  reloaded.pause(); reloaded.readComic('first-dish');
  expect(reloaded.comic()).toBe('first-dish');
  reloaded.closeComic();
  const after = reloaded.exportSave().state;
  expect(after).toMatchObject(kept);
  expect(after.story.learned.filter(id => id === 'first-dish')).toHaveLength(1);
  expect(readSnapshot(createSnapshot(after, 2)).ok).toBe(true);
});

test('choosing the first late shift brings its card, once', () => {
  const state = createGameState(1);
  state.phase = 'night'; state.story.hints = true;
  expect(explanationOf(state)).not.toBe('late-shift');
  state.shiftHours = 13;
  // No night hint is left to stand before it.
  state.story.learned = ['stock', 'shop', 'skill'];
  expect(explanationOf(state)).toBe('late-shift');
  state.story.learned.push('late-shift');
  expect(explanationOf(state)).not.toBe('late-shift');
  expect(readSnapshot(createSnapshot({ ...createGameState(1), story: state.story }, 1)).ok).toBe(true);
});

test('hiring opens the helper strip immediately', () => {
  const state = createGameState(1);
  state.phase = 'night'; state.skills.push('D11'); state.story.learned = ['intro', 'first-evening'];
  const session = createSession(() => {}, { state });
  session.hireWorker('helper-1');
  expect(session.comic()).toBe('first-helper');
  session.closeComic();
  expect(session.exportSave().state.story.learned).toContain('first-helper');
});


test('the first month opens only on its evening and stays closed after reload', () => {
  const state = createGameState(1);
  state.story.learned = ['intro', 'first-evening', 'first-week'];
  state.day = 29; state.phase = 'evening';
  expect(comicOf(state)).toBeNull();
  state.day = 30; state.phase = 'service';
  expect(comicOf(state)).toBeNull();
  state.phase = 'evening';
  const session = createSession(() => {}, { state });
  expect(session.comic()).toBe('first-month');
  session.closeComic();
  const saved = session.exportSave().state;
  expect(comicOf(saved)).toBeNull();
  // Validate the persisted learned IDs independently of the synthetic day and phase.
  const valid = createGameState(1); valid.story = saved.story;
  const result = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(valid, 1))));
  if (!result.ok) throw new Error(result.reason);
  state.story = result.snapshot.state.story;
  expect(comicOf(state)).toBeNull();
});
