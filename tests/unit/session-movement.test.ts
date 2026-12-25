import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { createGameState } from '../../src/core/state';

describe('session walking', () => {
  it('interpolates the active hero from the driver remainder and keeps the other at rest', () => {
    const session = createSession(() => {});
    session.frame(0);
    session.walkTo('fridge');
    session.frame(150);
    const [first, second] = session.heroes();
    expect(first.walk?.stepTicks).toBe(1);
    expect(first.foot).toEqual({ x: 1.5, y: 3 });
    expect(second.foot).toEqual({ x: 9, y: 3 });
    expect(second.walk).toBeNull();
    session.selectHero('hero-2');
    session.walkTo('table-2');
    expect(session.heroes()[1]!.walk?.targetId).toBe('table-2');
  });

  it('walks across the morning boundary without losing a step or pausing', () => {
    const state = createGameState(0);
    state.tick = 599;
    const session = createSession(() => {}, { state });
    session.frame(0);
    session.walkTo('fridge');
    session.frame(100);
    expect(session.snapshot()).toMatchObject({ tick: 600, phase: 'service', paused: false });
    expect(session.heroes()[0]!.walk?.stepTicks).toBe(1);
    session.frame(300);
    expect(session.snapshot().tick).toBe(602);
    expect(session.heroes()[0]!.cell).toEqual({ x: 1, y: 3 });
  });

  it('stops ticks and rejects new walks at the service limit', () => {
    const state = createGameState(0);
    Object.assign(state, { tick: 6599, phase: 'service', phaseStartTick: 600 });
    const session = createSession(() => {}, { state });
    session.frame(0);
    session.frame(250);
    expect(session.snapshot()).toMatchObject({ tick: 6600, paused: false });
    session.walkTo('fridge');
    expect(session.heroes()[0]!.walk).toBeNull();
    session.frame(500);
    expect(session.snapshot().tick).toBe(6600);
  });

  it('asks for a portrait switch instead of ordering across zones in overview, except at the pass', () => {
    const session = createSession(() => {});
    session.toggleOverview();
    session.walkTo('table-2');
    expect(session.switchPrompt()).toBe('dining');
    expect(session.heroes().map(({ walk }) => walk)).toEqual([null, null]);
    expect(session.activeHero()).toBe('hero-1');
    expect(session.overview()).toBe(true);
    session.walkTo('pass');
    expect(session.switchPrompt()).toBeNull();
    expect(session.heroes().map(({ walk }) => walk?.targetId ?? null)).toEqual(['pass', null]);
    session.walkTo('table-2');
    session.pause();
    expect(session.switchPrompt()).toBeNull();
    session.walkTo('table-2');
    expect(session.switchPrompt()).toBeNull();
  });

  it('orders the active hero across zones in overview when no hero is there to switch to', () => {
    const state = createGameState(0);
    state.view = 'overview';
    state.characters[0]!.cell = { x: 7, y: 4 };
    const session = createSession(() => {}, { state });
    session.walkTo('fridge');
    expect(session.switchPrompt()).toBeNull();
    expect(session.heroes().map(({ walk }) => walk?.targetId ?? null)).toEqual(['fridge', null]);
  });
});
