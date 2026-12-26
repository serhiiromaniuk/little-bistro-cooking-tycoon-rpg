import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { decorCategories, decorSpots } from '../../src/content/decor';
import { items } from '../../src/content/items';
import { validateItems } from '../../scripts/validate-content';
import { dispatch, type Command } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { atmosphereOf, atmosphereParts } from '../../src/core/reviews';
import { createGameState, type GameState } from '../../src/core/state';
import { adviceOf } from '../../src/core/story';
import { eveningReport } from '../../src/core/day';
import { DayReport } from '../../src/ui/DayReport';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const send = (state: GameState, command: Command) => dispatch(state, createPauseController(), command);
const decorations = items.filter(item => item.category);

function night() {
  const state = createGameState(1);
  Object.assign(state, { phase: 'night', cashMinor: 500_000, skills: ['F05', 'D01', 'D02', 'D03'] });
  state.ledger.openingMinor = state.cashMinor;
  return state;
}

function reloaded(state: GameState) {
  const read = readSnapshot(createSnapshot(state, 1));
  if (!read.ok) throw Error('save rejected');
  return read.snapshot.state;
}

describe('decorations', () => {
  it('are eight, half without a skill, each with a place in the hall', () => {
    expect(decorations).toHaveLength(8);
    expect(decorations.filter(item => !item.requires)).toHaveLength(4);
    expect(Object.keys(decorSpots).sort()).toEqual(decorations.map(item => item.id).sort());
    expect(validateItems(items)).toEqual([]);
    expect(validateItems([{ id: 'x', name: 'Ікс', priceMinor: 100, category: 'green', atmosphere: 11 }]).join()).toContain('ceiling');
  });

  it.each(decorCategories)('give no more than the ceiling of $id together', ({ id, cap }) => {
    const pieces = decorations.filter(item => item.category === id);
    expect(pieces).toHaveLength(2);
    expect(pieces[0]!.atmosphere! + pieces[1]!.atmosphere!).toBeGreaterThan(cap);
    expect(atmosphereOf(pieces.map(item => item.id))).toBe(50 + cap);
  });

  it('are shown as the base, the sources of each category and the sum', () => {
    const parts = atmosphereParts(['plant', 'ficus', 'lamp', 'chalkboard']);
    expect(parts.categories.map(({ id, pieces, counted }) => [id, pieces.map(piece => piece.id), counted])).toEqual([
      ['green', ['plant', 'ficus'], 10], ['light', ['lamp'], 8], ['wall', [], 0], ['comfort', [], 0],
    ]);
    expect(parts).toMatchObject({ base: 50, total: 68 });
    expect(atmosphereOf(decorations.map(item => item.id))).toBe(100);
  });

  it('are bought and sold like equipment, and both survive a reload', () => {
    const state = night();
    for (const { id } of decorations) expect(send(state, { type: 'BUY_ITEM', itemId: id }).accepted).toBe(true);
    expect(reloaded(state).items).toEqual(decorations.map(item => item.id));
    const before = state.cashMinor;
    expect(send(state, { type: 'SELL_ITEM', itemId: 'sideboard' }).accepted).toBe(true);
    expect(state.cashMinor).toBe(before + 20_000);
    expect(atmosphereOf(reloaded(state).items)).toBe(100 - 4);
    expect(reloaded(state).items).not.toContain('sideboard');
  });

  it('send the evening advice to their own tab', () => {
    const state = createGameState(1);
    Object.assign(state, { day: 2, phase: 'evening', items: ['comfy-chairs'] });
    expect(adviceOf(state)?.choices.map(choice => choice.tab)).toContain('decor');
  });
});

describe('the name and colours', () => {
  it('are chosen at night and kept by the save', () => {
    const state = night();
    expect(state.bistro).toEqual({ name: 'Маленьке бістро', floor: 'honey', wall: 'sage' });
    expect(send(state, { type: 'SET_BISTRO_NAME', name: 'У бабусі Зої' }).accepted).toBe(true);
    expect(send(state, { type: 'PAINT_HALL', floor: 'walnut', wall: 'rose' }).accepted).toBe(true);
    expect(reloaded(state).bistro).toEqual({ name: 'У бабусі Зої', floor: 'walnut', wall: 'rose' });
  });

  it.each(['', ' Бістро', 'Бістро ', 'Bistro', 'Бістро №1', '---', 'Ї'.repeat(25)])('refuse the name «%s»', name => {
    const state = night(), before = structuredClone(state);
    expect(send(state, { type: 'SET_BISTRO_NAME', name })).toMatchObject({ accepted: false, reason: 'invalid-name' });
    expect(state).toEqual(before);
  });

  it('take a name as long as allowed, and one a dish already has', () => {
    const state = night();
    for (const name of ['Ї'.repeat(24), 'Яєчня']) expect(send(state, { type: 'SET_BISTRO_NAME', name }).accepted).toBe(true);
  });

  it('head the day report', () => {
    const report = eveningReport(createGameState(1));
    expect(renderToStaticMarkup(createElement(DayReport, { name: 'Затишок', seed: 1, items: [], report, next: () => {} }))).toContain('Затишок');
  });

  it('refuse an unknown colour and any change by day', () => {
    const state = night();
    expect(send(state, { type: 'PAINT_HALL', floor: 'honey', wall: 'black' })).toMatchObject({ accepted: false, reason: 'unknown-colour' });
    state.phase = 'morning';
    expect(send(state, { type: 'PAINT_HALL', floor: 'cream', wall: 'sage' })).toMatchObject({ accepted: false, reason: 'wrong-phase' });
    expect(send(state, { type: 'SET_BISTRO_NAME', name: 'Затишок' })).toMatchObject({ accepted: false, reason: 'wrong-phase' });
  });

  it('are refused from a save that holds what the game could not', () => {
    for (const bistro of [{ name: 'Bistro', floor: 'honey', wall: 'sage' }, { name: 'Затишок', floor: 'gold', wall: 'sage' }, { name: 'Затишок', floor: 'honey' }]) {
      const state = night();
      state.bistro = bistro as GameState['bistro'];
      expect(readSnapshot(createSnapshot(state, 1))).toEqual({ ok: false, reason: 'corrupt' });
    }
  });
});
