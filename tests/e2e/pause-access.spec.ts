import { expect, playMorning, test } from './fixtures';

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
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
    // The dialog wraps keyboard focus in both directions, including the graphics controls.
    const first = panel.getByRole('button', { name: 'Назад' });
    const last = panel.locator('.graphics-settings input');
    await last.focus();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(last).toBeFocused();
    await panel.evaluate(el => { el.scrollTop = 0; });
    await page.screenshot({ path: test.info().outputPath(`pause-${width}.png`) });
    await resume.focus();
    await page.keyboard.press('Enter');
    await expect(opener).toBeFocused();
  });
}

import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { fullPatience } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { strips } from '../../src/content/comics';
import { explanations, lessons } from '../../src/content/story';
import { seedSave } from './fixtures';
import { faults } from './access-audit';

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const large of [false, true]) {
    test(`pause text, hints and comics at ${width}×${height}, large text ${large}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height });
      await page.addInitScript(largeText => {
        Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true });
        localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText, motion: 'reduce' }));
      }, large);
      await page.goto('/?renderer=canvas');
      const state = createGameState(1);
      state.story.learned = [...strips.map(strip => strip.id), ...explanations.map(item => item.id)];
      await seedSave(page, state);
      await page.reload();
      await page.addStyleTag({ content: '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important } .dev-panel { display: none }' });
      await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
      const pause = page.getByRole('dialog', { name: 'Пауза' });
      await expect(pause).toBeVisible();
      expect.soft(await faults(pause), 'pause and all hints').toEqual([]);
      await pause.getByRole('button', { name: 'Графіка' }).click();
      expect.soft(await faults(pause), 'graphics').toEqual([]);
      await pause.getByRole('button', { name: 'Графіка' }).click();
      for (const strip of strips) {
        const opener = pause.getByRole('button', { name: strip.title });
        await opener.focus();
        await page.keyboard.press('Enter');
        const comic = page.getByRole('dialog', { name: strip.title });
        for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab']) {
          await page.keyboard.press(key);
          expect(await comic.evaluate(el => el.contains(document.activeElement))).toBe(true);
        }
        for (const [index, panel] of strip.panels.entries()) {
          await expect(comic.locator('.comic-text')).toHaveText(panel.text);
          expect.soft(await faults(comic), `${strip.title}, panel ${index + 1}`).toEqual([]);
          const letteringFits = await comic.evaluate(el => {
            const picture = el.querySelector('img')!.getBoundingClientRect();
            const labels = [...el.querySelectorAll('.comic-panel span')].map(label => label.getBoundingClientRect());
            return labels.every((a, i) => a.left >= picture.left && a.right <= picture.right && a.top >= picture.top && a.bottom <= picture.bottom && labels.slice(i + 1).every(b => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
          });
          expect.soft(letteringFits, `${strip.title}, panel ${index + 1}: lettering`).toBe(true);
          // The whole picture is loaded, undistorted, inside its place and inside the safe edges.
          await expect(comic.locator('img')).toHaveJSProperty('naturalWidth', 960);
          const pictureFits = await comic.evaluate((el, [width, height]) => {
            const picture = el.querySelector('img')!.getBoundingClientRect(), place = el.querySelector('.comic-picture')!.getBoundingClientRect();
            return picture.width > 200 && Math.abs(picture.width / picture.height - 10 / 7) < 0.02
              && picture.left >= Math.max(20, place.left) - 1 && picture.top >= Math.max(20, place.top) - 1
              && picture.right <= Math.min(width! - 20, place.right) + 1 && picture.bottom <= Math.min(height! - 20, place.bottom) + 1;
          }, [width, height]);
          expect.soft(pictureFits, `${strip.title}, panel ${index + 1}: picture`).toBe(true);
          if (strip.id === 'intro' && index === 1) await page.screenshot({ path: test.info().outputPath('comic-audit.png') });
          await comic.getByRole('button', { name: index === strip.panels.length - 1 ? 'Зрозуміло' : 'Далі' }).click();
        }
        await expect(opener).toBeFocused();
      }
      await pause.evaluate(el => { el.scrollTop = 0; });
      await page.screenshot({ path: test.info().outputPath('pause-audit.png') });
    });
  }
}

for (const large of [false, true]) {
  test(`explanation card and fullscreen note at 667×320 survive portrait, large text ${large}`, async ({ page }) => {
    const landscape = { width: 667, height: 320 };
    await page.setViewportSize(landscape);
    await page.addInitScript(largeText => {
      Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true });
      localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText, motion: 'reduce' }));
    }, large);
    await page.goto('/?renderer=canvas');
    const state = createGameState(1);
    const controller = createPauseController();
    dispatch(state, controller, { type: 'OPEN_BISTRO' });
    while (state.guests[0]?.phase !== 'ordering') step(state, controller);
    const guest = state.guests[0]!;
    guest.patience = fullPatience(guest.type, state.day) / 2;
    state.story.learned = [...lessons.map(({ id }) => id), 'intro'];
    await seedSave(page, state);
    await page.reload();
    await page.addStyleTag({ content: '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important } .dev-panel { display: none }' });
    await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
    const pause = page.getByRole('dialog', { name: 'Пауза' });
    const roundTrip = async () => {
      await page.setViewportSize({ width: 320, height: 667 });
      await expect(page.locator('.rotate-hint')).toBeVisible();
      expect.soft(await faults(page.locator('.rotate-hint')), 'rotate hint').toEqual([]);
      await page.setViewportSize(landscape);
      await expect(page.locator('.rotate-hint')).toHaveCount(0);
    };
    await pause.getByRole('button', { name: 'Графіка' }).click();
    await roundTrip();
    await expect(pause.getByRole('combobox', { name: 'Чіткість' })).toBeVisible();
    expect.soft(await faults(pause), 'graphics after portrait').toEqual([]);
    await pause.getByRole('button', { name: 'Продовжити' }).click();
    const note = page.locator('.fullscreen-note'), card = page.locator('[data-lesson="patience"]');
    for (const when of ['before', 'after']) {
      await expect(note).toBeVisible();
      // Read at a glance: the whole note shows without scrolling.
      expect.soft(await note.evaluate(el => el.scrollHeight - el.clientHeight), `fullscreen note ${when} portrait scrolls`).toBeLessThanOrEqual(0);
      expect.soft(await faults(note), `fullscreen note ${when} portrait`).toEqual([]);
      if (when === 'before') {
        await roundTrip();
        // Turning the phone pauses the shift.
        if (await pause.isVisible()) await pause.getByRole('button', { name: 'Продовжити' }).click();
      }
    }
    await page.screenshot({ path: test.info().outputPath('note.png') });
    await note.getByRole('button', { name: 'Зрозуміло' }).click();
    await expect(card).toBeVisible();
    expect.soft(await faults(card), 'explanation card').toEqual([]);
    await roundTrip();
    if (await pause.isVisible()) await pause.getByRole('button', { name: 'Продовжити' }).click();
    await expect(card).toBeVisible();
    expect.soft(await faults(card), 'explanation card after portrait').toEqual([]);
    await page.screenshot({ path: test.info().outputPath('card.png') });
  });
}
