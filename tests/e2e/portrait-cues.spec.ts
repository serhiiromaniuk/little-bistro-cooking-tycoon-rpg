// Every cue the content can give stands whole on the portraits (T59), on both phone sizes and with
// «Великий текст». Each is put into the real line under the hero's name and measured there.
import { BREAK_ID } from '../../src/core/shift';
import { createGameState } from '../../src/core/state';
import { portraitCues } from '../../src/ui/portraitCues';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, seedSave, test } from './fixtures';

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  for (const largeText of [false, true]) {
    test(`no cue is cut at ${width}×${height}, ${largeText ? 'large' : 'normal'} text`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(largeText => {
        Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
        localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText }));
      }, largeText);
      await page.goto('/?renderer=canvas');
      // With the break learned, Lev's hours stand beside his name.
      const state = createGameState(1);
      Object.assign(state, { day: 8, tick: 1000, phase: 'service', phaseStartTick: 1000, arrivals: [], story: { learned: [], opened: [], hints: false } });
      state.skills = [BREAK_ID];
      awaitEggs(state);
      await seedSave(page, state);
      await page.reload();
      await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
      await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
      await page.evaluate(() => document.fonts.ready);
      await cameraSettled(page);
      await expect(page.locator('.hero-strength')).toBeVisible();

      const { cut, heights } = await page.evaluate(cues => {
        const cut: string[] = [], heights = new Set<number>();
        for (const button of document.querySelectorAll('.hud-bottom .hero > button')) {
          const line = button.querySelector('small')!;
          const trial = line.cloneNode() as HTMLElement;
          line.after(trial);
          line.style.display = 'none';
          for (const cue of cues) {
            trial.textContent = cue;
            const box = button.getBoundingClientRect(), words = trial.getBoundingClientRect();
            if (trial.scrollWidth > trial.clientWidth || trial.scrollHeight > trial.clientHeight || words.bottom > box.bottom || words.right > box.right) cut.push(cue);
            heights.add(Math.round(box.height));
          }
          trial.remove();
          line.style.display = '';
        }
        return { cut: [...new Set(cut)], heights: [...heights] };
      }, portraitCues());
      expect(cut).toEqual([]);
      // Whatever it says, a portrait keeps its height, and so the room stays where it is.
      expect(heights).toHaveLength(1);

      await page.locator('.hud-bottom small').evaluateAll(lines => lines.forEach((line, i) => { line.textContent = ['Виклади на стільниці', 'Прийми замовлення'][i]!; }));
      await page.screenshot({ path: info.outputPath('cues.png') });
    });
  }
}
