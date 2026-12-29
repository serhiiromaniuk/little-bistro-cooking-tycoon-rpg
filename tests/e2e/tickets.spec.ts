// The tickets (RL (d), T59): up to three whole cards, «+N» for the rest, the details on tap, and the
// compact form at 667×320 and with «Великий текст».
import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { roomOf } from '../../src/core/room';
import { lookOf } from '../../src/content/looks';
import { awaitEggs } from '../unit/waiting';
import { apart, cameraSettled, expect, resumeWithLooks, seedSave, test } from './fixtures';

/** `count` waiting orders on a later day. The first cannot be begun for want of a plate, the longest of its reasons. */
function orders(count: number, hints: boolean) {
  const state = createGameState(1);
  Object.assign(state, { day: 8, tick: 1000, phase: 'service', phaseStartTick: 1000, arrivals: [], story: { learned: ['larger-hall'], opened: [], hints } });
  state.built = ['larger-hall'];
  awaitEggs(state);
  const { seats } = roomOf(state).layout.guestCells;
  state.tableWares = Object.fromEntries(Object.keys(seats).map(id => [id, null]));
  for (let n = 2; n <= count; n++) {
    state.guests.push({ ...state.guests[0]!, id: `g8-${n}`, tableId: `table-${n}`, cell: { ...seats[`table-${n}`]! } });
    state.orders.push({ ...state.orders[0]!, id: `g8-${n}`, guestId: `g8-${n}` });
  }
  state.guests[0]!.patience = 300;
  state.wares.plate = { clean: 0, dirty: 6 };
  return state;
}

async function start(page: Page, state: GameState) {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
  await page.getByRole('note').getByRole('button').tap();
  // A phone's safe area takes the most from the column.
  await page.locator('.game-screen').evaluate(element => {
    for (const [side, size] of [['left', '44px'], ['top', '12px'], ['bottom', '12px']]) (element as HTMLElement).style.setProperty(`--safe-${side}`, size!);
    window.dispatchEvent(new Event('resize'));
  });
  await page.evaluate(() => document.fonts.ready);
  await cameraSettled(page);
}

/** Every control under `scope` is whole: large enough to tap, on the screen, and none of its words cut or spilling out. */
async function whole(page: Page, scope: string) {
  const faults = await page.locator(scope).evaluate(root => {
    const found: string[] = [];
    for (const control of root.querySelectorAll('button')) {
      const box = control.getBoundingClientRect();
      const name = control.getAttribute('aria-label') ?? control.textContent!;
      if (box.width < 44 || box.height < 44) found.push(`small ${box.width}×${box.height}: ${name}`);
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) found.push(`off screen: ${name}`);
      if (control.scrollWidth > control.clientWidth || control.scrollHeight > control.clientHeight) found.push(`overfull: ${name}`);
      for (const part of control.querySelectorAll('*')) {
        const inner = part.getBoundingClientRect();
        if (!inner.width) continue;
        if (inner.left < box.left || inner.top < box.top || inner.right > box.right || inner.bottom > box.bottom
          || (part.clientWidth && part.scrollWidth > part.clientWidth)) found.push(`cut ${part.className}: ${name}`);
      }
    }
    // Nothing scrolls, so no row is cut through a line.
    for (const element of [root, ...root.querySelectorAll('*')]) {
      const { overflowY } = getComputedStyle(element);
      if (overflowY !== 'visible' && element.scrollHeight > element.clientHeight + 1) found.push(`scrolls: ${element.className}`);
    }
    return found;
  });
  expect(faults).toEqual([]);
}

/** The column and whatever hangs under it stay clear of every other control. */
async function clear(page: Page) {
  const read = (selector: string) => page.locator(selector).evaluateAll(all => all.map(element => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return { name: element.getAttribute('aria-label') ?? element.textContent, left, top, right, bottom };
  }).filter(box => box.right > box.left));
  const column = await read('.ticket, .ticket-more, .toasts > .hint-card, .compact-story > summary');
  const others = await read('.hud-top > .hud-info, .hud-buttons button, .hud-bottom button, .hud-actions button, .dev-panel > button');
  for (const [i, a] of column.entries()) for (const b of [...others, ...column.slice(i + 1)]) expect(apart(a, b), `${a.name} / ${b.name}`).toBe(true);
}

/** 14 px times 1.2; WebKit reports 16.799999. */
const LARGE = /^16\.(8|79+\d*)px$/;

