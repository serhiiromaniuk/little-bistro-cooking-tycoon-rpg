import { createGameState, type GameState } from '../../src/core/state';
import { awaitEggs, awaitToast, cooked, plated, takeWares } from '../unit/waiting';
import { advanceUntil, collect, cameraSettled, expect, heroes, seedSave, targetPoint, test, playMorning, skipComic } from './fixtures';
import type { Page } from '@playwright/test';

const SIZES = [{ width: 667, height: 320 }, { width: 844, height: 390 }, { width: 926, height: 428 }, { width: 915, height: 412 }];
const SIDES = ['left', 'right'] as const;
type Side = typeof SIDES[number];

/** A phone's safe area with the notch on one side. One loaded page is resized and re-edged for each case. */
async function safeArea(page: Page, side: Side) {
  await page.locator('.game-screen').evaluate((el, side) => {
    const { style } = el as HTMLElement;
    style.removeProperty(`--safe-${side === 'left' ? 'right' : 'left'}`);
    style.setProperty(`--safe-${side}`, '44px');
    style.setProperty('--safe-top', '12px');
    style.setProperty('--safe-bottom', '12px');
    window.dispatchEvent(new Event('resize'));
  }, side);
}

/** A fullscreen window cannot be resized. A request that never settles changes nothing else (fullscreen.spec). */
async function staysWindowed(page: Page, browserName: string) {
  if (browserName === 'chromium') await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: () => new Promise(() => {}) }));
}

/** The eight controls of an empty morning are 44 px, inside the safe area and apart. */
async function expectMorningControls(page: Page, side: Side, size: { width: number; height: number }) {
  const at = `${size.width}x${size.height} ${side}`;
  const boxes = await page.locator('.hud button:not(.hint-card button), .back-button, .dev-panel > button').evaluateAll(elements => elements.map(element => {
    const r = element.getBoundingClientRect();
    return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }));
  // Two portraits, «Огляд», «Відкрити», «Бістро», «Пауза», the clock and the diagnostics.
  await expect(page.getByRole('button', { name: 'Бістро', exact: true })).toBeVisible();
  expect(boxes, at).toHaveLength(8);
  for (const box of boxes) {
    expect(box.width, at).toBeGreaterThanOrEqual(44);
    expect(box.height, at).toBeGreaterThanOrEqual(44);
    expect(box.x, at).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
    expect(box.right, at).toBeLessThanOrEqual(size.width - (side === 'right' ? 44 : 0));
    expect(box.y, at).toBeGreaterThanOrEqual(12);
    expect(box.bottom, at).toBeLessThanOrEqual(size.height - 12);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]!, b = boxes[j]!;
    expect(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y, at).toBe(true);
  }
  expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })), at).toEqual(size);
}

test('controls fit at the three wider sizes with either inset', async ({ page, browserName }) => {
  await page.setViewportSize(SIZES[1]!);
  await page.goto('/?renderer=canvas');
  await staysWindowed(page, browserName);
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.actorCount)).toBe(2);
  for (const size of SIZES.slice(1)) {
    await page.setViewportSize(size);
    for (const side of SIDES) {
      await safeArea(page, side);
      await expectMorningControls(page, side, size);
    }
  }
});

test('667x320: controls and the task panel fit with either inset, and the toast is assembled by taps', async ({ page }) => {
  const size = SIZES[0]!;
  await page.setViewportSize(size);
  // The tightest phone also has the worst case around the task panel: an alert and the fullscreen note.
  await page.goto('/?renderer=canvas&notice-fixture');
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.actorCount)).toBe(2);
  for (const side of SIDES) {
    await safeArea(page, side);
    await expectMorningControls(page, side, size);
  }
  // The work itself does not depend on the side, so only the left one goes through all of it.
  await assembleByTaps(page, 'left', size);
  await openPanel(page, 'right', size);
});

