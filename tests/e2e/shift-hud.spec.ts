import type { Page } from '@playwright/test';
import { createGameState, type GameState } from '../../src/core/state';
import { roomOf } from '../../src/core/room';
import { isShared } from '../../src/content/heroes';
import { breakdownOf } from '../../src/core/breakdowns';
import { lookOf } from '../../src/content/looks';
import { awaitEggs, awaitToast, takeWares } from '../unit/waiting';
import { advanceUntil, apart, cameraSettled, collect, expect, heroes, resumeWithLooks, seedSave, targetPoint, test, touchSquares } from './fixtures';

async function start(page: Page, state: GameState) {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, new Set(state.guests.map(({ type, id }) => lookOf(type, id))).size);
  await page.getByRole('note').getByRole('button').tap();
  await page.evaluate(() => document.fonts.ready);
  await cameraSettled(page);
}

function service(seed = 1) {
  const state = createGameState(seed);
  Object.assign(state, { day: 8, tick: 1000, phase: 'service', phaseStartTick: 1000, arrivals: [],
    story: { learned: ['larger-hall'], opened: [], hints: false } });
  return state;
}

for (const [width, height, limit, minimum] of [[844, 390, 18, 36], [667, 320, 26, 30]]) {
  test(`RL 5, three orders at ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const state = awaitEggs(service(), 2);
    state.built = ['larger-hall'];
    const { entries, guestCells } = roomOf(state).layout;
    state.tableWares = Object.fromEntries(Object.keys(guestCells.seats).map(id => [id, null]));
    state.guests.push({ ...state.guests[0]!, id: 'g8-3', tableId: 'table-3', cell: guestCells.seats['table-3']! });
    state.orders.push({ ...state.orders[0]!, id: 'g8-3', guestId: 'g8-3' });
    state.tally.served['tea'] = 3;
    state.tally.lost.queue = 1;
    state.items.push('chalkboard');
    state.stopList = ['toast'];
    await start(page, state);
    await expect(page.locator('.ticket')).toHaveCount(3);
    await expect(page.locator('.hint-card, .notice, .back-button')).toHaveCount(0);
    for (const frame of ['kitchen', 'dining']) {
      if (frame === 'dining') await page.getByRole('button', { name: /^Міра,/ }).tap();
      await expect.poll(() => page.evaluate(() => window.__bistro!.camera!().framing)).toBe(frame);
      await cameraSettled(page);
      await page.screenshot({ path: info.outputPath(`${frame}.png`) });
      const ids = entries.filter(e => (!e.item || state.items.includes(e.item)) && (e.zone === frame || isShared(e.id))).map(e => e.id);
      const { boxes, places, area } = await page.evaluate(() => {
        const { hud, places } = window.__bistro!.touch!();
        // Count the union of the visible rectangles, including the diagnostic control, once per CSS pixel.
        let area = 0;
        for (let y = 0; y < innerHeight; y++) for (let x = 0; x < innerWidth; x++) {
          if (hud.some(b => b.left <= x + 0.5 && x + 0.5 < b.right && b.top <= y + 0.5 && y + 0.5 < b.bottom)) area++;
        }
        return { boxes: hud, places, area };
      });
      const { start: sizes } = await touchSquares(page, ids.filter(id => id !== 'dry-shelf' && id !== 'drainer'));
      const percent = area * 100 / (width * height);
      console.log(frame, percent.toFixed(2) + '%', sizes);
      expect(percent).toBeLessThanOrEqual(limit);
      for (const { id, box } of places.filter(p => ids.includes(p.id))) {
        expect(boxes.every(b => apart(b, box)), `${id} under HUD at ${JSON.stringify(box)}`).toBe(true);
      }
      for (const [id, side] of Object.entries(sizes)) expect(side, id).toBeGreaterThanOrEqual(minimum);
    }
    const clock = page.locator('.hud-info');
    await expect(clock).not.toContainText(/Видача|обслужено|пішло/);
    await clock.tap();
    const panel = page.locator('.shift-panel');
    await expect(panel).toContainText(/Зміна · 09:00–\d\d:\d\d/);
    await expect(panel).toContainText('3 обслужено');
    await expect(panel).toContainText('1 пішло');
    await expect(panel).toContainText('Видача 0/3');
    await expect(panel).toContainText('Тост із сиром');
    await page.keyboard.press('Escape');
    await expect(clock).toBeFocused();
    await page.getByRole('button', { name: 'Пауза', exact: true }).tap();
    await expect(page.getByRole('button', { name: 'Назад' })).toBeVisible();
  });

  test(`hand work and service at ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const state = awaitToast(service());
    // An offscreen guest's patience is low throughout the first hand work.
    const waiting = state.guests[0]!;
    state.guests.push({ ...waiting, id: 'g8-2', tableId: 'table-2', cell: roomOf(state).layout.guestCells.seats['table-2']!, phase: 'ordering', patience: 480 });
    state.guests[0]!.patience = 3600;
    await start(page, state);
    const tap = async (id: string) => {
      const { x, y } = await targetPoint(page, id);
      await page.touchscreen.tap(x, y);
    };
    await collect(page);
    await tap('counter');
    const panel = page.locator('.task-panel');
    await expect(panel).toBeVisible();
    await expect(page.locator('.hero-signal-critical')).toHaveText('Мало терпіння');
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath('working.png') });
    const { work, places } = await page.evaluate(() => {
      const { left, right, top, bottom } = document.querySelector('.task-panel')!.getBoundingClientRect();
      return { work: { left, right, top, bottom }, places: ['cutting-board', 'stove'].map(id => window.__bistro!.targetRect!(id)!) };
    });
    for (const place of places) expect(apart(work, place), JSON.stringify({ work, place })).toBe(true);
    await panel.locator('.task-pad').tap();
    await panel.getByRole('button', { name: 'Хай робить сам' }).tap();
    const step = (n: number) => advanceUntil(page, async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(n);
    await step(2);
    await tap('stove');
    await advanceUntil(page, () => page.locator('.ticket-ready').count()).toBe(1);
    await tap('stove');
    await step(3);
    await tap('counter');
    await panel.getByRole('button', { name: 'Хай робить сам' }).tap();
    await step(4);
    await tap('pass');
    await advanceUntil(page, async () => (await heroes(page))[0]!.carrying).toBeNull();
    await page.getByRole('button', { name: /^Міра,/ }).tap();
    await tap('pass');
    await advanceUntil(page, async () => (await heroes(page))[1]!.carrying?.dishId).toBe('toast');
    await tap('table-1');
    await advanceUntil(page, async () => (await heroes(page))[1]!.carrying).toBeNull();
    await page.locator('.hud-info').tap();
    await expect(page.locator('.shift-panel')).toContainText('1 обслужено');
  });

  test(`five possible actions at ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const state = service();
    state.built = ['larger-hall'];
    state.items.push('chalkboard');
    state.skills = ['D03', 'D11'];
    state.activeCharacterId = 'hero-2';
    state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map((id, i) => [id, i < 5 ? 'plate' : null]));
    takeWares(state);
    await start(page, state);
    const entrance = await targetPoint(page, 'entrance');
    await page.touchscreen.tap(entrance.x, entrance.y);
    const actions = page.locator('.hud-actions');
    await expect(actions.locator('.queue-button')).toHaveCount(3);
    const more = actions.getByRole('button', { name: 'Ще дій: 2' });
    await more.tap();
    const list = page.getByRole('dialog', { name: 'Дії' });
    await expect(list.locator('.queue-button')).toHaveCount(5);
    await page.screenshot({ path: info.outputPath('actions.png') });
    await expect(list.getByRole('button', { name: 'Закрити' })).toBeFocused();
    await list.getByRole('button', { name: 'Потім: прибрати стіл 5' }).tap();
    await expect(list).toHaveCount(0);
    await expect(actions.getByRole('button', { name: 'Прибрати з черги: прибрати стіл 5' })).toBeVisible();
  });

  test(`repair leaves the broken stove visible at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const seed = Array.from({ length: 2000 }, (_, i) => i + 1).find(i => breakdownOf(i, 8, [])?.fault.id === 'stove')!;
    await start(page, service(seed));
    await page.getByRole('button', { name: 'Ремонт' }).tap();
    const panel = page.locator('.repair-panel');
    await expect(panel).toHaveAttribute('data-side', /left|right/);
    const { box, stove } = await panel.evaluate(el => {
      const { top, bottom, left, right } = el.getBoundingClientRect();
      return { box: { top, bottom, left, right }, stove: window.__bistro!.targetRect!('stove')! };
    });
    expect(apart(box, stove), JSON.stringify({ box, stove })).toBe(true);
    await panel.getByRole('button', { name: /Полагодити/ }).tap();
    await expect(panel).toHaveCount(0);
  });
}