test.describe.configure({ mode: 'parallel' });

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  for (const largeText of [false, true]) {
    for (const count of [1, 3, 5]) {
      test(`${count} orders at ${width}×${height}, ${largeText ? 'large' : 'normal'} text`, async ({ page }, info) => {
        await page.setViewportSize({ width, height });
        if (largeText) await page.addInitScript(() => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText: true })));
        // One order, with a hint due at the top of the screen.
        await start(page, orders(count, count === 1));
        const tickets = page.locator('.ticket');
        await expect(tickets).toHaveCount(Math.min(count, 3));
        await expect(page.locator('.hud[data-compact]')).toHaveCount(width === 667 || largeText ? 1 : 0);
        await expect(tickets.first().locator('.ticket-table')).toHaveCSS('font-size', largeText ? LARGE : '14px');
        // Number, dish picture, table and patience; only the first says more.
        for (const [i, ticket] of (await tickets.all()).entries()) {
          await expect(ticket.locator('.ticket-number')).toHaveText(`${i + 1}`);
          await expect(ticket.locator('.icon')).toHaveAttribute('data-icon', 'dish-fried-eggs');
          await expect(ticket.locator('.ticket-table')).toHaveText(`Стіл ${i + 1}`);
          await expect(ticket.locator('.ui-meter')).toHaveCount(1);
          await expect(ticket.locator('.ticket-next')).toHaveCount(i ? 0 : 1);
        }
        await expect(tickets.first().locator('.ticket-next')).toHaveText('Немає чистих тарілок');
        await expect(tickets.first().locator('.ticket-alert')).toHaveText('⚠');
        if (count === 1) await expect(page.locator('.toasts > .hint-card')).toBeVisible();
        await whole(page, '.tickets');
        await clear(page);
        await page.screenshot({ path: info.outputPath('tickets.png') });

        const card = tickets.first().getByRole('button');
        await card.tap();
        const panel = page.locator('.ticket-panel');
        await expect(panel).toContainText(/Стіл 1 · Яєчня/);
        await expect(panel).toContainText(/(Студент|Бабуся|Офісний гість|Пара|Гурман) · 70 ₴ · ⚠ Терпіння: \d+%/);
        await expect(panel.getByRole('button', { name: 'Першим' })).toBeDisabled();
        await whole(page, '.ticket-panel');
        await page.screenshot({ path: info.outputPath('ticket.png') });
        const refuse = panel.getByRole('button', { name: 'Відмовити', exact: true });
        const place = await refuse.boundingBox();
        await refuse.tap();
        // «Ні» stands where «Відмовити» stood, so a double tap refuses nobody.
        expect(await panel.getByRole('button', { name: 'Ні' }).boundingBox()).toEqual(place);
        await whole(page, '.ticket-panel');
        await panel.getByRole('button', { name: 'Ні' }).tap();
        await expect(refuse).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(panel).toHaveCount(0);
        await expect(card).toBeFocused();

        const more = page.locator('.ticket-more button');
        if (count <= 3) {
          await expect(more).toHaveCount(0);
          return;
        }
        await expect(more).toHaveText(`+${count - 3}`);
        await more.tap();
        const list = page.getByRole('dialog', { name: 'Замовлення' });
        await expect(list.locator('.order-row')).toHaveCount(count);
        await whole(page, '.orders-panel');
        await page.screenshot({ path: info.outputPath('all.png') });
        await list.locator('.order-row').nth(4).tap();
        await expect(list).toHaveCount(0);
        await expect(panel).toContainText(/Стіл 5 · Яєчня/);
        await panel.getByRole('button', { name: 'Першим' }).tap();
        await expect(panel).toHaveCount(0);
        await expect(tickets.first()).toHaveAttribute('aria-label', /стіл 5/);
        await more.tap();
        await list.locator('.order-row').nth(4).tap();
        await panel.getByRole('button', { name: 'Відмовити', exact: true }).tap();
        await panel.getByRole('button', { name: 'Так, відмовити' }).tap();
        await expect(panel).toHaveCount(0);
        await expect(more).toHaveText(`+${count - 4}`);
      });
    }
  }
}

test('«Великий текст» is set in the pause menu and stays', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await start(page, orders(3, false));
  const table = page.locator('.ticket-table').first();
  await expect(table).toHaveCSS('font-size', '14px');
  await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
  const toggle = page.getByRole('button', { name: 'Великий текст' });
  await toggle.tap();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(table).toHaveCSS('font-size', LARGE);
  await expect(page.locator('.hud[data-compact]')).toHaveCount(1);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Великий текст' })).toHaveAttribute('aria-pressed', 'true');
});
