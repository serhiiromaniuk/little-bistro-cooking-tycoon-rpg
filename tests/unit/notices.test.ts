import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { pan } from './waiting';
import { aggregateNotices, heatNotices, guestNotices, type Notice } from '../../src/ui/notices';
import { createSession } from '../../src/app/session';
import { createGameState } from '../../src/core/state';
import { Hud } from '../../src/ui/Hud';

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

  it('renders one expandable summary containing every reason', () => {
    const html = renderToStaticMarkup(createElement(Hud, { minute: 0, clock: { day: 1, phase: 'morning', minute: 510 }, openBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '', notices: fixtures.slice(0, 2) }));
    expect(html.match(/<details/g)).toHaveLength(1);
    expect(html).toContain('Терміново · 2');
    expect(html).toContain('Перша причина');
    expect(html).toContain('Друга причина');
  });
});

describe('stove notices', () => {
  it('raises the urgency of each stage while the dining room is framed', () => {
    expect(heatNotices(null, 'fried-eggs', 'dining')).toEqual([]);
    expect(heatNotices('heating', 'fried-eggs', 'dining')).toEqual([]);
    for (const [stage, urgency] of [['ready', 'warning'], ['overcooking', 'critical'], ['burnt', 'info']] as const) {
      expect(heatNotices(stage, 'fried-eggs', 'dining')).toMatchObject([{ id: 'stove', urgency }]);
    }
  });

  it('says nothing while the kitchen or the overview shows the stove', () => {
    for (const stage of [null, 'heating', 'ready', 'overcooking', 'burnt'] as const) {
      expect(heatNotices(stage, 'fried-eggs', 'kitchen')).toEqual([]);
      expect(heatNotices(stage, 'fried-eggs', 'overview')).toEqual([]);
    }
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

  it('the session tells the HUD when a walk takes the camera to the other zone', () => {
    const session = createSession(() => {});
    const framings: string[] = [];
    session.subscribe(() => { if (framings.at(-1) !== session.framing()) framings.push(session.framing()); });
    let now = 0;
    session.frame(now);
    session.walkTo('cash-desk');
    while (session.heroes()[0]!.walk) session.frame(now += 100);
    expect(framings).toEqual(['kitchen', 'dining']);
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
      { id: 'a-order', urgency: 'warning', reason: 'Гість хоче замовити' },
      { id: 'b-pay', urgency: 'warning', reason: 'Гість хоче заплатити' },
      { id: 'b-patience', urgency: 'critical', reason: 'У гостя закінчується терпіння' },
      { id: 'c-patience', urgency: 'critical', reason: 'У гостя закінчується терпіння' },
      { id: 'd-patience', urgency: 'critical', reason: 'У гостя закінчується терпіння' },
    ]);
    expect(guestNotices(guests, 'dining')).toEqual([]);
    expect(guestNotices(guests, 'overview')).toEqual([]);
  });
});
