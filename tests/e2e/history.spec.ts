// «Останні дні» on the smallest phone: it opens under «До ночі» by a tap, switches between a week
// and the kept month, and leaves the way to the night on the screen.
import { expect, seedSave, test } from './fixtures';
import { money } from '../../src/content/money';
import { beginEvening, emptyTally, type DayRecord } from '../../src/core/day';
import { periodSummary, keptDays } from '../../src/core/history';
import { post } from '../../src/core/ledger';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

test.use({ viewport: { width: 667, height: 320 } });

/** Ten kept days; every third sold too little to pay the upkeep. */
let cashMinor = 80_000;
const past: DayRecord[] = Array.from({ length: 10 }, (_, index) => {
  const day = index + 1, revenueMinor = day % 3 ? 30_000 + day * 3000 : 6000, openingMinor = cashMinor;
  cashMinor += revenueMinor - 10_000;
  return { day, openingMinor, closingMinor: cashMinor, revenueMinor, cogsMinor: revenueMinor / 4, wasteMinor: 500, upkeepMinor: 10_000, repairMinor: 0, wagesMinor: 0,
    purchasesMinor: 0, equipmentMinor: 0, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0,
    tally: { ...emptyTally(), arrived: 8, paid: 6, lost: { queue: 2 }, served: { tea: 4, toast: 2 }, missing: { toast: 1 }, wasted: { burnt: 500 } }, reputation: 6500, reviewCount: 6 };
});

for (const large of [false, true]) test(`the last days open under «До ночі», large text ${large}`, async ({ page }) => {
  await page.addInitScript(value => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: value })), large);
  const state = createGameState(0);
  Object.assign(state, { day: 11, history: past, cashMinor, arrivals: [], story: { learned: [], opened: [], hints: false } });
  state.ledger.openingMinor = cashMinor;
  post(state, 'sale', 9000, 'order');
  state.phase = 'closing';
  beginEvening(state, []);
  expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  const week = periodSummary(keptDays(state), 7), month = periodSummary(keptDays(state), 30);

  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();

  await expect(page.locator('.report-summary')).toContainText('Результат');
  await expect(page.locator('.report-summary')).toContainText('Гості');
  await expect(page.locator('.report-summary')).toContainText('Рейтинг');
  await expect(page.locator('.report-advice')).toBeVisible();
  await expect(page.locator('.report-details')).not.toHaveAttribute('open', '');
  await page.locator('.report-details summary').tap();
  await expect(page.getByRole('heading', { name: 'Підсумок дня' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();

  const toggle = page.getByRole('button', { name: 'Останні дні' }), night = page.getByRole('button', { name: 'До ночі' });
  const panel = page.getByRole('region', { name: 'Останні дні' });
  await expect(panel).toHaveCount(0);
  await toggle.tap();
  await expect(night).toBeInViewport({ ratio: 1 });
  await expect(panel.getByRole('button', { name: '7 днів' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel).toContainText('Днів у підсумку: 7');
  await expect(panel.locator('circle.history-result[data-day]')).toHaveCount(7);
  await expect(panel.locator('.report-total dd')).toHaveText(money(week.resultMinor));
  await expect(panel.locator('.history-day')).toContainText(`День 11 · виручка ${money(9000)}`);
  await expect(panel.getByRole('img', { name: 'Виручка й результат по днях' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: test.info().outputPath('history.png') });

  // A day is picked by a tap on its column; the ninth lost money.
  await panel.locator('.history-hit[data-day="9"]').tap();
  await expect(panel.locator('.history-day')).toContainText(`День 9 · виручка ${money(6000)} · результат ${money(week.days.find(({ day }) => day === 9)!.resultMinor)}`);

  await panel.getByRole('button', { name: '30 днів' }).tap();
  await expect(panel).toContainText('Днів у підсумку: 11');
  await expect(panel.locator('circle.history-result[data-day]')).toHaveCount(11);
  await expect(panel.locator('.report-total dd')).toHaveText(money(month.resultMinor));
  await panel.getByRole('heading', { name: 'Бракувало страв' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('history-totals.png') });
  // Sideways there is nothing to scroll to.
  expect(await page.locator('.strategy-screen').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);

  await night.scrollIntoViewIfNeeded();
  await night.tap();
  await expect(page.getByRole('heading', { name: 'Ніч · День 11' })).toBeVisible();
});
