import { expect, playMorning, test } from './fixtures';

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  test(`pause access at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    await playMorning(page);
    const note = page.locator('.fullscreen-note button');
    if (await note.isVisible()) await note.click();
    // Exercise nonzero insets even though desktop browser emulation reports zero.
    await page.locator('.game-screen').evaluate(el => {
      for (const side of ['top', 'right', 'bottom', 'left']) (el as HTMLElement).style.setProperty(`--safe-${side}`, '20px');
    });
    const opener = page.getByRole('button', { name: 'Пауза' });
    await opener.focus();
    await page.keyboard.press('Enter');
    const panel = page.getByRole('dialog', { name: 'Пауза' });
    const resume = panel.getByRole('button', { name: 'Продовжити' });
    const toggle = panel.getByRole('button', { name: 'Великий текст' });
    const normalSize = await resume.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    for (const large of [false, true]) {
      if ((await toggle.getAttribute('aria-pressed')) !== String(large)) await toggle.click();
      expect(await resume.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(normalSize * (large ? 1.2 : 1), 1);
      const graphics = panel.getByRole('button', { name: 'Графіка' });
      if (await graphics.getAttribute('aria-expanded') !== 'true') await graphics.click();
      for (const name of ['Чіткість', 'Частота кадрів', 'Рух камери']) await expect(panel.getByRole('combobox', { name })).toHaveCount(1);
      await expect(panel.getByRole('checkbox', { name: 'Непрозорі панелі' })).toHaveCount(1);
      const controls = panel.locator('button, select, label:has(input)');
      for (const control of await controls.all()) {
        await control.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
        const box = (await control.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(19);
        expect(box.x + box.width).toBeLessThanOrEqual(width - 19);
        expect(box.y).toBeGreaterThanOrEqual(19);
        expect(box.y + box.height).toBeLessThanOrEqual(height - 19);
        expect(await control.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
      expect(await panel.innerText()).not.toMatch(/[A-Za-z]/);
      // Opaque pause paper and button colours meet the normal-text contrast threshold.
      const colours = await panel.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor, getComputedStyle(el.querySelector('button')!).color, getComputedStyle(el.querySelector('button')!).backgroundColor]);
      const luminance = (colour: string) => {
        const channels = colour.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
      };
      for (const [fg, bg] of [[colours[0]!, colours[1]!], [colours[2]!, colours[3]!]]) {
        const values = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
        expect((values[0]! + 0.05) / (values[1]! + 0.05)).toBeGreaterThanOrEqual(4.5);
      }
    }
    await panel.evaluate(el => { el.scrollTop = 0; });
    await page.screenshot({ path: test.info().outputPath(`pause-${width}.png`) });
    await resume.focus();
    await page.keyboard.press('Enter');
    await expect(opener).toBeFocused();
  });
}
