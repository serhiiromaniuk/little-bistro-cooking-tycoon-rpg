import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { findStrip, strips } from '../../src/content/comics';
import { money } from '../../src/content/money';
import { findWorker } from '../../src/content/staff';
import { UPKEEP_MINOR } from '../../src/core/ledger';
import { START_CASH_MINOR } from '../../src/core/state';
import { Comic } from '../../src/ui/Comic';

const panels = strips.flatMap(strip => strip.panels.map((panel, i) => ({ ...panel, name: `${strip.id} ${i + 1}` })));

test('has the six strips, the intro of four panels and short ones after it', () => {
  expect(strips.map(strip => strip.id)).toEqual(['intro', 'first-evening', 'first-helper', 'first-dish', 'first-week', 'first-month']);
  expect(findStrip('intro')!.panels).toHaveLength(4);
  expect(findStrip('first-month')!.panels).toHaveLength(3);
  for (const { panels } of strips.slice(1)) {
    expect(panels.length).toBeGreaterThanOrEqual(1);
    expect(panels.length).toBeLessThanOrEqual(3);
  }
});

test.each(panels)('$name has a picture and a short Ukrainian text', ({ picture, text }) => {
  expect(picture).toMatch(/^<svg [^>]*viewBox="0 0 320 224">.+<\/svg>$/);
  expect(picture).not.toMatch(/undefined|NaN|\[object| id=/);
  // Every element that opens is closed, in order.
  const open: string[] = [];
  for (const [, closing, tag, self] of picture.matchAll(/<(\/?)([a-z]+)[^>]*?(\/?)>/g)) {
    if (closing) expect(open.pop()).toBe(tag);
    else if (!self) open.push(tag!);
  }
  expect(open).toEqual([]);
  expect(text.trim().length).toBeGreaterThan(0);
  expect(text.length).toBeLessThanOrEqual(140);
  const written = [text, ...[...picture.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(match => match[1]!)];
  for (const words of written) expect(words).not.toMatch(/[A-Za-z]/);
});

test('tells the money as the game counts it', () => {
  const words = (id: string) => findStrip(id)!.panels.map(panel => panel.text).join(' ');
  expect(words('intro')).toContain(money(START_CASH_MINOR));
  expect(words('intro')).toContain(money(UPKEEP_MINOR));
  expect(words('first-helper')).toContain(money(findWorker('helper-1')!.wageMinor));
});

test('weighs a bigger team against a family recipe between the tally and tea', () => {
  const week = findStrip('first-week')!.panels;
  expect(week).toHaveLength(3);
  expect(week[0]!.text).toMatch(/^Тиждень!/);
  expect(week[2]!.text).toContain('чай');
  const { text, picture } = week[1]!;
  for (const words of ['команда', 'рецепт', '«Навичках»']) expect(text).toContain(words);
  // The clue to each way: learn the skill, then the night tab it opens.
  for (const words of ['Персонал', 'Лабораторія']) {
    expect(text).toContain(`«${words}»`);
    expect(picture).toContain(`>${words}</text>`);
  }
  expect(picture.match(/>Навички →</g)).toHaveLength(2);
});

test('opens on the first panel with a way on and a way out', () => {
  const [intro] = strips;
  const html = renderToStaticMarkup(createElement(Comic, { strip: intro!, close: () => {} }));
  for (const text of [intro!.panels[0]!.text, '1 / 4', 'Далі', 'Пропустити', '<svg']) expect(html).toContain(text);
});
