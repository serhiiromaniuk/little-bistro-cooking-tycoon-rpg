import { expect, seedSave, test } from './fixtures';
import { beginEvening, emptyTally, type DayRecord } from '../../src/core/day';
import { post } from '../../src/core/ledger';
import { createGameState } from '../../src/core/state';
import { faults } from './access-audit';

test.use({ baseURL: `http://127.0.0.1:${process.env.E2E_PORT ?? 4317}` });

let cashMinor = 80_000;
const past: DayRecord[] = Array.from({ length: 10 }, (_, index) => {
  const day = index + 1, revenueMinor = day % 3 ? 30_000 + day * 3000 : 6000, openingMinor = cashMinor;
  cashMinor += revenueMinor - 10_000;
  return { day, openingMinor, closingMinor: cashMinor, revenueMinor, cogsMinor: revenueMinor / 4, wasteMinor: 500, upkeepMinor: 10_000, repairMinor: 0, wagesMinor: 0,
    purchasesMinor: 0, equipmentMinor: 0, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0,
    tally: { ...emptyTally(), arrived: 8, paid: 6, lost: { queue: 2 }, served: { tea: 4, toast: 2 }, missing: { toast: 1 }, wasted: { burnt: 500 } }, reputation: 6500, reviewCount: 6 };
});

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const large of [false, true]) test(`report journey ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(120_000);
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
    const state = createGameState(0);
    Object.assign(state, { day: 11, history: past, cashMinor, arrivals: [], story: { learned: [], opened: [], hints: false } });
    state.ledger.openingMinor = cashMinor;
    post(state, 'sale', 9000, 'order');
    state.phase = 'closing';
    beginEvening(state, []);
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).click();
    await page.getByRole('button', { name: 'Зрозуміло' }).click();
    const report = page.locator('.strategy-screen');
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

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const large of [false, true]) test(`weekly report and advice ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(120_000);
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
    const state = createGameState(0);
    Object.assign(state, { day: 7, history: past.slice(0, 6), cashMinor: 150_000, arrivals: [], story: { learned: ['intro', 'first-evening', 'first-week'], opened: [], hints: false } });
    state.ledger.openingMinor = state.cashMinor;
    state.phase = 'closing';
    beginEvening(state, []);
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).click();
    await page.getByRole('button', { name: 'Зрозуміло' }).click();
    const report = page.locator('.strategy-screen');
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

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const large of [false, true]) for (const [day, title, text, destination] of [
    [2, 'Кілька гостей водночас', 'Усіх дочекалися', 'Магазин'],
    [3, 'Чи вистачає продуктів', 'Продуктів вистачило', 'Запаси'],
    [4, 'Посуд', 'Увесь посуд чистий', 'Герої'],
    [5, 'Списання', 'Нічого не списано', 'Запаси'],
    [6, 'Домашні сніданки', 'Навичка «Кулінарні спогади»', 'Герої'],
  ] as const) test(`daily advice day ${day}, ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(120_000);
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
    const state = createGameState(0);
    Object.assign(state, { day, history: past.slice(0, day - 1), arrivals: [], story: { learned: ['intro', 'first-evening', 'first-week'], opened: [], hints: false } });
    state.phase = 'closing';
    beginEvening(state, []);
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).click();
    await page.getByRole('button', { name: 'Зрозуміло' }).click();
    const report = page.locator('.strategy-screen');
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