/** Every panel control is large and, with the panel itself, clear of everything else on screen. */
async function expectPanelClear(page: Page, side: 'left' | 'right', size: { width: number; height: number }) {
  const rects = (selector: string) => page.locator(selector).evaluateAll(elements => elements.map(element => {
    const { x, y, right, bottom, width, height } = element.getBoundingClientRect();
    return { x, y, right, bottom, width, height };
  }));
  const [panel] = await rects('.task-panel');
  const controls = await rects('.task-panel button');
  const others = await rects('.hud-top button, .hud-bottom button, .hud-actions button, .dev-panel > button, .ticket, .fullscreen-note');
  const apart = (a: typeof controls[number], b: typeof controls[number]) => a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y;
  expect(controls).toHaveLength(3);
  for (const box of controls) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(panel!.x);
    expect(box.right).toBeLessThanOrEqual(panel!.right);
    expect(box.y).toBeGreaterThanOrEqual(panel!.y);
    expect(box.bottom).toBeLessThanOrEqual(panel!.bottom);
  }
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) expect(apart(controls[i]!, controls[j]!)).toBe(true);
  for (const other of others) expect(apart(panel!, other)).toBe(true);
  expect(panel!.x).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
  expect(panel!.right).toBeLessThanOrEqual(size.width - (side === 'right' ? 44 : 0));
  expect(panel!.y).toBeGreaterThanOrEqual(12);
  expect(panel!.bottom).toBeLessThanOrEqual(size.height - 12);
}

/** Continues a seeded game on the notice fixture, inside a phone's safe area. */
async function continueSeeded(page: Page, state: GameState, side: 'left' | 'right') {
  await page.goto('/?renderer=canvas&notice-fixture');
  // The controls test may have already saved the morning in this browser.
  await expect(page.getByRole('button', { name: /^(Грати|Продовжити)$/ })).toBeVisible();
  await seedSave(page, state);
  await page.reload();
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.actorCount)).toBe(2);
  await page.locator('.game-screen').evaluate((el, side) => {
    (el as HTMLElement).style.setProperty(`--safe-${side}`, '44px');
    (el as HTMLElement).style.setProperty('--safe-top', '12px');
    (el as HTMLElement).style.setProperty('--safe-bottom', '12px');
    window.dispatchEvent(new Event('resize'));
  }, side);
  await page.getByRole('button', { name: 'Продовжити' }).tap();
}

const tapCounter = async (page: Page) => {
  const counter = await targetPoint(page, 'counter');
  await page.touchscreen.tap(counter.x, counter.y);
};

/** A toast to assemble: the panel is clear of everything, with the fullscreen note and after it. */
async function openPanel(page: Page, side: Side, size: { width: number; height: number }) {
  const panel = page.locator('.task-panel');
  await continueSeeded(page, awaitToast(createGameState(1)), side);
  await expect(panel).toHaveCount(0);
  await page.locator('.hud-info').tap();
  await expect(page.locator('.shift-panel')).toContainText('Перша причина');
  await page.getByRole('button', { name: 'Закрити' }).tap();
  await collect(page);
  await tapCounter(page);
  await expect(panel).toBeVisible();
  await expectPanelClear(page, side, size);
  await page.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(page.locator('.fullscreen-note')).toHaveCount(0);
  await expectPanelClear(page, side, size);
}

