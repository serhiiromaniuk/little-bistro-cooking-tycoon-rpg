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

test('every panel has its own full-size WebP', () => {
  const pictures = panels.map(({ picture }) => readFileSync(`src/ui/art/${picture}`));
  for (const bytes of pictures) {
    expect(bytes.toString('ascii', 0, 4)).toBe('RIFF');
    expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
    // The packer writes opaque, lossy WebP. The VP8 frame header stores 14 bits per dimension.
    expect(bytes.toString('ascii', 12, 16)).toBe('VP8 ');
    expect(bytes.readUInt16LE(26) & 0x3fff).toBe(960);
    expect(bytes.readUInt16LE(28) & 0x3fff).toBe(672);
  }
  expect(new Set(pictures.map(bytes => bytes.toString('base64'))).size).toBe(17);
});

test('letters the signs and ledgers live, in Ukrainian and on the picture', () => {
  const lettering = Object.fromEntries(panels.filter(panel => panel.lettering)
    .map(panel => [panel.name, panel.lettering!.map(label => label.words)]));
  expect(lettering).toEqual({
    'intro 2': ['ВІЛЬНО'],
    'intro 3': ['КУХНЯ', 'ЗАЛ'],
    'intro 4': [money(START_CASH_MINOR), money(UPKEEP_MINOR), 'продукти', 'щодня', 'покупка'],
    'first-evening 2': ['ПЛАН', '1. Чай', '2. Продукти', '3. Покупки'],
    'first-helper 2': [money(findWorker('helper-1')!.wageMinor), 'за зміну'],
    'first-dish 2': ['СІМЕЙНА КНИГА'],
    'first-dish 3': ['МЕНЮ', '+ наша!'],
    'first-week 1': ['ТИЖДЕНЬ'],
    'first-week 2': ['КОМАНДА', 'Герої →', 'Персонал', 'РЕЦЕПТ', 'Герої →', 'Лабораторія'],
    'first-week 3': ['Маленьке бістро'],
    'first-month 1': ['БІСТРО'],
    'first-month 2': ['РАХУНКИ'],
  });
  for (const { x, y } of panels.flatMap(panel => panel.lettering ?? [])) {
    expect(x > 0 && x < 320 && y > 0 && y < 224).toBe(true);
  }
});

test.each(panels)('$name has a short Ukrainian text', ({ text, lettering }) => {
  expect(text.trim().length).toBeGreaterThan(0);
  expect(text.length).toBeLessThanOrEqual(140);
  for (const words of [text, ...(lettering ?? []).map(label => label.words)]) expect(words).not.toMatch(/[A-Za-z]/);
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
  const { text, lettering } = week[1]!;
  for (const words of ['команда', 'рецепт', '«Героях»']) expect(text).toContain(words);
  // The clue to each way, side by side: learn the skill, then the night tab it opens.
  const side = (left: boolean) => lettering!.filter(label => (label.x < 160) === left).map(label => label.words);
  expect(side(true)).toEqual(['КОМАНДА', 'Герої →', 'Персонал']);
  expect(side(false)).toEqual(['РЕЦЕПТ', 'Герої →', 'Лабораторія']);
  for (const words of ['Персонал', 'Лабораторія']) expect(text).toContain(`«${words}»`);
});

test('opens on the first panel with a way on and a way out', () => {
  const [intro] = strips;
  const html = renderToStaticMarkup(createElement(Comic, { strip: intro!, close: () => {} }));
  for (const text of [intro!.panels[0]!.text, '1 / 4', 'Далі', 'Пропустити', '<img', 'intro-1.webp']) expect(html).toContain(text);
});
