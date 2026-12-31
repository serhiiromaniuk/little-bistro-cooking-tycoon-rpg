import type { Page } from '@playwright/test';
import { expect, seedSave, test } from './fixtures';
import { factors } from '../../src/content/guests';
import { findSkill } from '../../src/content/skills';
import { findWorker } from '../../src/content/staff';
import { breakdownOf } from '../../src/core/breakdowns';
import { beginEvening, emptyTally, type DayRecord } from '../../src/core/day';
import { post } from '../../src/core/ledger';
import { createGameState, type GameState } from '../../src/core/state';
import { faults } from './access-audit';

test.describe.configure({ mode: 'parallel' });
test.use({ baseURL: `http://127.0.0.1:${process.env.E2E_PORT ?? 4317}`, actionTimeout: 20_000 });

let cashMinor = 80_000;
const past: DayRecord[] = Array.from({ length: 10 }, (_, index) => {
  const day = index + 1, revenueMinor = day % 3 ? 30_000 + day * 3000 : 6000, openingMinor = cashMinor;
  cashMinor += revenueMinor - 10_000;
  return { day, openingMinor, closingMinor: cashMinor, revenueMinor, cogsMinor: revenueMinor / 4, wasteMinor: 500, upkeepMinor: 10_000, repairMinor: 0, wagesMinor: 0,
    purchasesMinor: 0, equipmentMinor: 0, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0,
    tally: { ...emptyTally(), arrived: 8, paid: 6, lost: { queue: 2 }, served: { tea: 4, toast: 2 }, missing: { toast: 1 }, wasted: { burnt: 500 } }, reputation: 6500, reviewCount: 6 };
});

const sizes = [[844, 390], [667, 320], [926, 428], [915, 412]] as const;

/** Opens the saved evening with safe edges on every side and dismisses what covers the report. */
async function openReport(page: Page, state: GameState, width: number, height: number, large: boolean) {
  await page.setViewportSize({ width, height });
  await page.addInitScript(value => {
    Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
    localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: value, motion: 'reduce' }));
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important }';
      document.head.append(style);
    });
  }, large);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).click();
  await page.getByRole('button', { name: 'Зрозуміло' }).click();
  const report = page.locator('.strategy-screen');
  await expect(report.locator('.report-paper')).toBeVisible();
  // «Назад» stays put while the paper scrolls under it, so no words may reach its column.
  const words = await report.locator('.report-paper').evaluate(el => el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight));
  expect(words).toBeLessThanOrEqual((await page.getByRole('button', { name: 'Назад' }).boundingBox())!.x);
  return report;
}

for (const [width, height] of sizes) {
  for (const large of [false, true]) test(`report journey ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(120_000);
    const state = createGameState(0);
    Object.assign(state, { day: 11, history: past, cashMinor, arrivals: [], story: { learned: [], opened: [], hints: false } });
    state.ledger.openingMinor = cashMinor;
    post(state, 'sale', 9000, 'order');
    state.phase = 'closing';
    beginEvening(state, []);
    const report = await openReport(page, state, width, height, large);
    await expect(report.locator('.report-summary')).toBeVisible();
    expect.soft(await faults(report), 'summary').toEqual([]);
    if (width === 844) {
      await report.evaluate(el => { el.scrollTop = 0; });
      await page.screenshot({ path: test.info().outputPath('report.png') });
    }
    const details = report.locator('summary');
    await details.focus();
    await page.keyboard.press('Enter');
    await expect(report.getByRole('heading', { name: 'Підсумок дня' })).toBeVisible();
    expect.soft(await faults(report), 'details').toEqual([]);
    await details.focus();
    await page.keyboard.press('Enter');
    const toggle = report.getByRole('button', { name: 'Останні дні' });
    await toggle.focus();
    await page.keyboard.press('Enter');
    const history = report.getByRole('region', { name: 'Останні дні' });
    await expect(history).toBeVisible();
    expect.soft(await faults(report), 'history').toEqual([]);
    const select = history.getByRole('combobox', { name: 'День' });
    await select.selectOption('9');
    await expect(history.locator('.history-day')).toContainText('День 9');
    await history.getByRole('button', { name: '30 днів' }).focus();
    await page.keyboard.press('Enter');
    await expect(history).toContainText('Днів у підсумку: 11');
    expect.soft(await faults(report), 'month').toEqual([]);
    if (width === 844) {
      await toggle.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath('history.png') });
    }
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toBeFocused();
    await report.getByRole('button', { name: 'До ночі' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Ніч · День 11' })).toBeVisible();
  });
}

for (const [width, height] of sizes) {
  for (const large of [false, true]) test(`weekly report and advice ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(120_000);
    const state = createGameState(0);
    Object.assign(state, { day: 7, history: past.slice(0, 6), cashMinor: 150_000, arrivals: [], story: { learned: ['intro', 'first-evening', 'first-week'], opened: [], hints: false } });
    state.ledger.openingMinor = state.cashMinor;
    state.phase = 'closing';
    beginEvening(state, []);
    const report = await openReport(page, state, width, height, large);
    await expect(report.locator('.report-advice')).toContainText('У що вкласти далі');
    expect.soft(await faults(report), 'advice').toEqual([]);
    await report.locator('summary').focus();
    await page.keyboard.press('Enter');
    const week = report.locator('.report-week');
    await expect(week).toContainText('Звіт за тиждень');
    expect.soft(await faults(report), 'weekly details').toEqual([]);
    if (width === 844) {
      await week.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath('weekly.png') });
    }
    const choice = report.locator('.report-advice button').filter({ hasText: 'Зручні стільці' });
    await choice.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Ніч · День 7' })).toBeVisible();
    await expect(page.locator('.night-item-card summary', { hasText: 'Зручні стільці' })).toBeVisible();
  });
}