async function assembleByTaps(page: Page, side: Side, size: { width: number; height: number }) {
  const panel = page.locator('.task-panel');
  const pad = panel.getByRole('button', { name: 'Торкайся, щоб збирати: Тост із сиром' });
  const task = async () => (await heroes(page))[0]!.task;
  await openPanel(page, side, size);
  await page.screenshot({ path: test.info().outputPath('task-panel.png') });

  let strokes = 0;
  await page.evaluate(() => { window.__bistro!.tapped = undefined; });
  await expect.poll(async () => {
    // The work also goes on by itself, so the pad may leave before a tap can land.
    if (await task()) await pad.tap({ timeout: 1000 }).then(() => { strokes += 1; }, async (error) => { if (await task()) throw error; });
    // A stroke never stacks, so the next one waits until this boost is spent.
    await expect.poll(async () => (await task())?.boostTicks ?? 0, { intervals: [20] }).toBe(0);
    return task();
  }, { intervals: [20] }).toBeNull();
  await expect(panel).toHaveCount(0);
  // Every tap was a whole stroke, 6 ticks of 6 units, but for the last two: the end cuts one short,
  // and one may land just after it. Judged by the work and not by the clock, which runs on while a
  // busy machine is late with a tap.
  expect((await heroes(page))[0]!.carrying!.boosted).toBeGreaterThanOrEqual(Math.max(1, strokes - 2) * 6 * 6);
  // None of the taps on the card reached the room.
  expect(await page.evaluate(() => window.__bistro!.tapped)).toBeUndefined();
  expect((await heroes(page))[0]!.walk).toBeNull();

  // The assembled toast needs the stove next; a new one needs another pickup.
  await page.getByRole('button', { name: 'Викинути з рук Лева' }).tap();
  // He takes it to the bin first.
  await expect.poll(async () => (await heroes(page))[0]!.carrying).toBeNull();
  await collect(page);
  await tapCounter(page);
  await panel.getByRole('button', { name: 'Хай робить сам' }).tap();
  await expect(panel).toHaveCount(0);
  expect(await task()).toMatchObject({ stage: 'working', mode: 'passive' });
  await tapCounter(page);
  await panel.getByRole('button', { name: 'Скасувати' }).tap();
  await expect(panel).toHaveCount(0);
  expect(await task()).toBeNull();
}

/** Two accepted orders, food in both heroes' hands and on the pass: the most the HUD has to hold.
 * Hero 1's is still to be plated, so the counter has work for the task panel. */
function busyKitchen() {
  const state = awaitEggs(createGameState(1), 2);
  Object.assign(state, { phase: 'service', tick: 600, phaseStartTick: 600 });
  state.characters[0]!.carrying = cooked();
  state.characters[1]!.carrying = plated();
  state.pass = [plated()];
  takeWares(state);
  return state;
}

/** Every control on screen is at least 44 px, inside the safe area and overlaps nothing. */
async function expectHudClear(page: Page, side: 'left' | 'right', controls: number) {
  const rects = (selector: string) => page.locator(selector).evaluateAll(elements => elements.map(element => {
    const { x, y, right, bottom, width, height } = element.getBoundingClientRect();
    return { name: element.textContent, x, y, right, bottom, width, height };
  }).filter(box => box.width));
  const readButtons = () => rects('.hud button, .dev-panel > button, .fullscreen-note button');
  // The room is framed anew on the frame after a change.
  await expect.poll(async () => (await readButtons()).length).toBe(controls);
  await cameraSettled(page);
  const buttons = await readButtons();
  for (const box of buttons) {
    expect(box.width, box.name!).toBeGreaterThanOrEqual(44);
    expect(box.height, box.name!).toBeGreaterThanOrEqual(44);
  }
  const blocks = await rects('.hud-info, .hud-buttons button, .hud-bottom button, .hud-actions button, .dev-panel > button, .tickets, .task-panel, .fullscreen-note, .hint-card, .toasts > *');
  for (const box of [...blocks, ...buttons]) {
    expect(box.x, box.name!).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
    expect(box.right, box.name!).toBeLessThanOrEqual(667 - (side === 'right' ? 44 : 0));
    expect(box.y, box.name!).toBeGreaterThanOrEqual(12);
    expect(box.bottom, box.name!).toBeLessThanOrEqual(320 - 12);
  }
  for (const boxes of [blocks, buttons]) {
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!, b = boxes[j]!;
      expect(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y, `${a.name} / ${b.name}`).toBe(true);
    }
  }
}

