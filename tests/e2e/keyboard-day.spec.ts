// Day 1 of a new game, from the title to the next morning, by keys alone: Tab, Shift+Tab and Enter. The room
// is worked through «Місця й дії» and the game runs by its own loop, with no harness command. It starts on the smallest
// phone with «Великий текст» and after the first payment goes on at 844×390 with the usual text, so one day
// covers both sizes and both text sizes. shift-access.spec takes each panel through all four pairs.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import type { GameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';

/** Ticks of a tenth of a second from seeing a thing to do to the key press. */
const REACTION = 10;
/** More controls than any one screen of this day has. */
const TAB_LIMIT = 60;

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });

const state = (page: Page) => page.evaluate(() => ({ state: window.__bistro!.state!(), stalled: window.__bistro!.session!().paused }));

const wait = (page: Page, ticks: number) => page.clock.runFor(ticks * 100);

/**
 * Walks the focus with Tab, or back with Shift+Tab, to the control, then presses Enter. WebKit on a Mac
 * steps over buttons with a plain Tab, but the Linux build that runs the tests does not.
 */
async function press(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  await expect(control).toBeEnabled();
  const focused = () => control.evaluate(el => el === document.activeElement);
  // The shorter way round, so that a long list does not cost a key for every row.
  const back = await control.evaluate(el => !!document.activeElement && document.activeElement !== document.body
    && !!(el.compareDocumentPosition(document.activeElement) & Node.DOCUMENT_POSITION_FOLLOWING));
  for (let i = 0; i < TAB_LIMIT && !await focused(); i++) await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  await expect(control, 'the keyboard does not reach it').toBeFocused();
  await page.keyboard.press('Enter');
}

/** A comic takes the focus and keeps it, so Enter alone reads it and Tab cannot wander behind it. */
async function readComic(page: Page, title: string) {
  const comic = page.getByRole('dialog', { name: title });
  await expect(comic).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    expect(await comic.evaluate(el => el.contains(document.activeElement)), 'the focus left the comic').toBe(true);
  }
  const next = comic.getByRole('button', { name: /^(Далі|Зрозуміло)$/ });
  await press(page, next);
  for (let i = 0; i < 12 && await comic.count(); i++) {
    await expect(next).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(comic).toHaveCount(0);
}

test('day 1 is played from the title to the next morning by keyboard, at both sizes and text sizes', async ({ page }) => {
  // Every frame is drawn, which takes minutes.
  test.setTimeout(900_000);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 667, height: 320 });
  await page.clock.install({ time: 0 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas&fps=30');
  await page.clock.pauseAt(10_000);
  await press(page, button(page, 'Грати'));
  await readComic(page, 'Як усе почалося');
  // What closes by a key leaves the focus on the way on, so the next Tab stays in the game.
  await expect(page.locator('.hud-info')).toBeFocused();
  await press(page, page.locator('.fullscreen-note button'));
  await expect(page.locator('.hud-info')).toBeFocused();
  // «Відкрити» is deaf for a moment after it comes up.
  await page.clock.runFor(500);

  const pause = page.getByRole('dialog', { name: 'Пауза' });
  async function setText(large: boolean) {
    await press(page, button(page, 'Пауза'));
    await press(page, pause.getByRole('button', { name: 'Великий текст' }));
    await press(page, pause.getByRole('button', { name: 'Продовжити' }));
    await expect(page.locator('.game-screen[data-large-text="true"]')).toHaveCount(large ? 1 : 0);
  }
  await setText(true);

  const list = page.getByRole('dialog', { name: 'Місця й дії' });
  /** The list is left open from step to step, as it is meant to be. */
  async function openList() {
    if (await list.count()) return;
    await press(page, page.locator('.hud-info'));
    await press(page, button(page, 'Місця й дії'));
    await expect(list).toBeVisible();
  }
  async function closeList() {
    if (!await list.count()) return;
    await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);
    await expect(page.locator('.hud-info')).toBeFocused();
  }

  let pending = '';
  const presses: string[] = [];
  let shot = false, wide = false;
  for (let turn = 0; ; turn += 1) {
    expect(turn, `the day does not end: ${presses.slice(-12).join(', ')}`).toBeLessThan(3000);
    const { state: game, stalled } = await state(page);
    if (game.phase === 'evening') break;
    expect(stalled).toBe(false);
    if (!wide && game.tally.paid) {
      wide = true;
      await closeList();
      await setText(false);
      await page.setViewportSize({ width: 844, height: 390 });
      await page.clock.runFor(100);
      shot = false;
      continue;
    }
    // What the cards would say to a player who had learned nothing.
    const move = hintOf({ ...game as GameState, story: { learned: [], opened: [], hints: true } });
    if (!move || (move.lessonId === 'wash' && !move.targetId)) {
      await wait(page, 5);
      pending = '';
      continue;
    }
    const key = `${move.characterId} ${move.targetId} ${move.operationId}`;
    if (key !== pending) {
      pending = key;
      await wait(page, REACTION);
      continue;
    }
    pending = '';
    const { characterId, targetId } = move;
    presses.push(`${move.lessonId} ${targetId}`);
    if (!characterId) {
      await closeList();
      await press(page, button(page, 'Відкрити'));
      // The button goes once the opening is saved, and the focus goes on to the way to the list.
      await expect(page.locator('.hud-info')).toBeFocused();
    } else if (!targetId) {
      // Throwing away is an action of the room's own bar.
      await closeList();
      if (characterId !== game.activeCharacterId) await press(page, button(page, characterId === 'hero-1' ? /^Лев,/ : /^Міра,/));
      await press(page, page.getByRole('button', { name: /^Викинути з рук/ }));
    } else {
      await openList();
      if (characterId !== game.activeCharacterId) {
        const hero = list.getByRole('button', { name: characterId === 'hero-1' ? /^Лев ·/ : /^Міра ·/ });
        await press(page, hero);
        await expect(hero).toHaveAttribute('aria-pressed', 'true');
      }
      // One place with two pictures has one row for each, and either takes the order.
      const row = list.locator(`[data-place="${targetId}"]`);
      // A row can say it is not ready a moment before the hint moves on: look again rather than press it.
      if (await row.getAttribute('data-ready') !== 'true') {
        await wait(page, 5);
        continue;
      }
      await press(page, row);
      await expect(row, 'the focus left the row that was pressed').toBeFocused();
      if (!shot) {
        shot = true;
        await page.screenshot({ path: test.info().outputPath(`list-${wide ? 844 : 667}.png`) });
      }
    }
    await page.clock.runFor(100);
  }

  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  await readComic(page, 'Перший вечір');
  await expect(page.locator('#day-title')).toBeFocused();
  expect(wide, 'the day ended before the change of size').toBe(true);
  const evening = (await state(page)).state;
  expect(evening.tally.served.tea).toBeGreaterThan(0);
  expect(evening.tally.served.toast).toBeGreaterThan(0);
  expect(evening.tally.served['fried-eggs']).toBeGreaterThan(0);
  await press(page, button(page, 'До ночі'));
  await expect(page.getByRole('heading', { name: /^Ніч · День 1/ })).toBeVisible();
  await expect.poll(async () => (await state(page)).state.phase).toBe('night');
  await page.screenshot({ path: test.info().outputPath('night.png') });
  await press(page, button(page, 'Перейти до ранку'));
  await expect(button(page, 'Відкрити')).toBeVisible();
  await expect.poll(async () => { await page.clock.runFor(100); return (await state(page)).state.day; }).toBe(2);
});
