import { paintedIcons } from './icons';
import { expect, seedSave, targetPoint, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { ingredients } from '../../src/content/ingredients';
import { explanations, lessons } from '../../src/content/story';

for (const viewport of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  test(`recipe card and preparation chooser pictures at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    const night = createGameState(0);
    Object.assign(night, { phase: 'night', story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening'], opened: [], hints: false } });
    await seedSave(page, night);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    const card = page.getByRole('region', { name: 'Новий рецепт: Овочевий салат' });
    await expect(card.locator('[data-icon="dish-salad"]')).toBeInViewport({ ratio: 1 });
    expect(await paintedIcons(card)).toContain('dish-salad');
    await expect(card.getByRole('button', { name: 'Додати в меню й до кошика' })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath(`recipe-${viewport.width}.png`) });

    await page.goto('/?renderer=canvas');
    const morning = createGameState(0);
    Object.assign(morning, { day: 4, menu: ['tea', 'salad'], items: ['containers'], skills: ['F07'], wroteOff: true, story: { learned: [], opened: [], hints: false },
      batches: ([['tomato', 3, 4], ['cucumber', 6, 5], ['oil', 6, null]] as const).map(([ingredientId, count, expiresDay]) => ({ id: ingredientId, ingredientId, count, unitCostMinor: ingredients.find(({ id }) => id === ingredientId)!.unitCostMinor, expiresDay })) });
    await seedSave(page, morning);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await page.getByRole('button', { name: 'Зрозуміло' }).tap();
    const point = await targetPoint(page, 'cutting-board');
    await page.touchscreen.tap(point.x, point.y);
    const chooser = page.getByRole('dialog', { name: 'Заготовка' });
    const salad = chooser.getByRole('button', { name: 'Овочевий салат' });
    await expect(salad).toHaveAttribute('aria-pressed', 'true');
    await expect(salad.locator('[data-icon="dish-salad"]')).toBeInViewport({ ratio: 1 });
    expect(await paintedIcons(salad, 'hud')).toEqual(['dish-salad']);
    await expect(chooser.getByRole('button', { name: 'Нарізати 1 порцію' })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath(`chooser-${viewport.width}.png`) });
  });
}