for (const side of ['left', 'right'] as const) {
  test(`667x320, inset ${side}: two tickets, the task panel and a notice fit`, async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 320 });
    await continueSeeded(page, busyKitchen(), side);
    const tickets = page.locator('.ticket');
    await expect(tickets).toHaveCount(2);
    // The table and the next step are on the card; tickets.spec checks that nothing of them is cut.
    await expect(tickets.first().locator('.ticket-table')).toHaveText(/^Стіл \d$/);
    await page.locator('.hud-info').tap();
    await expect(page.locator('.shift-panel')).toContainText('Видача 1/3');
    await page.getByRole('button', { name: 'Закрити' }).tap();
    await expect(page.locator('.hud-info')).toContainText('900 ₴');

    // The room is framed beside the tickets: nothing covers a kitchen station.
    await page.getByRole('button', { name: 'Зрозуміло' }).tap();
    for (const id of ['fridge', 'cutting-board', 'stove', 'sink', 'counter', 'pass']) await targetPoint(page, id);
    // The eleven controls and the button of the hint.
    await expectHudClear(page, side, 12);
    await page.screenshot({ path: test.info().outputPath('tickets.png') });
    const counter = await targetPoint(page, 'counter');
    await page.touchscreen.tap(counter.x, counter.y);
    await expect(page.locator('.task-panel')).toBeVisible();
    await expectHudClear(page, side, 14);

    const act = (name: string) => page.locator('.ticket-panel').getByRole('button', { name, exact: true }).tap();
    const openTicket = () => tickets.first().getByRole('button').tap();
    await openTicket();
    await act('Відмовити');
    await expect(page.getByRole('button', { name: 'Так, відмовити' })).toBeVisible();
    await act('Ні');
    await page.keyboard.press('Escape');
    await expect(tickets).toHaveCount(2);
    await openTicket();
    await act('Відмовити');
    await act('Так, відмовити');
    await expect(tickets).toHaveCount(1);

    await page.getByRole('button', { name: 'Викинути з рук Міри' }).tap();
    await expect(page.getByRole('button', { name: /Викинути/ })).toHaveCount(1);
    expect((await heroes(page))[1]!.carrying).toBeNull();
    await cameraSettled(page);
    await expect(page.locator('.order-message')).toHaveText(/^Яєчню викинуто · −\d+ ₴$/);
    await expectHudClear(page, side, 12);
    // With the dish plated a lesson is due beside the remaining order and the story.
    await advanceUntil(page, async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(3);
    await expect.poll(() => page.evaluate(() => window.__bistro!.roomSignals!().shown)).toContain('hint-arrow');
    await expect(page.locator('.compact-story')).toBeVisible();
    // The three of the task panel have gone and the lesson has one button.
    await expectHudClear(page, side, 10);
  });
}

test('667x320: the hint card covers no control with either inset', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.actorCount)).toBe(2);
  await safeArea(page, 'left');
  // The card waits for the fullscreen note to be closed, where a browser brings one up.
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  await expect(page.locator('.hint-card')).toBeVisible();
  for (const side of SIDES) {
    await safeArea(page, side);
    // The eight of an empty morning and «Зрозуміло».
    await expectHudClear(page, side, 9);
    await page.screenshot({ path: test.info().outputPath(`hint-${side}.png`) });
  }
});

test('starting in portrait stops draws until the first landscape resize', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?renderer=canvas');
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect(page.getByRole('status')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws ?? 0)).toBeGreaterThan(0);
  const before = await page.evaluate(() => window.__bistro!.loopCounts!());
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__bistro!.loopCounts!())).toEqual(before);
  expect(await page.evaluate(() => window.__bistro!.session!())).toMatchObject({ tick: 0, reasons: ['story', 'portrait'] });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('status')).toHaveCount(0);
  // The intro is now reachable, with no extra resume required.
  await skipComic(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBeGreaterThan(before.draws);
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__bistro!.games)).toBe(1);
});

test('portrait blocks taps and stops draws, then the same game handles a station tap', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  // Playwright cannot resize a fullscreen window, and leaving fullscreen is its own interruption.
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await playMorning(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('status')).toBeVisible();
  const before = await page.evaluate(() => window.__bistro!.loopCounts!());
  await page.touchscreen.tap(195, 422);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__bistro!.loopCounts!())).toEqual(before);
  expect(await page.evaluate(() => window.__bistro!.selected)).toBeNull();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('status')).toHaveCount(0);
  // Turning back is not a resume.
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__bistro!.loopCounts!())).toEqual(before);
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBeGreaterThan(before.draws);
  expect(await page.evaluate(() => window.__bistro!.games)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__bistro!.targetPoint!('fridge'))).not.toBeNull();
  const point = await page.evaluate(() => window.__bistro!.targetPoint!('fridge'));
  await page.touchscreen.tap(point!.x, point!.y);
  await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe('fridge');
});

