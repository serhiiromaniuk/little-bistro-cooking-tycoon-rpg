// RL 6 on the shift screen and everything that opens over it, with safe edges: 44×44 controls, nothing
// clipped or covered, contrast, a spoken Ukrainian name for every control, and focus kept and given back.
import type { Locator, Page } from '@playwright/test';
import { faults } from './access-audit';
import { createGameState, type GameState } from '../../src/core/state';
import { breakdownOf } from '../../src/core/breakdowns';
import { lookOf } from '../../src/content/looks';
import { roomOf } from '../../src/core/room';
import { fullPatience } from '../../src/core/guests';
import { awaitEggs, cooked, plated, takeWares } from '../unit/waiting';
import { cameraSettled, expect, resumeWithLooks, seedSave, targetPoint, test } from './fixtures';

/** A desktop browser reports no safe edges, so the shell is given some on every side. */
const INSET = 20;

async function start(page: Page, state: GameState, largeText: boolean) {
  await page.addInitScript(large => {
    Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true });
    localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: large, motion: 'reduce' }));
  }, largeText);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  // The diagnostics are the harness's own, in English, and no player has them.
  await page.addStyleTag({ content: `.game-screen { --safe-top: ${INSET}px !important; --safe-right: ${INSET}px !important; --safe-bottom: ${INSET}px !important; --safe-left: ${INSET}px !important } .dev-panel { display: none }` });
  await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
  if (largeText) await expect(page.locator('.game-screen')).toHaveAttribute('data-large-text', 'true');
  await cameraSettled(page);
}


async function check(page: Page, root: Locator, name: string) {
  await expect(root).toBeVisible();
  expect.soft(await faults(root), name).toEqual([]);
  // The audit scrolls what it reads; leave the picture as the player finds it.
  await root.evaluate(el => [el, ...el.querySelectorAll('*')].forEach(part => { part.scrollTop = 0; }));
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

/** The parts that stand on the screen by themselves; no two may lie over each other. */
async function apartOnScreen(page: Page, name: string) {
  const crossed = await page.evaluate(() => {
    const parts = [...document.querySelectorAll<HTMLElement>('.hud-info, .hud-buttons, .toasts > *, .side-column .ticket, .ticket-more, .compact-story, .talk .story-lines, .district-morning, .hud-bottom .hero, .hud-bottom > button, .hud-actions > *, .task-panel, .fullscreen-note')]
      .filter(el => el.checkVisibility() && el.getBoundingClientRect().width);
    return parts.flatMap((a, i) => parts.slice(i + 1).filter(b => {
      if (a.contains(b) || b.contains(a)) return false;
      const one = a.getBoundingClientRect(), two = b.getBoundingClientRect();
      return one.left < two.right - 1 && two.left < one.right - 1 && one.top < two.bottom - 1 && two.top < one.bottom - 1;
    }).map(b => `${a.className} over ${b.className}`));
  });
  expect.soft(crossed, `${name}: parts lie over each other`).toEqual([]);
}

/** Opens a panel from the keys, walks round it, and closes it back to what opened it. */
async function byKeys(page: Page, opener: Locator, panel: Locator, name: string, back = opener) {
  await opener.focus();
  await page.keyboard.press('Enter');
  await check(page, panel, name);
  await panel.locator('button:not(:disabled)').first().focus();
  const stops = await panel.locator('button:not(:disabled), summary').count();
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i <= stops; i++) {
      await page.keyboard.press(key);
      expect(await panel.evaluate(el => el.contains(document.activeElement)), `${name}: ${key} left the panel`).toBe(true);
    }
  }
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(back, `${name}: focus did not return`).toBeFocused();
}

