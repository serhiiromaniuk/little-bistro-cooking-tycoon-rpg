import { expect, test } from './fixtures';

test('unavailable storage blocks normal play and retry restores the existing save', async ({ page }) => {
  await page.addInitScript(() => {
    const original = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      if (sessionStorage.getItem('block-storage') === 'yes') throw new DOMException('Storage unavailable', 'SecurityError');
      return original.apply(this, args);
    };
  });
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати', exact: true }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(5);
  await page.getByRole('button', { name: 'Назад' }).tap();
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem('block-storage', 'yes'));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Сховище недоступне');
  await expect(page.getByRole('button', { name: 'Грати', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Продовжити' })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('storage-unavailable.png') });
  await page.evaluate(() => sessionStorage.removeItem('block-storage'));
  await page.getByRole('button', { name: 'Спробувати ще раз' }).tap();
  await expect(page.getByRole('button', { name: 'Продовжити' })).toBeVisible();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(5);
});
