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

// The four sizes of the release (RL «Acceptance»).
for (const [width, height] of [[667, 320], [844, 390], [926, 428], [915, 412]] as const) {
  test(`all strips load and fit beside their controls at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/?renderer=canvas');
    const state = createGameState(0);
    state.story.learned = strips.map(({ id }) => id);
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    const pause = page.getByRole('dialog', { name: 'Пауза' });
    const shown = new Set<string>();
    for (const strip of strips) {
      await pause.getByRole('button', { name: strip.title }).tap();
      const comic = page.getByRole('dialog', { name: strip.title });
      for (let i = 0; i < strip.panels.length; i++) {
        const panel = strip.panels[i]!;
        await expect(comic.locator('.comic-text')).toHaveText(panel.text);
        await expect(comic.locator('.comic-panel span')).toHaveText(panel.lettering?.map(label => label.words) ?? []);
        const img = comic.locator('img');
        await expect(img).toHaveJSProperty('naturalWidth', 960);
        await img.evaluate(element => (element as HTMLImageElement).decode());
        shown.add((await img.getAttribute('src'))!);
        const layout = await comic.evaluate(element => {
          const box = (node: Element) => node.getBoundingClientRect();
          const picture = box(element.querySelector('img')!);
          const text = element.querySelector('.comic-text')!;
          const words = box(text);
          const buttons = [...element.querySelectorAll('button')].map(box);
          const letters = [...element.querySelectorAll('.comic-panel span')].map(box);
          return {
            picture: { left: picture.left, top: picture.top, right: picture.right, bottom: picture.bottom },
            textLeft: words.left, textBottom: words.bottom,
            firstButtonTop: buttons[0]!.top, lastButtonBottom: buttons.at(-1)!.bottom,
            textFits: text.scrollHeight <= text.clientHeight,
            lettersInside: letters.every(l => l.left >= picture.left && l.right <= picture.right && l.top >= picture.top && l.bottom <= picture.bottom),
            lettersApart: letters.every((a, j) => letters.slice(j + 1).every(b => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)),
          };
        });
        expect(layout.picture.left).toBeGreaterThanOrEqual(0);
        expect(layout.picture.top).toBeGreaterThanOrEqual(0);
        expect(layout.picture.bottom).toBeLessThanOrEqual(height);
        expect(layout.picture.right).toBeLessThanOrEqual(layout.textLeft);
        expect(layout.textBottom).toBeLessThanOrEqual(layout.firstButtonTop);
        expect(layout.lastButtonBottom).toBeLessThanOrEqual(height);
        expect(layout.textFits).toBe(true);
        expect(layout.lettersInside, `${strip.id} ${i + 1}`).toBe(true);
        expect(layout.lettersApart, `${strip.id} ${i + 1}`).toBe(true);
        // Let the mobile tap highlight fade before capturing the artwork.
        await page.waitForTimeout(400);
        await page.screenshot({ path: test.info().outputPath(`${strip.id}-${i + 1}.png`) });
        await comic.getByRole('button', { name: i === strip.panels.length - 1 ? 'Зрозуміло' : 'Далі' }).tap();
      }
      await expect(pause).toBeVisible();
    }
    expect(shown.size).toBe(17);
  });
}
