// RL 6 on the shift screen and everything that opens over it, with safe edges: 44×44 controls, nothing
// clipped or covered, contrast, a spoken Ukrainian name for every control, and focus kept and given back.
import type { Locator, Page } from '@playwright/test';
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

/** What a player cannot touch, read or hear inside `root`. */
function faults(root: Locator): Promise<string[]> {
  return root.evaluate((root, inset) => {
    const found = new Set<string>();
    const cyrillic = /[А-ЩЬЮЯЄІЇҐа-щьюяєіїґ]/;
    const describe = (el: Element) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 40)}»`;
    const shown = (el: Element) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const outside = (r: DOMRect, slack: number) => r.left < inset - slack || r.top < inset - slack || r.right > innerWidth - inset + slack || r.bottom > innerHeight - inset + slack;

    type Colour = [number, number, number, number];
    const colours = (text: string): Colour[] => [...text.matchAll(/rgba?\(([^)]+)\)/g)].map(match => {
      const [r, g, b, a = 1] = match[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
      return [r!, g!, b!, a];
    });
    const over = (top: Colour, below: Colour): Colour => [0, 1, 2].map(i => top[i]! * top[3] + below[i]! * (1 - top[3])).concat(1) as Colour;
    const light = (c: Colour) => {
      const [r, g, b] = c.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: Colour, b: Colour) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    /** Every colour that can lie behind what `el` draws. Over the room it may be black or white. */
    function behind(el: Element | null): Colour[] {
      if (!el || el.classList.contains('game-screen')) return [[0, 0, 0, 1], [255, 255, 255, 1]];
      const style = getComputedStyle(el);
      const stops = style.backgroundImage.includes('gradient') ? colours(style.backgroundImage) : [];
      const own = stops.length ? stops : colours(style.backgroundColor).filter(c => c[3] > 0);
      if (own.length && own.every(c => c[3] === 1)) return own;
      const under = behind(el.parentElement);
      return own.length ? own.flatMap(top => under.map(below => over(top, below))) : under;
    }

    const controls = [...root.querySelectorAll<HTMLElement>('button, summary, select, input, [tabindex="0"]')]
      .filter(el => shown(el) && !el.closest('.dev-panel'));
    for (const control of controls) {
      control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const box = control.getBoundingClientRect();
      if (box.width < 43.9 || box.height < 43.9) found.add(`smaller than 44×44 (${Math.round(box.width)}×${Math.round(box.height)}): ${describe(control)}`);
      if (outside(box, 1)) found.add(`past the safe edge: ${describe(control)}`);
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!control.contains(hit)) found.add(`covered by ${hit && describe(hit)}: ${describe(control)}`);
      const spoken = control.getAttribute('aria-label') ?? [...control.childNodes]
        .filter(node => !(node instanceof Element && node.getAttribute('aria-hidden') === 'true'))
        .map(node => node.textContent).join('');
      if (!cyrillic.test(spoken)) found.add(`no spoken name: ${describe(control)}`);
      if (!(control as HTMLButtonElement).disabled && control.closest('.ui-panel')) {
        const style = getComputedStyle(control);
        const around = behind(control.parentElement);
        const edge = colours(style.borderTopColor)[0]!, fill = colours(style.backgroundColor)[0]!;
        const seen = around.every(paper => ratio(over(edge, paper), paper) >= 3 || ratio(over(fill, paper), paper) >= 3);
        if (!seen) found.add(`edge under 3:1: ${describe(control)}`);
      }
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!, words = node.textContent!.trim();
      if (!words || !shown(parent) || parent.closest('.dev-panel, select, progress')) continue;
      if (/[A-Za-z]/.test(words)) found.add(`not Ukrainian: «${words}»`);
      parent.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (!rect.width) continue;
        if (outside(rect, 2)) found.add(`words past the safe edge: «${words}»`);
        // A font's own box is a little taller than its line, so height has more slack than width.
        const holds = (el: Element) => {
          const box = el.getBoundingClientRect();
          return rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 3 && rect.bottom <= box.bottom + 3;
        };
        for (let el: Element | null = parent; el && !el.classList.contains('game-screen'); el = el.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(el);
          if ((overflowX !== 'visible' || overflowY !== 'visible') && !holds(el)) found.add(`clipped by ${describe(el)}: «${words}»`);
        }
        const frame = parent.closest('button, summary, .ui-card, .ui-toast');
        if (frame && !holds(frame)) found.add(`spills out of ${describe(frame)}: «${words}»`);
      }
      if (parent.closest('button')) for (const word of node.textContent!.matchAll(/\p{L}+/gu)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        if (range.getClientRects().length > 1) found.add(`a word broken in two: «${word[0]}» in ${describe(parent)}`);
      }
      // A button that cannot be pressed is exempt (WCAG 1.4.3).
      if (parent.closest('button:disabled')) continue;
      const ink = colours(getComputedStyle(parent).color)[0]!;
      const worst = Math.min(...behind(parent).map(paper => ratio(over(ink, paper), paper)));
      if (worst < 4.5) found.add(`contrast ${worst.toFixed(2)}: «${words}» in ${describe(parent)}`);
    }

    for (const meter of root.querySelectorAll('.ui-meter, .task-progress')) {
      if (!shown(meter)) continue;
      const track = colours(getComputedStyle(meter).backgroundColor)[0]!;
      const fill = colours(getComputedStyle(meter.firstElementChild!).backgroundColor)[0]!;
      if (ratio(track, fill) < 3) found.add(`meter under 3:1 (${ratio(track, fill).toFixed(2)}) in ${describe(meter.closest('li, section')!)}`);
    }
    for (const named of [root, ...root.querySelectorAll('[aria-label]')]) {
      const label = named.getAttribute('aria-label');
      if (label && /[A-Za-z]/.test(label) && !named.closest('.dev-panel')) found.add(`not Ukrainian: «${label}»`);
    }
    return [...found];
  }, INSET);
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

for (const [width, height] of [[844, 390], [667, 320]] as const) {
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
