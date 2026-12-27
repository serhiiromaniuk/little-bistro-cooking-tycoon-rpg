import { describe, expect, it } from 'vitest';
import { createSession as createActualSession, SWITCH_PROMPT_TICKS } from '../../src/app/session';
import { createGameState } from '../../src/core/state';

// These tests start after the comics; their behavior has its own session tests.
function createSession(onMinute: Parameters<typeof createActualSession>[0], options: Parameters<typeof createActualSession>[1] = {}) {
  const state = structuredClone(options.state ?? createGameState(options.seed ?? 0));
  for (const id of ['intro', 'first-evening', 'first-helper', 'first-week'] as const) {
    if (!state.story.learned.includes(id)) state.story.learned.push(id);
  }
  return createActualSession(onMinute, { ...options, state });
}

describe('session walking', () => {
  it('interpolates the active hero from the driver remainder and keeps the other at rest', () => {
    const session = createSession(() => {});
    session.frame(0);
    session.walkTo('fridge');
    session.frame(150);
    const [first, second] = session.heroes();
    expect(first.walk?.stepTicks).toBe(1);
    expect(first.foot).toEqual({ x: 1.5, y: 3 });
    expect(first.step).toEqual({ dx: -1, dy: 0, distance: 0.5 });
    expect(second.foot).toEqual({ x: 7, y: 4 });
    expect(second.walk).toBeNull();
    session.selectHero('hero-2');
    session.walkTo('table-1');
    expect(session.heroes()[1]!.walk?.targetId).toBe('table-1');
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

  it.each([false, true])('names whose work a foreign tap is and offers the switch, moving nobody (overview %s)', (overview) => {
    const session = createSession(() => {});
    if (overview) session.toggleOverview();
    for (const target of ['table-2', 'entrance', 'cash-desk']) {
      session.walkTo(target);
      expect(session.switchPrompt(), target).toBe('hero-2');
    }
    expect(session.rejection()).toBeNull();
    expect(session.heroes().map(({ walk, task }) => walk ?? task)).toEqual([null, null]);
    expect(session.activeHero()).toBe('hero-1');
    expect(session.overview()).toBe(overview);
    session.walkTo('pass');
    expect(session.switchPrompt()).toBeNull();
    expect(session.heroes().map(({ walk }) => walk?.targetId ?? null)).toEqual(['pass', null]);
    session.selectHero('hero-2');
    for (const target of ['dry-shelf', 'fridge', 'cutting-board', 'stove', 'sink', 'drainer', 'counter', 'tea-corner', 'shelf']) {
      session.walkTo(target);
      expect(session.switchPrompt(), target).toBe('hero-1');
    }
    expect(session.heroes()[1]!.walk).toBeNull();
    session.selectHero('hero-1');
    expect(session.switchPrompt()).toBeNull();
    session.walkTo('table-2');
    session.pause();
    expect(session.switchPrompt()).toBeNull();
    session.walkTo('table-2');
    expect(session.switchPrompt()).toBeNull();
  });

  it('takes the offer back after a while, and tells the HUD', () => {
    const session = createSession(() => {});
    const shown: (string | null)[] = [];
    session.subscribe(() => { if (shown.at(-1) !== session.switchPrompt()) shown.push(session.switchPrompt()); });
    let now = 0;
    session.frame(now);
    session.walkTo('table-1');
    for (let i = 0; i < SWITCH_PROMPT_TICKS - 1; i++) session.frame(now += 100);
    expect(session.switchPrompt()).toBe('hero-2');
    session.frame(now += 100);
    expect(shown).toEqual(['hero-2', null]);
  });
});
