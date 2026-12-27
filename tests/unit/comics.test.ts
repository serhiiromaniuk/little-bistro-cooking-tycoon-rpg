import { readFileSync } from 'node:fs';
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

test('the four intro panels have distinct WebPs and live Ukrainian lettering', () => {
  const intro = findStrip('intro')!.panels;
  const pictures = intro.map(({ picture }) => readFileSync(`src/ui/art/${picture}`));
  for (const bytes of pictures) {
    expect(bytes.toString('ascii', 0, 4)).toBe('RIFF');
    expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
    // The packer writes opaque, lossy WebP. The VP8 frame header stores 14 bits per dimension.
    expect(bytes.toString('ascii', 12, 16)).toBe('VP8 ');
    expect(bytes.readUInt16LE(26) & 0x3fff).toBe(960);
    expect(bytes.readUInt16LE(28) & 0x3fff).toBe(672);
  }
  expect(new Set(pictures.map(bytes => bytes.toString('base64'))).size).toBe(4);
  expect(intro.map(panel => panel.lettering?.map(label => label.words) ?? [])).toEqual([
    [], ['ВІЛЬНО'], ['КУХНЯ', 'ЗАЛ'],
    [money(START_CASH_MINOR), money(UPKEEP_MINOR), 'продукти', 'щодня', 'покупка'],
  ]);
});

test.each(panels)('$name has a short Ukrainian text', ({ text, lettering }) => {
  expect(text.trim().length).toBeGreaterThan(0);
  expect(text.length).toBeLessThanOrEqual(140);
  for (const words of [text, ...(lettering ?? []).map(label => label.words)]) expect(words).not.toMatch(/[A-Za-z]/);
});

test.each(panels.slice(4))('$name has a complete SVG with Ukrainian lettering', ({ picture }) => {
  expect(picture).toMatch(/^<svg [^>]*viewBox="0 0 320 224">.+<\/svg>$/);
  expect(picture).not.toMatch(/undefined|NaN|\[object| id=/);
  // Every element that opens is closed, in order.
  const open: string[] = [];
  for (const [, closing, tag, self] of picture.matchAll(/<(\/?)([a-z]+)[^>]*?(\/?)>/g)) {
    if (closing) expect(open.pop()).toBe(tag);
    else if (!self) open.push(tag!);
  }
  expect(open).toEqual([]);
  for (const [, words] of picture.matchAll(/<text [^>]*>([^<]*)<\/text>/g)) expect(words).not.toMatch(/[A-Za-z]/);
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
  for (const words of ['команда', 'рецепт', '«Героях»']) expect(text).toContain(words);
  // The clue to each way: learn the skill, then the night tab it opens.
  for (const words of ['Персонал', 'Лабораторія']) {
    expect(text).toContain(`«${words}»`);
    expect(picture).toContain(`>${words}</text>`);
  }
  expect(picture.match(/>Герої →</g)).toHaveLength(2);
});

test('opens on the first panel with a way on and a way out', () => {
  const [intro] = strips;
  const html = renderToStaticMarkup(createElement(Comic, { strip: intro!, close: () => {} }));
  for (const text of [intro!.panels[0]!.text, '1 / 4', 'Далі', 'Пропустити', '<img', 'intro-1.webp']) expect(html).toContain(text);
});
