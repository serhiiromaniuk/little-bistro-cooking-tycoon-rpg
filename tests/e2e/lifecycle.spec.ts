import { expect, seedSave, test, waitForLane } from './fixtures';
import { createGameState } from '../../src/core/state';
import { hireWorker } from '../../src/core/staff';
import { awaitEggs } from '../unit/waiting';
import { strips } from '../../src/content/comics';
import { explanations, lessons, scenes } from '../../src/content/story';

test('20 staffed visits clean up loaded and pending people sheets', async ({ page }, info) => {
  test.setTimeout(180_000);
  const state = createGameState(1);
  Object.assign(state, { phase: 'night', skills: ['D03', 'D11'] });
  hireWorker(state, 'helper-1');
  awaitEggs(state);
  state.phase = 'service';
  state.story = { learned: [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id), opened: [], hints: false };
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const original = HTMLImageElement.prototype.removeAttribute;
    HTMLImageElement.prototype.removeAttribute = function(name) {
      if (name === 'src' && /student-1-.*\.webp/.test(this.src)) {
        (window as unknown as { cancelledPeople: number }).cancelledPeople++;
      }
      return original.call(this, name);
    };
    (window as unknown as { cancelledPeople: number }).cancelledPeople = 0;
  });
  await page.goto('/?renderer=canvas');
  let baseline: { liveObjects: number; textures: number } | undefined;
  let hold = false;
  let release: (() => void) | undefined;
  let requested: (() => void) | undefined;
  let completed: Promise<void> | undefined;
  await page.route('**/student-1-*.webp', async route => {
    if (hold) {
      const response = await route.fetch();
      let done!: () => void;
      completed = new Promise<void>(resolve => { done = resolve; });
      await new Promise<void>(resolve => { release = resolve; requested?.(); });
      await route.fulfill({ response }).catch(() => {});
      done();
    } else await route.continue().catch(() => {});
  });

  for (let visit = 0; visit < 20; visit++) {
    await seedSave(page, state);
    await page.reload();
    hold = visit % 2 === 1;
    let arrived = false;
    requested = () => { arrived = true; };
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(1);
    if (hold) await expect.poll(() => arrived, { timeout: 10_000 }).toBe(true);
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await expect.poll(() => page.evaluate(() => window.__bistro?.spriteClip?.('helper-1'))).toMatch(/^helper-/);
    if (!hold) {
      await expect.poll(() => page.evaluate(() => window.__bistro?.spriteClip?.('g1-1'))).toMatch(/^student-1-/);
      await waitForLane(page);
      const resources = await page.evaluate(() => {
        const { liveObjects, textures } = window.__bistro!.perf!();
        return { liveObjects, textures };
      });
      if (!baseline) baseline = resources;
      expect(resources).toEqual(baseline);
      if (visit === 0) {
        const pictures = await page.locator('.hud .hero-face .portrait, .hud .hero-face .icon, .tickets .icon').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundImage));
        // Two faces, idle and so without a mark, and the dish of the order.
        expect(pictures).toHaveLength(3);
        expect(pictures.every(url => /\/hud-[^/]+\.webp/.test(url))).toBe(true);
        await page.screenshot({ path: info.outputPath('hud.png') });
      }
    }
    await page.getByRole('button', { name: 'Пауза' }).tap();
    await page.getByRole('button', { name: 'Назад' }).tap();
    await expect.poll(() => page.evaluate(() => window.__bistro?.games)).toBe(0);
    expect(await page.evaluate(() => window.__bistro?.spriteClip)).toBeUndefined();
    release?.();
    if (hold) {
      expect(await page.evaluate(() => (window as unknown as { cancelledPeople: number }).cancelledPeople)).toBe(1);
      await completed;
      await page.waitForTimeout(300);
      expect(errors).toEqual([]);
    }
    release = undefined;
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await page.evaluate(() => window.__bistro?.perf)).toBeUndefined();
  }
  expect(errors).toEqual([]);
});
