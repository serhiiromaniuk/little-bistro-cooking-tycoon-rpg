import { expect, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { fullNight } from './late-game-fixture';

for (const width of [667, 844]) for (const largeText of [false, true]) {
  test(`guest facts and family naming at ${width}, large text ${largeText}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 667 ? 320 : 390 });
    await page.addInitScript(large => {
      localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: large }));
      Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
    }, largeText);
    await page.goto('/?renderer=canvas');
    const state = fullNight();
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    const note = page.getByRole('note');
    if (await note.isVisible()) await note.getByRole('button', { name: 'Зрозуміло' }).tap();
    const nav = page.getByRole('navigation', { name: /Ніч|Бістро/ });
    await nav.getByRole('button', { name: 'Книга', exact: true }).tap();
    const guest = page.locator('.book-tab section').filter({ hasText: 'Студент' });
    await expect(guest).toContainText('спостережень: 12');
    await guest.getByText('Замовлення та вподобання').tap();
    await expect(guest).toContainText('Замовлень: 120');
    await page.screenshot({ path: test.info().outputPath(`book-${width}.png`) });
    await nav.getByRole('button', { name: 'Лабораторія', exact: true }).tap();
    const lab = page.getByRole('region', { name: 'Сімейна лабораторія' });
    const input = lab.getByLabel('Назва від Міри');
    await input.scrollIntoViewIfNeeded();
    await expect(input).toBeVisible();
    const box = await input.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await input.fill('Сонячна мрія');
    await lab.getByRole('button', { name: 'Записати' }).tap();
    await expect(lab).toContainText('Міра записала: Сонячна мрія');
    await page.screenshot({ path: test.info().outputPath(`lab-${width}.png`) });

    await page.goto('/?renderer=canvas');
    const day = createGameState(1);
    day.skills = ['F05', 'F06', 'D01', 'D02', 'J01'];
    day.mastery = { toast: 8 };
    day.story = state.story;
    day.book.visits.student = 1;
    const fact = Object.keys(state.book.facts).find(key => key.startsWith('student:'))!;
    day.book.facts[fact] = { count: 1, day: 1 };
    day.lab.book = [{ variantId: 'toast-cheese-mozzarella', name: 'Тепла мрія' }];
    await seedSave(page, day);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    if (await note.isVisible()) await note.getByRole('button', { name: 'Зрозуміло' }).tap();
    await page.getByRole('button', { name: 'Бістро', exact: true }).tap();
    await nav.getByRole('button', { name: 'Книга', exact: true }).tap();
    await expect(page.locator('.book-tab')).toContainText('спостережень: 1');
    await nav.getByRole('button', { name: 'Лабораторія', exact: true }).tap();
    await expect(lab).toContainText('Тепла мрія');
    await expect(lab.locator('input, select, button')).toHaveCount(0);
  });
}