for (const [width, height] of sizes) {
  for (const large of [false, true]) for (const [day, title, text, destination] of [
    [2, 'Кілька гостей водночас', 'Усіх дочекалися', 'Магазин'],
    [3, 'Чи вистачає продуктів', 'Продуктів вистачило', 'Запаси'],
    [4, 'Посуд', 'Увесь посуд чистий', 'Герої'],
    [5, 'Списання', 'Нічого не списано', 'Запаси'],
    [6, 'Домашні сніданки', 'Навичка «Кулінарні спогади»', 'Герої'],
  ] as const) test(`daily advice day ${day}, ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(120_000);
    const state = createGameState(0);
    Object.assign(state, { day, history: past.slice(0, day - 1), arrivals: [], story: { learned: ['intro', 'first-evening', 'first-week'], opened: [], hints: false } });
    state.phase = 'closing';
    beginEvening(state, []);
    const report = await openReport(page, state, width, height, large);
    const advice = report.locator('.report-advice');
    await expect(advice.getByRole('heading', { name: title })).toBeVisible();
    await expect(advice).toContainText(text);
    expect.soft(await faults(report), 'advice and summary').toEqual([]);
    await report.locator('summary').focus();
    await page.keyboard.press('Enter');
    expect.soft(await faults(report), 'details').toEqual([]);
    if (width === 844) {
      await advice.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath('daily-advice.png') });
    }
    await advice.getByRole('button').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: `Ніч · День ${day}` })).toBeVisible();
    await expect(page.getByRole('button', { name: destination, exact: true })).toHaveAttribute('aria-pressed', 'true');
  });
}

/** An evening of `day`, with `change` applied to the finished shift before the books close. */
function evening(day: number, change: (state: GameState) => void, seed = 0) {
  const state = createGameState(seed);
  Object.assign(state, { day, history: structuredClone(past.slice(0, day - 1)), arrivals: [], story: { learned: ['intro', 'first-evening', 'first-week', 'first-month', 'first-helper'], opened: [], hints: false } });
  change(state);
  // A change that posts to the ledger has set the opening cash itself.
  if (!state.ledger.entries.length) state.ledger.openingMinor = state.cashMinor;
  state.phase = 'closing';
  beginEvening(state, []);
  return state;
}

const hired = (id: string): GameState['staff'][number] => {
  const worker = findWorker(id)!;
  return { id, works: true, xp: 0, level: 1, jobs: [...worker.jobs], cell: { ...worker.startCell }, walk: null, task: null, carrying: null };
};

/** Gives the last past day more money movements, keeping its books adding up. */
function moved(state: GameState, sums: { repairMinor?: number; wagesMinor?: number; loanMinor?: number; repaymentMinor?: number }) {
  const last = state.history.at(-1)!;
  Object.assign(last, sums);
  last.closingMinor += (sums.loanMinor ?? 0) - (sums.repairMinor ?? 0) - (sums.wagesMinor ?? 0) - (sums.repaymentMinor ?? 0);
}

function learn(state: GameState, id: string) {
  if (state.skills.includes(id)) return;
  for (const before of findSkill(id)!.prerequisites) learn(state, before);
  state.skills.push(id);
}

const comforts = ['comfy-chairs', 'plant', 'lamp', 'record-player'];

/** Each case takes the branch of the day's advice that the ordinary journey above does not. */
const conditional: [string, number, (state: GameState) => void, string[]][] = [
  ['lost guests', 2, state => { state.tally.lost = { queue: 2, food: 1 }; state.items.push(...comforts); state.skills.push('D03'); },
    ['Не дочекалися: 3', 'Переглянути меню', 'Навичка «']],
  ['shortage', 3, state => { state.tally.lost = { stockout: 3 }; state.tally.missing = { 'fried-eggs': 2, 'hot-sandwich': 4, 'mushroom-pasta': 1 }; state.cashMinor = 0; },
    ['Пішли без страви: 3', 'ще бракує']],
  ['dirty ware', 4, state => {
    state.tableWares = { ...state.tableWares, 'table-1': 'plate', 'table-2': 'cup' };
    state.wares.plate.clean--;
    state.wares.cup.clean--;
  },
    ['Немитого посуду лишилося', 'крок до «']],
  ['waste', 5, state => {
    state.cashMinor = state.ledger.openingMinor = 80_000;
    post(state, 'waste', 1800, 'mushroom-pasta');
    post(state, 'waste', 700, 'fried-eggs');
    state.tally.wasted = { burnt: 1800, thrown: 300, unsold: 200, expired: 200 };
  }, ['пригоріло на', 'прострочено на', 'Готуй під замовлення']],
  ['book owned', 6, state => { state.items.push('breakfast-book'); }, ['Книга вже є']],
  ['book to buy', 6, state => { state.skills.push('F05'); state.cashMinor = 0; }, ['Лев згадав рецепти', 'ще бракує']],
  ['other investments', 7, state => { state.cashMinor = 0; state.items.push('second-burner'); learn(state, 'D11'); state.staff.push(hired('helper-1')); },
    ['У що вкласти далі', 'ще бракує']],
];

for (const [width, height] of sizes) {
  for (const large of [false, true]) for (const [name, day, change, texts] of conditional) test(`conditional advice, ${name}, ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(120_000);
    const report = await openReport(page, evening(day, change), width, height, large);
    const advice = report.locator('.report-advice');
    for (const text of texts) await expect(advice).toContainText(text);
    expect.soft(await faults(report), 'advice and summary').toEqual([]);
    await report.locator('summary').focus();
    await page.keyboard.press('Enter');
    expect.soft(await faults(report), 'details').toEqual([]);
    if (width === 844) {
      await advice.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath('advice.png') });
    }
  });
}

