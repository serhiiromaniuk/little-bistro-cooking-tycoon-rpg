// RL 6 on «Бістро» by day: every section with its cards open, at all four sizes and both text sizes,
// and the focus going in, round and back to the button that opened it.
import { faults } from './access-audit';
import { expect, seedSave, test } from './fixtures';
import { fullNight } from './late-game-fixture';
import { startNextDay } from '../../src/core/day';

const sections = ['Запаси', 'Магазин', 'Меню', 'Персонал', 'Зміна', 'Будівництво', 'Декор', 'Герої', 'Книга', 'Лабораторія'];

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) for (const large of [false, true]) {
  test(`daytime «Бістро» access at ${width}×${height}, large text ${large}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height });
    await page.addInitScript(largeText => {
      localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText, motion: 'reduce' }));
      Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
    }, large);
    await page.goto('/?renderer=canvas');
    const state = fullNight();
    startNextDay(state);
    await seedSave(page, state);
    await page.reload();
    await page.addStyleTag({ content: '.dev-panel { display: none } .game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important }' });
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await page.locator('.fullscreen-note button').tap();

    const trigger = page.getByRole('button', { name: 'Бістро', exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#bistro-title')).toBeFocused();
    const screen = page.locator('.night-screen');
    const rail = screen.getByRole('navigation', { name: 'Бістро' });
    for (const name of sections) {
      const tab = rail.getByRole('button', { name, exact: true });
      await tab.focus();
      await page.keyboard.press('Enter');
      await expect(tab).toHaveAttribute('aria-pressed', 'true');
      await expect(tab).toBeFocused();
      for (const summary of await screen.locator('.night-body summary').all()) await summary.tap();
      expect.soft(await faults(screen), name).toEqual([]);
      if (name === 'Герої') {
        const node = screen.locator('.skill-node').first();
        await node.focus();
        await page.keyboard.press('Enter');
        // An unpicked map keeps the same box for the search; a picked skill names it.
        const details = screen.locator('.skill-details[aria-label]');
        await expect(details).toBeVisible();
        expect.soft(await faults(screen), 'skill details').toEqual([]);
        await details.getByRole('button', { name: 'Закрити', exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(details).toHaveCount(0);
        await expect(node).toBeFocused();
      }
      await screen.locator('.night-body').evaluate(el => el.scrollTo(0, 0));
      if (width === 667 && large) await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
    }
    // Tab stays on the screen, from its first control round to it again.
    const close = screen.locator('.night-head').getByRole('button', { name: 'Закрити', exact: true });
    await close.focus();
    for (const key of ['Shift+Tab', 'Tab', 'Tab']) {
      await page.keyboard.press(key);
      expect(await page.evaluate(() => !!document.activeElement?.closest('.night-screen, .back-button')), `${key} left the screen`).toBe(true);
    }
    await close.focus();
    await page.keyboard.press('Enter');
    await expect(screen).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}
