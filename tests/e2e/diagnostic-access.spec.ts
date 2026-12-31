import { expect, playMorning, setHidden, test } from './fixtures';
import { faults } from './access-audit';

test.describe.configure({ mode: 'parallel' });
for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]]) {
  for (const large of [false, true]) test(`diagnostic report ${width}×${height}, large ${large}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await page.addInitScript(value => {
      localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: value, motion: 'reduce' }));
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
      addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = '.run-result { padding: 20px !important }';
        document.head.append(style);
      });
    }, large);
    await page.goto('/?renderer=canvas&run=0.1');
    await playMorning(page);
    await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws ?? 0)).toBeGreaterThan(5);
    await setHidden(page, true);
    await page.waitForTimeout(200);
    await setHidden(page, false);
    await page.getByRole('button', { name: 'Продовжити' }).click();
    const report = page.locator('.run-result');
    await expect(report.getByRole('alert')).toContainText('Запис перерваний', { timeout: 30_000 });
    expect(await report.getAttribute('data-large-text')).toBe(large ? 'true' : null);
    expect.soft(await faults(report)).toEqual([]);
    if (width === 844) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: test.info().outputPath('diagnostic.png') });
    }
    const save = report.getByRole('button', { name: 'Зберегти дані' });
    await save.focus();
    await page.keyboard.press('Tab');
    await expect(report.getByRole('button', { name: 'Копіювати дані' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(report.getByRole('button', { name: 'Новий запис' })).toBeFocused();
    const download = page.waitForEvent('download');
    await report.getByRole('button', { name: 'Зберегти дані' }).click();
    expect((await download).suggestedFilename()).toBe('bistro-run.json');
    const copy = report.getByRole('button', { name: 'Копіювати дані' });
    await copy.focus();
    await page.keyboard.press('Enter');
    await expect(report.getByRole('status')).toHaveText(/Скопійовано|скопіюйте виділений текст вручну/);
    const data = JSON.parse(await report.getByRole('textbox', { name: 'Дані результату' }).inputValue());
    expect(data).toMatchObject({ interrupted: true, hiddenCount: 1 });
    await report.getByRole('button', { name: 'Новий запис' }).click();
    await expect(page.getByRole('button', { name: 'Без запису' })).toBeVisible();
  });
}