// A day after the first week with a breakdown, so that the bulletin has all it can say.
const brokenDay = 12;
let brokenSeed = 0;
while (!breakdownOf(brokenSeed, brokenDay + 1, ['second-burner', 'dishwasher', 'e-queue'])) brokenSeed++;

/** Every part of the report that a day can add, all at once. */
function fullReport(state: GameState) {
  state.bistro.name = 'Затишна кухня бабусі';
  state.cashMinor = state.ledger.openingMinor = 100_000;
  state.items.push('second-burner', 'dishwasher', 'e-queue');
  moved(state, { loanMinor: 50_000 });
  state.loan = { borrowedDay: brokenDay - 1, owedMinor: 40_000, repaidDay: null };
  learn(state, 'D05');
  state.earlyCloseTicks = 100;
  state.reviews = factors.flatMap((factor, index) => [20, 95].map(score => ({ guestId: `g${brokenDay}-${index * 2 + (score > 50 ? 1 : 2)}`, type: 'regular' as const, scores: { speed: 70, [factor]: score }, score })));
  state.reviews.push({ guestId: `g${brokenDay}-20`, type: 'critic', scores: Object.fromEntries(factors.map((factor, index) => [factor, index % 2 ? 90 : 30])), score: 60, dishId: 'mushroom-pasta' });
  state.tally = {
    arrived: 30, paid: 14, tipsMinor: 1200, served: { 'mushroom-pasta': 60, tea: 3 }, servedByStaff: {},
    lost: { full: 1, queue: 2, service: 1, food: 2, refused: 1, stockout: 3, 'priced-out': 2, informed: 3, closed: 1 },
    missing: { 'hot-sandwich': 3, 'mushroom-pasta': 2 }, wasted: { burnt: 900, thrown: 400, unsold: 300, expired: 200, trial: 100 },
    helped: { clear: 4, carry: 5, wash: 6, cook: 3, order: 7, deliver: 8, chop: 9 },
  };
  state.mastery = { 'mushroom-pasta': 60, tea: 3 };
  // The helper's wage is short; the others are paid in full.
  for (const [kind, amountMinor, entityId] of [['sale', 4000, 'order'], ['cogs', 2000, 'order'], ['waste', 1900, 'mushroom-pasta'],
    ['wages', 1, 'helper-1'], ...['waiter-1', 'cook-1', 'assistant-1'].map(id => ['wages', findWorker(id)!.wageMinor, id] as const), ['repayment', 10_000, 'loan']] as const)
    expect(post(state, kind, amountMinor, entityId), kind).toBe(true);
}

