import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { aggregateNotices, type Notice } from '../../src/ui/notices';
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
    const html = renderToStaticMarkup(createElement(Hud, { minute: 0, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '', notices: fixtures.slice(0, 2) }));
    expect(html.match(/<details/g)).toHaveLength(1);
    expect(html).toContain('Терміново · 2');
    expect(html).toContain('Перша причина');
    expect(html).toContain('Друга причина');
  });
});
