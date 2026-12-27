import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { createSession } from '../../src/app/session';
import { createGameState, type GameState } from '../../src/core/state';
import { BookTab } from '../../src/ui/BookTab';
import { BuildTab } from '../../src/ui/BuildTab';
import { DecorTab } from '../../src/ui/DecorTab';
import { LabTab } from '../../src/ui/LabTab';
import { ShiftTab } from '../../src/ui/ShiftTab';
import { ShopTab } from '../../src/ui/ShopTab';
import { SkillDetails, SkillTab } from '../../src/ui/SkillTab';
import { StaffTab } from '../../src/ui/StaffTab';
import { findSkill } from '../../src/content/skills';
import { DayMenuTab } from '../../src/ui/MenuTab';
import { DayStockTab } from '../../src/ui/StockTab';
import type { BistroData } from '../../src/ui/NightScreen';

function today(change: (state: GameState) => void = () => {}): BistroData {
  const state = createGameState(1);
  state.day = 2;
  state.phase = 'service';
  state.batches = [
    { id: 'today', ingredientId: 'tomato', count: 3, unitCostMinor: 500, expiresDay: 2 },
    { id: 'expired', ingredientId: 'tomato', count: 9, unitCostMinor: 500, expiresDay: 1 },
  ];
  state.deliveries = [{ supplierId: 'farmer', day: 3, batches: [{ id: 'delivery', ingredientId: 'tomato', count: 4, unitCostMinor: 500, expiresDay: 6 }] }];
  change(state);
  const session = createSession(() => {}, { state });
  expect(session.openBistroView()).toBe(true);
  return JSON.parse(session.bistroSnapshot()) as BistroData;
}

test('daytime menu shows only current menu dishes and no editing controls', () => {
  const data = today();
  const html = renderToStaticMarkup(<DayMenuTab data={data} />);
  expect(html).toContain('Сьогоднішнє меню');
  expect(html).toContain('Майстерність:');
  expect(html).not.toContain('<button');
  expect(html).not.toContain('новий рецепт');
});

test('daytime stock excludes expired batches and deliveries while retaining supplier cards', () => {
  const html = renderToStaticMarkup(<DayStockTab data={today()} cash={50000} />);
  expect(html).toContain('Томат: 3');
  expect(html).toContain('Томат — 4 шт.');
  expect(html).not.toContain('Томат: 12');
  expect(html).toContain('Фермерка Оксана');
  expect(html).not.toContain('Купити запаси');
  expect(html).not.toContain('basket-controls');
});

/** A late bistro: owned things, a hired team, rooms being built and every later section learned. */
const late = () => today(state => {
  state.day = 9;
  state.skills = ['D01', 'D06', 'D08', 'D09', 'D11', 'D12', 'F07', 'F09', 'F10', 'J01', 'J02'];
  state.items = ['second-burner'];
  state.staff = [{ id: 'cook-1', works: true, xp: 0, level: 1, jobs: ['cook', 'wash'], cell: { x: 3, y: 4 }, carrying: null, task: null } as unknown as GameState['staff'][number]];
  state.works = { projectId: 'larger-hall', daysLeft: 2 };
});
/** What every button is called, in the order they stand. */
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map(([, inner]) => inner!.replace(/<[^>]+>/g, ''));
const day = (data: BistroData) => ({ data, cash: 1_000_000 });

test('daytime shop, decor, shift, building, lab and book have nothing to press', () => {
  const data = late();
  for (const html of [<ShopTab {...day(data)} />, <DecorTab {...day(data)} />, <ShiftTab data={data} />, <BuildTab {...day(data)} />, <LabTab data={data} />, <BookTab data={data} />].map(tab => renderToStaticMarkup(tab))) {
    expect(buttons(html)).toEqual([]);
    expect(html).not.toMatch(/<(input|select|form)/);
  }
});

test('daytime staff keeps only the ways to other sections', () => {
  const data = late();
  // Without the hall skill two workers are still locked, and the assistant has a choice of prep.
  data.skills = data.skills.filter(id => id !== 'D11');
  data.staff.push({ id: 'assistant-1', works: true, xp: 0, level: 1, jobs: ['chop', 'wash'] });
  data.assistantPrep = { dishId: 'salad', count: 2 };
  const html = renderToStaticMarkup(<StaffTab {...day(data)} showSkill={() => {}} showShift={() => {}} />);
  expect(buttons(html)).toEqual(['Довжина зміни — у «Зміні»', 'До навички', 'До навички']);
  expect(html).not.toContain('<select');
  expect(html).toContain('Сімейна страва: не обрано');
  expect(html).toContain('Заготовки: Овочевий салат, порцій: 2');
});

test('daytime shop and decor start with what is owned', () => {
  const data = today(state => { state.items = ['second-burner', 'lamp']; });
  const shop = renderToStaticMarkup(<ShopTab {...day(data)} />);
  expect(shop.indexOf('Друга конфорка')).toBeLessThan(shop.indexOf('Зручні стільці'));
  expect(shop.match(/✓ Куплено/g)).toHaveLength(1);
  const decor = renderToStaticMarkup(<DecorTab {...day(data)} />);
  const wares = decor.slice(decor.indexOf('Прикраси</h3>'));
  expect(wares.indexOf('Лампа')).toBeLessThan(wares.indexOf('Рослина'));
});

test('daytime shift and book speak of today', () => {
  const data = late();
  const shift = renderToStaticMarkup(<ShiftTab data={data} />);
  expect(shift).toContain('Сьогодні: до');
  expect(shift).toContain('Сьогодні чекаємо');
  expect(shift).not.toContain('Завтра');
  data.regular = { ...data.regular, lastDay: null };
  expect(renderToStaticMarkup(<BookTab data={data} />)).toContain('Зазирне: день 9');
});

test('daytime skill details open and lead on, but neither learn nor give back', () => {
  const data = late();
  for (const id of ['D01', 'D02']) {
    const html = renderToStaticMarkup(<SkillDetails skill={findSkill(id)!} {...day(data)} hinted={false} close={() => {}} follow={() => {}} />);
    expect(html).toContain(findSkill(id)!.text);
    expect(html).not.toMatch(/Вивчити<|Замкнено<|Віддати/);
    expect(buttons(html).some(label => label.startsWith('«'))).toBe(true);
  }
  const map = renderToStaticMarkup(<SkillTab {...day(data)} open="D01" />);
  expect(map).toContain('✓ Вивчено');
  expect(map).not.toContain('skill-learn');
});
