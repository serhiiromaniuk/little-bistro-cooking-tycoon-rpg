// The sections of the night open as they become usable (docs/Playtest1.md (a) 1).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { dispatch, type Command } from '../../src/core/commands';
import { knownDishes } from '../../src/core/items';
import { BUILD_MARK_MINOR, post } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import { sectionsOf } from '../../src/core/story';
import { createSnapshot, readSnapshot, SCHEMA_VERSION } from '../../src/platform/snapshot';
import type { NightData } from '../../src/ui/NightScreen';
import { Heroes } from '../../src/ui/SkillTab';

const FIRST_NIGHT = ['stock', 'shop', 'menu', 'shift', 'decor', 'skills'];

function night(day = 1): GameState {
  const state = createGameState(1);
  Object.assign(state, { day, phase: 'night' });
  state.growth['hero-2'] = { level: 3, xp: 4, sp: 2, today: 0 };
  // «Меню» has its own mark for new recipes, tested with their cards.
  state.newRecipes.seen = knownDishes(state).map(({ id }) => id);
  return state;
}
const open = (state: GameState) => sectionsOf(state).sections.map(({ id }) => id);
const fresh = (state: GameState) => sectionsOf(state).sections.filter(({ isNew }) => isNew).map(({ id }) => id);
const send = (state: GameState, command: Command) => dispatch(state, createPauseController(), command);

describe('open sections', () => {
  it('starts with the sections of the first night, none of them new', () => {
    const state = night();
    expect(open(state)).toEqual(FIRST_NIGHT);
    expect(fresh(state)).toEqual([]);
    expect(BUILD_MARK_MINOR).toBe(150_000);
  });

  it.each([['D01', 'book'], ['D11', 'staff'], ['F10', 'staff'], ['J01', 'lab']])('opens a new section with %s', (skill, section) => {
    const state = night();
    state.skills = [skill];
    expect(open(state)).toContain(section);
    expect(fresh(state)).toEqual([section]);
  });

  it('marks a section new until it is first opened, and opens no closed one', () => {
    const state = night();
    expect(send(state, { type: 'OPEN_SECTION', section: 'book' })).toMatchObject({ accepted: false, reason: 'closed-section' });
    expect(send(state, { type: 'OPEN_SECTION', section: 'stock' })).toMatchObject({ accepted: true, changed: false });
    state.skills = ['D01'];
    expect(send(state, { type: 'OPEN_SECTION', section: 'book' }).events).toEqual([{ type: 'SECTION_OPENED', section: 'book' }]);
    expect(fresh(state)).toEqual([]);
    expect(send(state, { type: 'OPEN_SECTION', section: 'book' }).changed).toBe(false);
  });

  it('opens the building once the till has held 1500 ₴, also when the money is spent before the night', () => {
    const state = createGameState(1);
    state.phase = 'service';
    post(state, 'sale', BUILD_MARK_MINOR - state.cashMinor - 1, 'order-1');
    expect(open({ ...state, phase: 'night' })).not.toContain('build');
    post(state, 'sale', 1, 'order-2');
    post(state, 'purchase', state.cashMinor, 'all-of-it');
    state.phase = 'night';
    state.newRecipes.seen.push('salad');
    expect(state.cashMinor).toBe(0);
    expect(fresh(state)).toEqual(['build']);
  });

  it('opens the building when Day 7 is over, however poor the till', () => {
    const state = night(7);
    expect(open({ ...state, phase: 'service' })).not.toContain('build');
    expect(open({ ...state, phase: 'evening' })).toContain('build');
    expect(open(state)).toContain('build');
    expect(open({ ...state, day: 6 })).not.toContain('build');
    expect(open({ ...state, day: 8, phase: 'morning' })).toContain('build');
  });

  it('hides the book after a respec of D01, moves to the heroes, and does not call it new again', () => {
    const state = night();
    expect(send(state, { type: 'ALLOCATE_SKILL', skillId: 'D01' }).accepted).toBe(true);
    send(state, { type: 'OPEN_SECTION', section: 'book' });
    expect(sectionsOf(state, 'book').focus).toBe('book');
    expect(send(state, { type: 'RESPEC_SKILL', skillId: 'D01' }).accepted).toBe(true);
    expect(open(state)).not.toContain('book');
    expect(sectionsOf(state, 'book').focus).toBe('skills');
    expect(sectionsOf(state, 'stock').focus).toBe('stock');
    send(state, { type: 'ALLOCATE_SKILL', skillId: 'D01' });
    expect(open(state)).toContain('book');
    expect(fresh(state)).toEqual([]);
  });
});

describe('saved sections', () => {
  it('keeps the mark and the opened sections, and refuses an older or a broken save', () => {
    const state = night();
    state.reachedBuildMoney = true;
    state.story.opened = ['build'];
    const save = createSnapshot(state, 1);
    const read = readSnapshot(save);
    expect(read.ok && [read.snapshot.state.reachedBuildMoney, read.snapshot.state.story.opened]).toEqual([true, ['build']]);
    expect(readSnapshot({ ...save, schemaVersion: SCHEMA_VERSION - 1 })).toEqual({ ok: false, reason: 'unsupported-version' });
    for (const broken of [{ reachedBuildMoney: 1 }, ...[['stock'], ['build', 'build'], 'build'].map(opened => ({ story: { ...state.story, opened } }))]) {
      expect(readSnapshot({ ...save, state: { ...save.state, ...broken } }), JSON.stringify(broken)).toEqual({ ok: false, reason: 'corrupt' });
    }
  });

  it('saves a section as it is opened and takes its mark off the screen', () => {
    const state = night();
    state.skills = ['D01'];
    const saves: GameState[] = [];
    const writer = { autosave: (s: GameState) => { saves.push(structuredClone(s)); return Promise.resolve(); }, drain: () => Promise.resolve() } as unknown as import('../../src/platform/writer').SaveWriter;
    state.rack.plate = 2;
    state.wares.plate.clean -= 2;
    const session = createSession(() => {}, { state, writer });
    const shown = () => JSON.parse(session.nightSnapshot()) as NightData;
    expect(shown().dirtyWare).toBe(2);
    expect(shown().opened).toEqual([]);
    session.openSection('book');
    expect(shown().opened).toEqual(['book']);
    expect(saves.at(-1)!.story.opened).toEqual(['book']);
  });
});

it('shows each hero with level, experience, points and learned skills, a joint one under both', () => {
  const state = night();
  state.skills = ['D01', 'J05'];
  const markup = renderToStaticMarkup(createElement(Heroes, { data: { growth: state.growth, sp: { 'hero-1': 0, 'hero-2': 2 }, skills: state.skills } }));
  const [lev, mira] = markup.split('</section>') as [string, string];
  expect(lev).toContain('Лев · рівень 1');
  expect(lev).toContain('досвід 0 з 30 · очок: 0');
  expect(lev).toContain('Вивчено: Місце для своїх');
  expect(mira).toContain('Міра · рівень 3');
  expect(mira).toContain('досвід 4 з 60 · очок: 2');
  expect(mira).toContain('Вивчено: Цікаві спостереження, Місце для своїх');
  expect(mira).toContain('Відкриває книгу гостей');
});
