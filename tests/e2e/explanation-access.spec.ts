import { expect, seedSave, test } from './fixtures';
import { lessons } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { fullPatience } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { faults } from './access-audit';

for (const [width, height] of [[667, 320], [844, 390], [915, 412], [926, 428]] as const) {
  for (const large of [false, true]) {
    test(`patience explanation at ${width}×${height}, large text ${large}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(largeText => {
        Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true });
        localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText, motion: 'reduce' }));
      }, large);
      await page.goto('/?renderer=canvas');
      const state = createGameState(1), controller = createPauseController();
      dispatch(state, controller, { type: 'OPEN_BISTRO' });
      while (state.guests[0]?.phase !== 'ordering') step(state, controller);
      const guest = state.guests[0]!;
      guest.patience = fullPatience(guest.type, state.day) / 2;
      state.story.learned = [...lessons.map(({ id }) => id), 'intro'];
      await seedSave(page, state);
      await page.reload();
      await page.addStyleTag({ content: '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important } .dev-panel { display: none }' });
      await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
      await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).click();
      const note = page.locator('.fullscreen-note button');
      if (await note.isVisible()) await note.click();
      const card = page.locator('[data-lesson="patience"]');
      await expect(card).toBeVisible();
      expect.soft(await faults(card)).toEqual([]);
      const overlaps = await card.evaluate(element => {
        const a = element.getBoundingClientRect();
        return [...document.querySelectorAll('button')].filter(button => !element.contains(button) && button.checkVisibility() && (() => {
          const b = button.getBoundingClientRect();
          return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        })()).map(button => button.getAttribute('aria-label') || button.textContent);
      });
      expect.soft(overlaps).toEqual([]);
      if (width === 844) await page.screenshot({ path: test.info().outputPath('explanation.png') });
      await card.getByRole('button', { name: 'Зрозуміло' }).focus();
      await page.keyboard.press('Enter');
      await expect(card).toHaveCount(0);
      await page.getByRole('button', { name: 'Пауза' }).click();
      await expect(page.getByRole('dialog', { name: 'Пауза' }).getByText('Терпіння гостя.')).toBeVisible();
    });
  }
}
