import { createGameState } from '../../src/core/state';
import { expect, seedSave, test } from './fixtures';

test('daytime sections are read-only and survive rotation and a failed save', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (sessionStorage.getItem('quota') && value?.slot === 'primary') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return put.call(this, value, key);
    };
  });
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  state.skills = ['F05', 'F06', 'D01', 'D02', 'J01', 'D03', 'D11'];
  state.reachedBuildMoney = true;
  state.mastery = { toast: 8 };
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note');
  if (await note.isVisible()) await note.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.getByRole('button', { name: 'Бістро', exact: true }).tap();
  const screen = page.locator('.night-screen');
  await expect(screen).toContainText('Бістро · День 1 · перегляд');
  await expect(screen).toContainText('Змінити можна вночі');
  const tick = await page.evaluate(() => window.__bistro!.session!().tick);
  const nav = screen.getByRole('navigation', { name: 'Бістро' });
  const names = ['Запаси', 'Магазин', 'Меню', 'Персонал', 'Зміна', 'Будівництво', 'Декор', 'Герої', 'Книга', 'Лабораторія'];
  for (const name of names.filter(name => name !== 'Лабораторія')) {
    await nav.getByRole('button', { name, exact: true }).tap();
    await expect(nav.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    const body = screen.locator('.night-body');
    await expect(body.locator('input:not([type=search]), select, textarea, form')).toHaveCount(0);
    if (name === 'Запаси') { await body.getByRole('button', { name: /Оптова база/ }).tap(); await expect(body.getByRole('button', { name: /Оптова база/ })).toHaveAttribute('aria-pressed', 'true'); }
    if (name === 'Герої') { await body.getByRole('button', { name: /Цікаві спостереження/ }).tap(); await expect(body).toContainText('Відкриває книгу гостей'); }
    const labels = await body.getByRole('button').allTextContents();
    if (!['Запаси', 'Персонал', 'Герої'].includes(name)) expect(labels).toEqual([]);
    expect(labels.join(' ')).not.toMatch(/Купити|Найняти|Продати|Вивчити|Змінити|Позичити|Перейти до ранку/);
  }
  expect(await page.evaluate(() => window.__bistro!.session!().tick)).toBe(tick);
  await page.screenshot({ path: test.info().outputPath('day-bistro.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Поверніть телефон')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => sessionStorage.setItem('quota', 'yes'));
  await nav.getByRole('button', { name: 'Лабораторія', exact: true }).tap();
  await expect(nav.getByRole('button', { name: 'Лабораторія' })).toHaveAttribute('aria-pressed', 'true');
  await expect(screen.locator('.night-body').getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('alertdialog', { name: 'Не вдалося зберегти' })).toBeVisible();
  await page.evaluate(() => sessionStorage.removeItem('quota'));
  await page.getByRole('button', { name: 'Спробувати ще раз' }).tap();
  await expect(screen).toBeVisible();
  await screen.getByRole('button', { name: 'Закрити', exact: true }).tap();
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
});