/** A full larger hall with a broken stove and every optional action that a shift can offer. */
function rush() {
  const seed = Array.from({ length: 2000 }, (_, i) => i + 1).find(i => breakdownOf(i, 8, [])?.fault.id === 'stove')!;
  const state = createGameState(seed);
  Object.assign(state, { day: 8, tick: 1000, phase: 'service', phaseStartTick: 1000, arrivals: [], built: ['larger-hall'],
    story: { learned: [], opened: [], hints: false }, activeCharacterId: 'hero-2' });
  state.items.push('chalkboard', 'containers');
  state.skills = ['D03', 'D04', 'D05', 'D11', 'F11'];
  state.stopList = ['toast'];
  state.tally.lost.queue = 1;
  awaitEggs(state, 2);
  const { seats } = roomOf(state).layout.guestCells;
  // Four orders, one more than the column holds; one guest is short of patience, but stays for the whole check.
  for (const [i, tableId] of ['table-3', 'table-4'].entries()) {
    state.guests.push({ ...state.guests[0]!, id: `g8-${i + 3}`, tableId, cell: { ...seats[tableId]! } });
    state.orders.push({ ...state.orders[0]!, id: `g8-${i + 3}`, guestId: `g8-${i + 3}` });
  }
  state.guests[1]!.patience = Math.round(fullPatience('student', 8) * 0.22);
  state.tableWares = Object.fromEntries(Object.keys(seats).map((id, i) => [id, i < 4 ? null : 'plate']));
  // Both heroes hold food to throw away: with the repair and Lev's break, more actions than the row takes.
  state.characters[0]!.carrying = cooked();
  state.characters[1]!.carrying = plated();
  return takeWares(state);
}

