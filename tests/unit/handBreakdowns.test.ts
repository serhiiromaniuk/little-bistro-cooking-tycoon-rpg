import { takeForPrep } from '../../src/core/recipes';
import { raw } from './waiting';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { breakdownOf, handWorkRate, SLOW_PERCENT } from '../../src/core/breakdowns';
import { createGameState } from '../../src/core/state';
import { advanceTasks } from '../../src/core/tasks';
import { advanceStaff, hireWorker } from '../../src/core/staff';
import { DistrictBulletin } from '../../src/ui/DistrictBulletin';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const handWorkBreakdown = (seed: number, day: number) => breakdownOf(seed, day, []);
const seedFor = (id: string) => {
  const seed = Array.from({ length: 1000 }, (_, i) => i).find(i => handWorkBreakdown(i, 8)?.fault.id === id);
  if (seed === undefined) throw new Error(`No seed for ${id}`);
  return seed;
};

describe('hand-work breakdowns', () => {
  it.each(['cutting-board', 'counter', 'sink'])('slows %s, without affecting another station', id => {
    const seed = seedFor(id);
    const total = (target: string, rate: number) => Array.from({ length: 150 }, (_, tick) => handWorkRate({ seed, day: 8, items: [], repairTick: null, patchTicks: [], fitted: {}, skills: [], tick }, target, rate)).reduce((a, b) => a + b, 0);
    expect(total(id, 3)).toBe(150 * 3 * 100 / SLOW_PERCENT);
    expect(total('entrance', 3)).toBe(150 * 3);
    expect(handWorkBreakdown(seed, 7)).toBeNull();
  });

  it('slows Lev, the cook and assistant on the board, including after reload', () => {
    const seed = seedFor('cutting-board');
    const state = createGameState(seed);
    state.day = 8;
    const hero = state.characters[0]!;
    hero.cell = { x: 2, y: 1 };
    hero.carrying = raw('salad');
    hero.task = { operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: 'salad' };
    for (let tick = 0; tick < 30; tick++) { state.tick = tick; advanceTasks(state); }
    expect(hero.task!.progress).toBe(72);
    state.tick = 30;
    const saved = readSnapshot(createSnapshot(state, 1));
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const restored = saved.snapshot.state;
    for (let tick = 30; tick < 60; tick++) { restored.tick = tick; advanceTasks(restored); }
    expect(restored.characters[0]!.task!.progress).toBe(144);

    for (const id of ['cook-1', 'assistant-1']) {
      const game = createGameState(seed);
      game.day = 8; game.phase = 'night'; game.skills = ['F10'];
      expect(hireWorker(game, id)).not.toBe('skill-locked');
      game.phase = 'service';
      game.items.push('containers');
      game.menu.push('salad');
      game.batches.push(...(['tomato', 'cucumber', 'oil'] as const).map(ingredientId => ({ id: ingredientId, ingredientId, count: 3, unitCostMinor: 100, expiresDay: null })));
      game.assistantPrep = { dishId: 'salad', count: 1 };
      const worker = game.staff[0]!;
      worker.carrying = id === 'assistant-1' ? takeForPrep(game, 'salad', 1, true) : { ...raw('salad'), byStaff: true };
      worker.task = { operationId: 'chop', targetId: 'cutting-board', stage: 'working', progress: 0 };
      for (let tick = 0; tick < 30; tick++) { game.tick = tick; advanceStaff(game); }
      expect(worker.task?.progress, id).toBe(72);
    }
  });

  it('warns tomorrow and shows the same fault in the morning', () => {
    const seed = seedFor('counter');
    const fault = handWorkBreakdown(seed, 8)!;
    const evening = renderToStaticMarkup(createElement(DistrictBulletin, { seed, day: 8, items: [] }));
    const morning = renderToStaticMarkup(createElement(DistrictBulletin, { seed, day: 8, items: [], morning: true }));
    expect(evening).toContain(fault.fault.forecast);
    expect(evening).toContain(fault.stillWorks);
    expect(morning).toContain(fault.fault.headline);
    expect(morning).toContain(fault.stillWorks);
    expect(renderToStaticMarkup(createElement(DistrictBulletin, { seed, day: 7, items: [] }))).not.toContain(fault.fault.forecast);
  });
});