/** A downloaded version that waits, and fails to start when asked. */
const waitingVersion = () => {
  const waiting = { state: 'installed', addEventListener() {}, removeEventListener() {}, postMessage() { this.state = 'redundant'; } };
  const registration = { active: { state: 'activated' }, waiting, installing: null, addEventListener() {}, update: async () => {} };
  Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => registration, register: async () => registration, addEventListener() {} } });
};

for (const [width, height] of sizes) {
  for (const large of [false, true]) test(`full report variant ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript(waitingVersion);
    const report = await openReport(page, evening(brokenDay, fullReport, brokenSeed), width, height, large);
    await expect(report.getByRole('button', { name: 'Оновити гру' })).toBeVisible();
    await expect(report.locator('.report-advice')).toContainText('Порада');
    expect.soft(await faults(report), 'summary and update').toEqual([]);
    await report.getByRole('button', { name: 'Оновити гру' }).focus();
    await page.keyboard.press('Enter');
    await expect(report.locator('.update-note')).toContainText('Оновити не вдалося');
    expect.soft(await faults(report), 'failed update').toEqual([]);
    await report.locator('.report-details > summary').focus();
    await page.keyboard.press('Enter');
    for (const part of ['.report-critic', '.district-bulletin', '.report-rating', '.report-mastery', '.report-helper']) await expect(report.locator(part).first()).toBeVisible();
    await expect(report).toContainText('Зачинилися раніше');
    await expect(report).toContainText('Каси не вистачило');
    await expect(report).toContainText('Лишилося повернути');
    expect.soft(await faults(report), 'details').toEqual([]);
    if (width === 844) {
      for (const [shot, part] of [['summary', '#day-title'], ['critic', '.report-critic'], ['rating', '.report-rating'], ['grid', '.report-details .report-grid']] as const) {
        await report.locator(part).evaluate(el => el.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: test.info().outputPath(`full-${shot}.png`) });
      }
    }
    const toggle = report.getByRole('button', { name: 'Останні дні' });
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(report.getByRole('region', { name: 'Останні дні' })).toBeVisible();
    expect.soft(await faults(report), 'history').toEqual([]);
  });
}

/** The week with every line it can carry: repairs, wages and a loan. */
for (const [width, height] of sizes) {
  for (const large of [false, true]) test(`week with repairs, wages and loan ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(120_000);
    const state = evening(7, state => {
      state.cashMinor = 200_000;
      moved(state, { repairMinor: 4000, wagesMinor: 9000, loanMinor: 50_000, repaymentMinor: 10_000 });
    });
    const report = await openReport(page, state, width, height, large);
    await report.locator('.report-details > summary').focus();
    await page.keyboard.press('Enter');
    const week = report.locator('.report-week');
    for (const text of ['Ремонт', 'Зарплата', 'Повернення позики']) await expect(week).toContainText(text);
    expect.soft(await faults(report), 'week').toEqual([]);
    if (width === 844) {
      await week.locator('.report-grid').evaluate(el => el.scrollIntoView({ block: 'start' }));
      await page.screenshot({ path: test.info().outputPath('week-full.png') });
    }
  });
}
