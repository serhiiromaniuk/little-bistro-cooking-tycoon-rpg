import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { pan } from './waiting';
import { aggregateNotices, heatNotices, guestNotices, type Notice } from '../../src/ui/notices';
import { createSession as createActualSession } from '../../src/app/session';
import { createGameState } from '../../src/core/state';
import { Hud } from '../../src/ui/Hud';

// These tests start after the comics; their behavior has its own session tests.
function createSession(onMinute: Parameters<typeof createActualSession>[0], options: Parameters<typeof createActualSession>[1] = {}) {
  const state = structuredClone(options.state ?? createGameState(options.seed ?? 0));
  for (const id of ['intro', 'first-evening', 'first-helper', 'first-week'] as const) {
    if (!state.story.learned.includes(id)) state.story.learned.push(id);
  }
  return createActualSession(onMinute, { ...options, state });
}

const fixtures: Notice[] = [
  { id: 'z', urgency: 'critical', reason: 'Друга причина' },
  { id: 'a', urgency: 'critical', reason: 'Перша причина' },
  { id: 'b', urgency: 'warning', reason: 'Попередження' },
];

describe('offscreen notices', () => {
  it('orders by urgency and stable ID regardless of input order', () => {
    expect(aggregateNotices([])).toBeNull();
    for (const input of [fixtures, [...fixtures].reverse()]) {
      expect(aggregateNotices(input)).toEqual({ urgency: 'critical', reasons: [fixtures[1], fixtures[0], fixtures[2]] });
    }
  });

  it('shows just the first signal until the day panel opens', () => {
    const html = renderToStaticMarkup(createElement(Hud, { minute: 0, clock: { day: 1, phase: 'morning', minute: 510 }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '', notices: fixtures.slice(0, 2) }));
    expect(html).toContain('hero-signal-critical');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Перша причина');
    expect(html).not.toContain('Друга причина');
  });
});

describe('stove notices', () => {
  it('raises the urgency of each stage while the dining room is framed', () => {
    expect(heatNotices(null, 'fried-eggs', 'dining')).toEqual([]);
    expect(heatNotices('heating', 'fried-eggs', 'dining')).toEqual([]);
    for (const [stage, urgency] of [['soon', 'info'], ['ready', 'warning'], ['overcooking', 'critical'], ['burnt', 'info']] as const) {
      expect(heatNotices(stage, 'fried-eggs', 'dining')).toMatchObject([{ id: 'stove', urgency }]);
    }
  });

  it('says nothing while the kitchen or the overview shows the stove', () => {
    for (const stage of [null, 'heating', 'soon', 'ready', 'overcooking', 'burnt'] as const) {
      expect(heatNotices(stage, 'fried-eggs', 'kitchen')).toEqual([]);
      expect(heatNotices(stage, 'fried-eggs', 'overview')).toEqual([]);
    }
  });

  it('reports both pans separately in the hall', () => {
    const first = heatNotices('ready', 'fried-eggs', 'dining', 'stove');
    const second = heatNotices('burnt', 'fried-eggs', 'dining', 'stove2');
    expect(first[0]!.id).toBe('stove');
    expect(second[0]!.id).toBe('stove2');
    expect(second[0]!.reason).toContain('Плита 2');
    expect(aggregateNotices([...first, ...second])!.reasons).toHaveLength(2);
  });

  it('words the F04 warning by the gender of the dish', () => {
    expect(heatNotices('soon', 'fried-eggs', 'dining')[0]!.reason).toBe('Яєчня ось-ось буде готова');
    expect(heatNotices('soon', 'toast', 'dining')[0]!.reason).toBe('Тост із сиром ось-ось буде готовий');
  });

  it('the session tells the HUD about every later stage, after the ready message is gone', () => {
    const state = createGameState(0);
    state.tick = 119;
    state.stations.stove = pan(0);
    state.activeCharacterId = 'hero-2';
    const session = createSession(() => {}, { state });
    const seen: string[] = [];
    session.subscribe(() => {
      const urgency = heatNotices(session.stoveStage(), session.stoveDish(), session.framing())[0]?.urgency ?? 'none';
      if (seen.at(-1) !== urgency) seen.push(urgency);
    });
    for (let now = 0; now <= 17_000; now += 100) session.frame(now);
    expect(seen).toEqual(['warning', 'critical', 'info']);
  });

});


describe('guest notices', () => {
  it('reports ordering, paying and low patience with distinct reasons', () => {
    const guests = [
      { id: 'a', phase: 'ordering', patience: 0.25 },
      { id: 'b', phase: 'paying', patience: 0.24 },
      { id: 'c', phase: 'waiting-food', patience: 0.1 },
      { id: 'd', phase: 'queue', patience: 0.1 },
      { id: 'e', phase: 'eating', patience: 0.1 },
      { id: 'f', phase: 'leaving', patience: 0 },
    ];
    expect(guestNotices(guests, 'kitchen')).toEqual([
      { id: 'a-order', urgency: 'warning', short: 'Прийми замовлення', reason: 'Гість хоче замовити' },
      { id: 'b-pay', urgency: 'warning', short: 'Прийми оплату', reason: 'Гість хоче заплатити' },
      { id: 'b-patience', urgency: 'critical', short: 'Мало терпіння', reason: 'У гостя закінчується терпіння' },
      { id: 'c-patience', urgency: 'critical', short: 'Мало терпіння', reason: 'У гостя закінчується терпіння' },
      { id: 'd-patience', urgency: 'critical', short: 'Мало терпіння', reason: 'У гостя закінчується терпіння' },
    ]);
    expect(guestNotices(guests, 'dining')).toEqual([]);
    expect(guestNotices(guests, 'overview')).toEqual([]);
  });
});