for (const [width, height] of [[844, 390], [667, 320], [926, 428], [915, 412]] as const) {
  for (const largeText of [false, true]) {
    const size = `${width}×${height}${largeText ? ', large text' : ''}`;

    test(`${size}: the shift screen and its panels in a rush`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height });
      await start(page, rush(), largeText);
      const screen = page.locator('.game-screen');
      await check(page, screen, 'note');
      await page.locator('.fullscreen-note button').click();
      await expect(page.locator('.more-actions')).toBeVisible();
      await cameraSettled(page);
      await check(page, screen, 'shift');
      await apartOnScreen(page, 'shift');

      const clock = page.locator('.hud-info');
      await byKeys(page, clock, page.getByRole('dialog', { name: 'День 8' }), 'day');
      await byKeys(page, page.locator('.more-actions'), page.getByRole('dialog', { name: 'Дії' }), 'actions');
      await byKeys(page, page.getByRole('button', { name: 'Ремонт', exact: true }), page.getByRole('dialog', { name: 'Ремонт' }), 'repair');
      const all = page.getByRole('button', { name: /^Ще замовлень/ });
      await byKeys(page, all, page.getByRole('dialog', { name: 'Замовлення' }), 'orders');
      const ticketPanel = page.locator('.ticket-panel');
      await byKeys(page, page.locator('.ticket-open').first(), ticketPanel, 'ticket');

      // From the list of all orders, one opens in the list's place and closes back to «+N».
      await all.focus();
      await page.keyboard.press('Enter');
      await page.getByRole('dialog', { name: 'Замовлення' }).locator('.order-row').last().focus();
      await page.keyboard.press('Enter');
      const refuse = ticketPanel.getByRole('button', { name: 'Відмовити', exact: true });
      await refuse.focus();
      await page.keyboard.press('Enter');
      await expect(ticketPanel.getByRole('button', { name: 'Ні', exact: true })).toBeFocused();
      await check(page, ticketPanel, 'refusal');
      await page.keyboard.press('Escape');
      await expect(all).toBeFocused();

      // «Місця й дії» takes the day's place and closes back to the clock.
      await clock.focus();
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: 'Місця й дії' }).focus();
      await page.keyboard.press('Enter');
      const places = page.getByRole('dialog', { name: 'Місця й дії' });
      await check(page, places, 'places');
      await page.keyboard.press('Escape');
      await expect(clock).toBeFocused();
    });

    test(`${size}: hand work, lines at the top, talk and the morning`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height });
      const state = rush();
      Object.assign(state, { activeCharacterId: 'hero-1', skills: [] });
      state.items.push('dishwasher');
      state.story = { learned: [], opened: [], hints: true };
      for (const hero of state.characters) hero.carrying = null;
      takeWares(state);
      state.wares.plate = { clean: 0, dirty: state.wares.plate.clean };
      await start(page, state, largeText);
      await page.locator('.fullscreen-note button').click();
      const screen = page.locator('.game-screen');
      // The larger hall is new, so the heroes talk about it beside the tickets.
      const talk = page.locator('.compact-story summary');
      if (await talk.isVisible()) {
        await talk.click();
        await check(page, screen, 'talk-open');
        await apartOnScreen(page, 'talk open');
        await talk.click();
      }
      await check(page, screen, 'talk');
      await apartOnScreen(page, 'talk');

      // Mira's portrait is asked for when the work is not Lev's.
      const table = await targetPoint(page, 'table-1');
      await page.touchscreen.tap(table.x, table.y);
      await expect(page.locator('.toasts > *')).toBeVisible();
      await check(page, screen, 'answer');
      await apartOnScreen(page, 'answer');

      const sink = await targetPoint(page, 'sink');
      await page.touchscreen.tap(sink.x, sink.y);
      const work = page.locator('.task-panel');
      await expect.poll(async () => {
        await page.evaluate(() => window.__bistro!.advanceFrames!(10));
        return work.count();
      }, { timeout: 30_000 }).toBe(1);
      await expect(work.locator('.dishwasher-action')).toBeVisible();
      await cameraSettled(page);
      await check(page, screen, 'hand-work');
      await apartOnScreen(page, 'hand work');
      // What takes the panel away leaves the focus on the way on.
      await work.getByRole('button', { name: 'Скасувати' }).focus();
      await page.keyboard.press('Enter');
      await expect(work).toHaveCount(0);
      await expect(page.locator('.hud-info')).toBeFocused();

      const morning = createGameState(1);
      Object.assign(morning, { day: 8, story: { learned: [], opened: [], hints: true } });
      // A salad on the menu and somewhere to keep it give the board something to cut.
      Object.assign(morning, { menu: ['tea', 'salad'], items: ['containers'], skills: ['F07'], wroteOff: true });
      await page.getByRole('button', { name: 'Пауза', exact: true }).click();
      await page.getByRole('button', { name: 'Назад', exact: true }).click();
      await seedSave(page, morning);
      await page.reload();
      await page.addStyleTag({ content: `.game-screen { --safe-top: ${INSET}px !important; --safe-right: ${INSET}px !important; --safe-bottom: ${INSET}px !important; --safe-left: ${INSET}px !important } .dev-panel { display: none }` });
      await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
      await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).click();
      await page.locator('.fullscreen-note button').click();
      await expect(page.locator('.district-morning')).toBeVisible();
      await expect(page.locator('.open-bistro')).toBeEnabled();
      await cameraSettled(page);
      await check(page, screen, 'morning');
      await apartOnScreen(page, 'morning');

      await page.locator('.open-bistro').click();
      await expect(page.locator('.open-bistro')).toHaveCount(0);
      // Just opened, with no order yet, Lev's board asks what to cut. From «Місця й дії»: the chooser takes the focus and gives it back to the way to the list.
      const clock = page.locator('.hud-info');
      await clock.focus();
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: 'Місця й дії' }).focus();
      await page.keyboard.press('Enter');
      await page.locator('[data-place="cutting-board"]').focus();
      await page.keyboard.press('Enter');
      const prep = page.getByRole('dialog', { name: 'Заготовка' });
      await check(page, prep, 'prep');
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press(i < 6 ? 'Tab' : 'Shift+Tab');
        expect(await prep.evaluate(el => el.contains(document.activeElement)), 'Tab left the chooser').toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(prep).toHaveCount(0);
      await expect(clock).toBeFocused();
    });
  }
}
