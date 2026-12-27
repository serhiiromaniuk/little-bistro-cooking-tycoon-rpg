import { expect, savedSlots, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { strips } from '../../src/content/comics';

test('new game, reload, replay the intro and skip the first evening', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати', exact: true }).tap();
  const intro = page.getByRole('dialog', { name: 'Як усе почалося' });
  await expect(page.locator('.comic')).toBeVisible();
  const comic = page.locator('.comic');
  for (const panel of strips[0]!.panels) {
    await expect(comic.locator('.comic-text')).toHaveText(panel.text);
    await expect(comic.locator('.comic-panel span')).toHaveText(panel.lettering?.map(label => label.words) ?? []);
    const picture = comic.locator('img');
    await expect(picture).toHaveJSProperty('naturalWidth', 960);
    await expect(picture).toHaveJSProperty('naturalHeight', 672);
    if (panel !== strips[0]!.panels.at(-1)) await comic.getByRole('button', { name: 'Далі' }).tap();
  }
  await comic.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.story.learned).toContain('intro');
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  const pause = page.getByRole('dialog', { name: 'Пауза' });
  await expect(pause).toBeVisible();
  await expect(page.locator('.comic')).toHaveCount(0);
  await pause.getByRole('button', { name: 'Як усе почалося' }).tap();
  await expect(intro).toBeVisible();
  for (let i = 0; i < 3; i++) await intro.getByRole('button', { name: 'Далі' }).tap();
  await intro.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(pause).toBeVisible();
  await pause.getByRole('button', { name: 'Як усе почалося' }).tap();
  await intro.getByRole('button', { name: 'Пропустити' }).tap();
  await expect(intro).toHaveCount(0);
  await expect(pause).toBeVisible();
  await pause.getByRole('button', { name: 'Продовжити' }).tap();
  for (const phase of ['service', 'closing', 'evening']) {
    await page.evaluate(() => window.__bistro!.advanceFrames!(8000));
    await expect.poll(async () => (await savedSlots(page)).primary?.state.phase).toBe(phase);
  }
  const evening = page.getByRole('dialog', { name: 'Перший вечір' });
  await expect(evening).toBeVisible();
  await evening.getByRole('button', { name: 'Пропустити' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.story.learned).toContain('first-evening');
  await expect(evening).toHaveCount(0);
});

test('the intro pictures and lettering at 844 × 390', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати', exact: true }).tap();
  const comic = page.getByRole('dialog', { name: 'Як усе почалося' });
  for (const panel of strips[0]!.panels) {
    await expect(comic.locator('.comic-text')).toHaveText(panel.text);
    await comic.locator('img').evaluate(img => (img as HTMLImageElement).decode());
    // Let the mobile tap highlight fade before capturing the artwork.
    await page.waitForTimeout(400);
    await page.screenshot({ path: test.info().outputPath(`large-${panel.picture}.png`) });
    if (panel !== strips[0]!.panels.at(-1)) await comic.getByRole('button', { name: 'Далі' }).tap();
  }
});

test('all strips fit beside their controls at 667 × 320', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  const state = createGameState(0);
  state.story.learned = strips.map(({ id }) => id);
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  const pause = page.getByRole('dialog', { name: 'Пауза' });
  for (const strip of strips) {
    await pause.getByRole('button', { name: strip.title }).tap();
    const comic = page.getByRole('dialog', { name: strip.title });
    for (let i = 0; i < strip.panels.length; i++) {
      await expect(comic.locator('.comic-text')).toHaveText(strip.panels[i]!.text);
      if (strip.id === 'intro') await expect(comic.locator('img')).toHaveJSProperty('naturalWidth', 960);
      const layout = await comic.evaluate(element => {
        const picture = element.querySelector('.comic-picture')!.getBoundingClientRect();
        const text = element.querySelector('.comic-text')!;
        const words = text.getBoundingClientRect();
        const buttons = [...element.querySelectorAll('button')].map(button => button.getBoundingClientRect());
        return { pictureRight: picture.right, textLeft: words.left, textBottom: words.bottom,
          firstButtonTop: buttons[0]!.top, lastButtonBottom: buttons.at(-1)!.bottom,
          textFits: text.scrollHeight <= text.clientHeight };
      });
      expect(layout.pictureRight).toBeLessThanOrEqual(layout.textLeft);
      expect(layout.textBottom).toBeLessThanOrEqual(layout.firstButtonTop);
      expect(layout.lastButtonBottom).toBeLessThanOrEqual(320);
      expect(layout.textFits).toBe(true);
      // Let the mobile tap highlight fade before capturing the artwork.
      await page.waitForTimeout(400);
      await page.screenshot({ path: test.info().outputPath(`${strip.id}-${i + 1}.png`) });
      await comic.getByRole('button', { name: i === strip.panels.length - 1 ? 'Зрозуміло' : 'Далі' }).tap();
    }
    await expect(pause).toBeVisible();
  }
});
