import { expect, seedSave, test } from './fixtures';
import { districtOf } from '../../src/core/district';
import { createGameState } from '../../src/core/state';
import { explanations, lessons } from '../../src/content/story';

test('the evening prints the critic’s column', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const day = 9;
  const seed = Array.from({ length: 500 }, (_, i) => i + 1).find(i => districtOf(i, day).event?.id === 'critic')!;
  const state = createGameState(seed);
  Object.assign(state, {
    day, phase: 'evening', criticPraiseDay: day,
    story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false },
    reviews: [{ guestId: `g${day}-1`, type: 'critic', dishId: 'toast', score: 88,
      scores: { quality: 96, speed: 90, hospitality: 85, atmosphere: 50, price: 86, reliability: 100 } }],
  });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const column = page.getByRole('article');
  await expect(column.getByRole('heading')).toHaveText('Бістро, заради якого варто звернути з дороги');
  await expect(column).toContainText('Критик Вербицький');
  await expect(column).toContainText('Куштував страву «Тост із сиром».');
  await expect(column).toContainText('Сподобалось: страву зроблено впевненою рукою');
  await expect(column).toContainText('Не сподобалось: зал голий і незатишний.');
  await expect(column).toContainText('Гурманів буде більше ще 3 дні.');
  await column.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('critic.png') });
});