test('667x320: critical notices fit and reveal all reasons with either inset', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/?renderer=canvas&notice-fixture');
  await playMorning(page);
  await expect(page.locator('.hero-signal-critical')).toHaveCount(1);
  const notice = page.locator('.shift-panel');
  for (const side of SIDES) {
    await safeArea(page, side);
    await page.locator('.hud-info').tap();
    await expect(notice.locator('.day-notices li')).toHaveCount(2);
    await expect(notice.getByText('Перша причина')).toBeVisible();
    await expect(notice.getByText('Друга причина')).toBeVisible();
    const box = (await notice.boundingBox())!;
    expect(box.x, side).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
    expect(box.x + box.width, side).toBeLessThanOrEqual(667 - (side === 'right' ? 44 : 0));
    expect(box.y + box.height, side).toBeLessThanOrEqual(320 - 12);
    await page.screenshot({ path: test.info().outputPath(`notices-${side}.png`) });
    await page.getByRole('button', { name: 'Закрити' }).tap();
    await expect(notice).toHaveCount(0);
  }
});

test('pause with four comics scrolls at every size with either inset', async ({ page, browserName }) => {
  const state = createGameState(1);
  state.story.learned = ['intro', 'first-evening', 'first-helper', 'first-week'];
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await staysWindowed(page, browserName);
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.comic-list button')).toHaveCount(4);
  for (const size of SIZES) for (const side of SIDES) await test.step(`${size.width} ${side}`, async () => {
    const at = `${size.width}x${size.height} ${side}`;
    await page.setViewportSize(size);
    await safeArea(page, side);
    await dialog.evaluate(el => { el.scrollTop = 0; });
    for (const control of await dialog.locator('button').all()) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      expect(box.width, at).toBeGreaterThanOrEqual(44);
      expect(box.height, at).toBeGreaterThanOrEqual(44);
      expect(box.x, at).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
      expect(box.x + box.width, at).toBeLessThanOrEqual(size.width - (side === 'right' ? 44 : 0));
    }
    await dialog.locator('.hint-list').scrollIntoViewIfNeeded();
    await dialog.evaluate(el => { el.scrollTop = el.scrollHeight; });
    expect(await dialog.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1), at).toBe(true);
    expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })), at).toEqual(size);
    if (size.width === 667 && side === 'left') await page.screenshot({ path: test.info().outputPath('pause-four-comics.png') });
  });
});

test('night loan and hint remain reachable at every size with either inset', async ({ page, browserName }) => {
  const state = createGameState(1);
  Object.assign(state, { phase: 'night', cashMinor: 10000, batches: [] });
  state.ledger.openingMinor = state.cashMinor;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await staysWindowed(page, browserName);
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  // WebKit has no fullscreen; its note hides the hint until dismissed.
  if (browserName === 'webkit') await page.getByRole('note').getByRole('button', { name: 'Зрозуміло' }).tap();
  const loan = page.getByRole('region', { name: 'Нічна позика' });
  const hint = page.locator('.night-content .hint-card');
  for (const size of SIZES) for (const side of SIDES) await test.step(`${size.width} ${side}`, async () => {
    const at = `${size.width}x${size.height} ${side}`;
    await page.setViewportSize(size);
    await safeArea(page, side);
    await expect(loan).toBeVisible();
    await expect(hint).toBeVisible();
    for (const section of [loan, hint]) {
      const text = section.locator('p').first();
      expect(await text.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1), at).toBe(true);
    }
    for (const control of await page.locator('.night-head button, .night-loan button, .night-content .hint-card button').all()) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      expect(box.width, at).toBeGreaterThanOrEqual(44);
      expect(box.height, at).toBeGreaterThanOrEqual(44);
      expect(box.x, at).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
      expect(box.x + box.width, at).toBeLessThanOrEqual(size.width - (side === 'right' ? 44 : 0));
    }
    expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })), at).toEqual(size);
  });
});
