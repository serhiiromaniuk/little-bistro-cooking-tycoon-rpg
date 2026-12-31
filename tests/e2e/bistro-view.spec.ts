import { checkMenuScroll, fullNight } from './late-game-fixture';
import { createGameState } from '../../src/core/state';
import { expect, seedSave, test } from './fixtures';

for (const width of [667, 844]) for (const large of [false, true]) test(`daytime sections are read-only and survive rotation and a failed save at ${width}, large text ${large}`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 667 ? 320 : 390 });
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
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
  state.items = ['breakfast-book'];
  state.story = fullNight().story;
  state.lab.book = [{ variantId: 'toast-cheese-mozzarella', name: 'Найніжніша сирна мрія' }];
  state.menu.push('pancakes', 'toast-cheese-mozzarella');
  state.mastery = { toast: 8 };
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note');
  if (await note.isVisible()) await note.getByRole('button', { name: 'Зрозуміло' }).tap();
  await page.addStyleTag({ content: '.dev-panel { display: none; } .game-screen { --safe-top: 8px; --safe-right: 24px; --safe-bottom: 8px; --safe-left: 24px; }' });
  const trigger = page.getByRole('button', { name: 'Бістро', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#bistro-title')).toBeFocused();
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
    if (name === 'Меню') await checkMenuScroll(page, large, 'Найніжніша сирна мрія');
    if (name === 'Запаси') { const stock = body.locator('.item-card').first(); await stock.locator('summary').tap(); await expect(stock.locator('.item-details')).toBeVisible(); await body.getByRole('button', { name: /Оптова база/ }).tap(); await expect(body.getByRole('button', { name: /Оптова база/ })).toHaveAttribute('aria-pressed', 'true'); }
    if (name === 'Герої') { await body.getByRole('button', { name: /Цікаві спостереження/ }).tap(); await expect(body).toContainText('Відкриває книгу гостей'); }
    const labels = await body.getByRole('button').allTextContents();
    if (!['Запаси', 'Персонал', 'Герої'].includes(name)) expect(labels).toEqual([]);
    expect(labels.join(' ')).not.toMatch(/Купити|Найняти|Продати|Вивчити|Змінити|Позичити|Перейти до ранку/);
  }
  // A link inside a section replaces its own card; keyboard focus follows it to the destination rail button.
  await nav.getByRole('button', { name: 'Персонал', exact: true }).tap();
  await screen.getByRole('button', { name: 'Довжина зміни — у «Зміні»' }).focus();
  await page.keyboard.press('Enter');
  await expect(nav.getByRole('button', { name: 'Зміна', exact: true })).toBeFocused();
  expect(await page.evaluate(() => window.__bistro!.session!().tick)).toBe(tick);
  await page.screenshot({ path: test.info().outputPath('day-bistro.png') });
  await screen.getByRole('button', { name: 'Закрити', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(screen).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Поверніть телефон')).toBeVisible();
  await page.setViewportSize({ width, height: width === 667 ? 320 : 390 });
  await expect(page.getByText('Поверніть телефон')).toHaveCount(0);
  await expect(nav.getByRole('button', { name: 'Лабораторія', exact: true })).toBeInViewport({ ratio: 1 });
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

for (const width of [667, 844]) for (const large of [false, true]) test(`all daytime sections remain reachable beside the fullscreen note at ${width}, large text ${large}`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 667 ? 320 : 390 });
  await page.addInitScript(largeText => {
    localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText }));
    Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
  }, large);
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  state.skills = ['F05', 'F06', 'D01', 'D02', 'J01', 'D03', 'D11'];
  state.reachedBuildMoney = true;
  state.items = ['breakfast-book'];
  state.story = fullNight().story;
  state.lab.book = [{ variantId: 'toast-cheese-mozzarella', name: 'Найніжніша сирна мрія' }];
  state.menu.push('pancakes', 'toast-cheese-mozzarella');
  state.mastery = { toast: 8 };
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('note');
  await expect(note).toBeVisible();
  await page.addStyleTag({ content: '.dev-panel { display: none; } .game-screen { --safe-top: 8px; --safe-right: 24px; --safe-bottom: 8px; --safe-left: 24px; }' });
  await page.getByRole('button', { name: 'Бістро', exact: true }).tap();
  const screen = page.locator('.night-screen');
  const nav = screen.getByRole('navigation', { name: 'Бістро' });
  const names = ['Запаси', 'Магазин', 'Меню', 'Персонал', 'Зміна', 'Будівництво', 'Декор', 'Герої', 'Книга', 'Лабораторія'];
  const newSection = nav.getByRole('button', { name: 'Персонал', exact: true });
  await expect(newSection).toHaveAccessibleDescription('Нове');
  await expect(newSection.locator('.tab-new')).toHaveCSS('color', 'rgb(148, 59, 49)');
  await expect(newSection.locator('.tab-new span')).toHaveText('★');
  await page.screenshot({ path: test.info().outputPath('day-bistro-note.png') });
  for (const name of names) {
    const button = nav.getByRole('button', { name, exact: true });
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.tap();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    const [paper, noteBox] = await Promise.all([screen.locator('.night-paper').boundingBox(), note.boundingBox()]);
    expect(paper!.x + paper!.width).toBeLessThanOrEqual(noteBox!.x + 1);
  }
});
