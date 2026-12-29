// The pictures of skills, hero states and sections beside their words (T46), on both phone sizes.
import type { Page } from '@playwright/test';
import { advanceUntil, expect, heroes, seedSave, targetPoint, test } from './fixtures';
import { paintedIcons } from './icons';
import { fullNight } from './late-game-fixture';
import { createGameState, type GameState } from '../../src/core/state';
import { skills } from '../../src/content/skills';
import { explanations, lessons } from '../../src/content/story';
import { plated, takeWares } from '../unit/waiting';

const sections = [['Запаси', 'stock'], ['Магазин', 'shop'], ['Меню', 'menu'], ['Персонал', 'staff'], ['Зміна', 'shift'],
  ['Будівництво', 'build'], ['Декор', 'decor'], ['Герої', 'skills'], ['Книга', 'book'], ['Лабораторія', 'lab']] as const;

async function load(page: Page, state: GameState) {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.locator('.fullscreen-note button').tap();
  await page.addStyleTag({ content: '.dev-panel { display: none; }' });
}

/** Every section of the bar keeps its word, paints its own picture and is whole on screen. */
async function checkBar(page: Page, name: 'Ніч' | 'Бістро') {
  const bar = page.getByRole('navigation', { name });
  expect(await paintedIcons(bar)).toEqual(sections.map(([, id]) => `section-${id}`));
  for (const [word] of sections) {
    const tab = bar.getByRole('button', { name: word, exact: true });
    await expect(tab).toContainText(word);
    await expect(tab).toBeInViewport({ ratio: 1 });
    const box = (await tab.boundingBox())!;
    expect(Math.min(box.width, box.height), word).toBeGreaterThanOrEqual(44);
  }
}

/** The nodes whose picture, mark or words do not fit inside them. */
const cutNodes = (page: Page) => page.locator('.skill-node').evaluateAll(nodes => nodes.flatMap(node => {
  const inner = node.getBoundingClientRect();
  const out = [...node.querySelectorAll('.icon, .skill-mark, .skill-pictures + span')].some(part => {
    const box = part.getBoundingClientRect();
    return box.top < inner.top || box.bottom > inner.bottom || box.left < inner.left || box.right > inner.right || part.scrollWidth > part.clientWidth + 1;
  });
  return out ? [node.getAttribute('aria-label')] : [];
}));

for (const viewport of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  const size = `${viewport.width}×${viewport.height}`;
  test.describe(size, () => {
    test.use({ viewport });

    test(`section bars and skills show their pictures at ${size}`, async ({ page }) => {
      test.slow();
      await load(page, fullNight());
      await expect(page.locator('.night-tabs .tab-new').first()).toBeVisible();
      await checkBar(page, 'Ніч');
      await page.screenshot({ path: test.info().outputPath(`night-new-${viewport.width}.png`) });
      await page.getByRole('button', { name: 'Герої', exact: true }).tap();

      for (const summary of await page.locator('.heroes summary').all()) await summary.tap();
      const learned = page.locator('.heroes li');
      expect((await paintedIcons(page.locator('.heroes'))).length).toBe(await learned.count());
      await page.screenshot({ path: test.info().outputPath(`learned-${viewport.width}.png`) });
      for (const summary of await page.locator('.heroes summary').all()) await summary.tap();

      await page.locator('.skill-tab').scrollIntoViewIfNeeded();
      const shown = await page.locator('.skill-node').evaluateAll(nodes => nodes.length);
      const painted = await paintedIcons(page.locator('.skill-canvas'));
      expect(painted).toHaveLength(shown);
      expect([...painted].sort()).toEqual(skills.map(({ id }) => `skill-${id}`).sort());
      for (const zoom of ['as opened', 'smallest']) {
        if (zoom === 'smallest') await page.getByRole('button', { name: 'Зменшити' }).tap();
        expect(await cutNodes(page), zoom).toEqual([]);
      }
      await page.screenshot({ path: test.info().outputPath(`map-${viewport.width}.png`) });
      // J03 stands on two others and has the longest path of names in its details.
      await page.locator('.skill-node', { hasText: 'Сімейні традиції' }).evaluate(el => (el as HTMLElement).click());
      const details = page.getByRole('complementary', { name: 'Сімейні традиції' });
      expect((await paintedIcons(details))[0]).toBe('skill-J03');
      await page.screenshot({ path: test.info().outputPath(`details-${viewport.width}.png`) });

      await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
      await page.getByRole('button', { name: 'Бістро', exact: true }).tap();
      await checkBar(page, 'Бістро');
      await page.screenshot({ path: test.info().outputPath(`day-${viewport.width}.png`) });
    });

    test(`a busy HUD pictures what both heroes are doing at ${size}`, async ({ page }) => {
      const state = createGameState(1);
      Object.assign(state, { phase: 'service', phaseStartTick: state.tick, wroteOff: true,
        skills: ['F01', 'F07', 'F09', 'F11', 'D03', 'D11'], items: ['containers'],
        story: { learned: [...lessons, ...explanations].map(({ id }) => id), opened: [], hints: false } });
      state.characters[0]!.carrying = plated();
      takeWares(state);
      await load(page, state);

      const hud = page.locator('.hud-bottom');
      const lev = hud.getByRole('button', { name: /^Лев,/ }), mira = hud.getByRole('button', { name: /^Міра,/ });
      await expect(lev).toHaveAccessibleName(/у руках: Яєчня/);
      expect(await paintedIcons(lev, 'hud')).toEqual(['status-carrying']);
      expect(await paintedIcons(mira, 'hud')).toEqual([]);
      await page.screenshot({ path: test.info().outputPath(`hud-held-${viewport.width}.png`) });
      await page.getByRole('button', { name: 'Викинути з рук Лева' }).tap();

      // At the bin the plate he emptied stays in his hands; a tap on the sink washes it.
      await advanceUntil(page, async () => (await heroes(page))[0]!.carrying).toBeNull();
      const sink = await targetPoint(page, 'sink');
      await page.touchscreen.tap(sink.x, sink.y);
      await advanceUntil(page, async () => (await heroes(page))[0]!.task?.stage).toBe('working');
      await expect.poll(() => paintedIcons(lev, 'hud')).toEqual(['status-wash']);
      await expect(page.locator('.hud-actions').getByRole('button', { name: /^Потім:/ }).first()).toBeVisible();
      for (const button of await page.locator('.hud-bottom button, .hud-actions button').all()) await expect(button).toBeInViewport({ ratio: 1 });
      await expect(lev.locator('.icon')).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: test.info().outputPath(`hud-busy-${viewport.width}.png`) });
    });
  });
}
