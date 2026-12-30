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
  it('puts each notice on the portrait of the hero whose work it is, also the one in front', () => {
    const signals = (activeHero: string, hero: 'hero-1' | 'hero-2') => renderToStaticMarkup(createElement(Hud, { minute: 0, clock: { day: 1, phase: 'service', minute: 540 }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero, toggleOverview: () => {}, overview: true, switchPrompt: null, walking: '', notices: [{ id: 'n', urgency: 'warning', reason: 'Причина', hero }] }))
      .split('class="hero"').slice(1).map(part => part.includes('hero-signal-warning'));
    for (const activeHero of ['hero-1', 'hero-2']) {
      expect(signals(activeHero, 'hero-1')).toEqual([true, false]);
      expect(signals(activeHero, 'hero-2')).toEqual([false, true]);
    }
  });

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

const away = new Set(['stove', 'stove2']), seen = new Set<string>();

describe('stove notices', () => {
  it('raises the urgency of each stage while the stove is out of sight', () => {
    expect(heatNotices(null, 'fried-eggs', away)).toEqual([]);
    expect(heatNotices('heating', 'fried-eggs', away)).toEqual([]);
    for (const [stage, urgency] of [['soon', 'info'], ['ready', 'warning'], ['overcooking', 'critical'], ['burnt', 'info']] as const) {
      expect(heatNotices(stage, 'fried-eggs', away)).toMatchObject([{ id: 'stove', urgency }]);
    }
  });

  it('says nothing while the player sees the stove', () => {
    for (const stage of [null, 'heating', 'soon', 'ready', 'overcooking', 'burnt'] as const) {
      expect(heatNotices(stage, 'fried-eggs', seen)).toEqual([]);
      expect(heatNotices(stage, 'fried-eggs', new Set(['stove2']))).toEqual([]);
    }
  });

  it('reports both pans separately', () => {
    const first = heatNotices('ready', 'fried-eggs', away, 'stove');
    const second = heatNotices('burnt', 'fried-eggs', away, 'stove2');
    expect(first[0]!.id).toBe('stove');
    expect(second[0]!.id).toBe('stove2');
    expect(second[0]!.reason).toContain('Плита 2');
    expect(aggregateNotices([...first, ...second])!.reasons).toHaveLength(2);
  });

  it('words the F04 warning by the gender of the dish', () => {
    expect(heatNotices('soon', 'fried-eggs', away)[0]!.reason).toBe('Яєчня ось-ось буде готова');
    expect(heatNotices('soon', 'toast', away)[0]!.reason).toBe('Тост із сиром ось-ось буде готовий');
  });

  it('the session tells the HUD about every later stage, after the ready message is gone', () => {
    const state = createGameState(0);
    state.tick = 119;
    state.stations.stove = pan(0);
    state.activeCharacterId = 'hero-2';
    const session = createSession(() => {}, { state });
    const seen: string[] = [];
    session.subscribe(() => {
      const urgency = (JSON.parse(session.noticeSnapshot()) as Notice[])[0]?.urgency ?? 'none';
      if (seen.at(-1) !== urgency) seen.push(urgency);
    });
    session.sight(['stove']);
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
    const hero = 'hero-2';
    expect(guestNotices(guests, new Set(guests.map(guest => guest.id)))).toEqual([
      { id: 'a-order', hero, urgency: 'warning', short: 'Прийми замовлення', reason: 'Гість хоче замовити' },
      { id: 'b-pay', hero, urgency: 'warning', short: 'Прийми оплату', reason: 'Гість хоче заплатити' },
      { id: 'b-patience', hero, urgency: 'critical', short: 'Мало терпіння', reason: 'У гостя закінчується терпіння' },
      { id: 'c-patience', hero, urgency: 'critical', short: 'Мало терпіння', reason: 'У гостя закінчується терпіння' },
      { id: 'd-patience', hero, urgency: 'critical', short: 'Мало терпіння', reason: 'У гостя закінчується терпіння' },
    ]);
    expect(guestNotices(guests, new Set(['a'])).map(({ id }) => id)).toEqual(['a-order']);
    expect(guestNotices(guests, seen)).toEqual([]);
  });
});
