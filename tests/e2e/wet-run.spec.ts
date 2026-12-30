import type { Page } from '@playwright/test';
import { advanceUntil, cameraSettled, expect, seedSave, targetPoint, test, waitForLane } from './fixtures';
import { createGameState, type GameState } from '../../src/core/state';
import { awaitEggs } from '../unit/waiting';
import { fullNight } from './late-game-fixture';

async function restore(page: Page, state: GameState) {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const note = page.getByRole('button', { name: 'Зрозуміло' });
  if (await note.isVisible()) await note.tap();
  await page.waitForFunction(() => !!window.__bistro?.rooms);
}

test('the door shows the batch in grey, including the clean wait before stacking', async ({ page }, info) => {
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { phase: 'service', items: ['dishwasher'], skills: ['F05', 'F14'],
    story: { learned: [], opened: [], hints: false } });
  state.wares.plate = { clean: 3, dirty: 3 };
  state.wares.cup = { clean: 1, dirty: 1 };
  state.characters[0]!.cell = { x: 1, y: 4 };
  await restore(page, state);
  const door = () => page.evaluate(() => window.__bistro!.decorProp?.('dishwasher')?.frame);
  await expect.poll(door).toBe('dishwasher');
  await cameraSettled(page);
  await page.screenshot({ path: info.outputPath('kitchen.png') });
  await page.setViewportSize({ width: 667, height: 320 });
  const grey = await page.addStyleTag({ content: 'canvas { filter: grayscale(1) }' });
  const shot = async (name: string) => {
    // Resizing clears the backing canvas until the next draw.
    const before = await page.evaluate(() => window.__bistro!.loopCounts!().draws);
    await advanceUntil(page, () => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBeGreaterThanOrEqual(before + 2);
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(name + '.png') });
  };
  await shot('empty');
  const point = await targetPoint(page, 'sink');
  await page.touchscreen.tap(point.x, point.y);
  const start = page.getByRole('button', { name: 'Запустити посудомийку' });
  await advanceUntil(page, () => start.isVisible()).toBe(true);
  await start.tap();
  await expect.poll(door).toBe('dishwasher-running');
  // All that was at the sink went in: no piece stays behind in the stack or the basin.
  const ware = () => page.evaluate(() => window.__bistro!.ware!().shown);
  const clean = { 'clean-plate': 'clean-plates-3', 'clean-cup': 'clean-cups-1' };
  await expect.poll(ware).toEqual(clean);
  await shot('running');
  await advanceUntil(page, door).toBe('dishwasher-clean');
  expect(await page.evaluate(() => window.__bistro!.state!().dishwasher?.remaining)).toBe(0);
  await shot('clean');
  // Out of the machine each piece goes through his hands to its stack.
  expect(await ware()).toEqual(clean);
  const again = await targetPoint(page, 'sink');
  await page.touchscreen.tap(again.x, again.y);
  const rooms = await page.evaluate(async () => {
    const seen: Record<string, string>[] = [];
    const frame = () => new Promise(requestAnimationFrame);
    for (let i = 0; i < 100 && window.__bistro!.state!().dishwasher; i++) {
      window.__bistro!.advanceFrames!(1);
      await frame();
      await frame();
      seen.push(window.__bistro!.ware!().shown);
    }
    return seen;
  });
  const held = rooms.map(room => room['stack-hero-1']).filter(Boolean);
  expect(held.filter((piece, i) => piece !== held[i - 1])).toEqual(['clean-plates-1', 'clean-cups-1']);
  const count = (frame?: string) => Number(frame?.split('-')[2] ?? 0);
  const stacks = rooms.map(room => count(room['clean-plate']) + count(room['clean-cup']));
  expect(stacks).toEqual([...stacks].sort((a, b) => a - b));
  // Nothing but the stacks and the one piece in his hands: never a tub, never one twice.
  for (const room of rooms) expect(Object.keys(room).filter(key => !['clean-plate', 'clean-cup', 'stack-hero-1'].includes(key))).toEqual([]);
  expect(rooms.at(-1)).toEqual({ 'clean-plate': 'clean-plates-6', 'clean-cup': 'clean-cups-2' });
  await expect.poll(door).toBe('dishwasher');
  await grey.evaluate(style => style.parentNode!.removeChild(style));
  await page.setViewportSize({ width: 844, height: 390 });
  await shot('wet-run');
});

for (const large of [false, true]) test(`a new floor replaces the ${large ? 'largest' : 'starting'} room painting and releases both sources again`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const state = large ? fullNight() : createGameState(1);
  state.phase = 'night';
  await restore(page, state);
  const rooms = () => page.evaluate(() => window.__bistro!.rooms!());
  const room = large ? 'room-large' : 'room';
  await expect.poll(rooms).toEqual([room]);
  await waitForLane(page);
  const requests: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(new RegExp(`/${room}(-mask)?-[\\w-]+\\.webp$`), async route => {
    requests.push(route.request().url());
    await gate;
    await route.continue();
  });
  await page.getByRole('button', { name: 'Декор', exact: true }).tap();
  await page.getByRole('group', { name: 'Підлога' }).getByRole('button', { name: 'Горіх' }).tap();
  // The world sleeps at night. Its first morning frame picks up the new colours.
  await page.getByRole('button', { name: 'Перейти до ранку' }).tap();
  try {
    await expect.poll(() => requests.length).toBe(2);
    expect(await rooms()).toEqual([]);
  } finally {
    release();
  }
  await expect.poll(() => page.evaluate(() => window.__bistro!.hallDecor!().floor)).toBe('walnut');
  expect(await rooms()).toEqual([room]);
  expect(requests).toHaveLength(2);
  if (large) {
    const { peak, after } = await page.evaluate(() => ({ peak: window.__bistro!.paintTextures!, after: window.__bistro!.textureBytes!() }));
    for (const key of ['art-lane', 'art-lane-hall', 'art-lane-terrace', 'art-room-large', 'art-room-large-mask', 'room-large-painted']) expect(peak[key], key).toBeGreaterThan(0);
    expect(Object.keys(peak).some(key => !key.startsWith('art-') && key !== 'room-large-painted' && peak[key]! > 100)).toBe(true);
    expect(after['art-room-large']).toBeUndefined();
    expect(after['art-room-large-mask']).toBeUndefined();
    const total = (items: Record<string, number>) => Object.values(items).reduce((a, b) => a + b, 0);
    console.log('Repaint live RGBA bytes:', total(peak), 'after:', total(after), 'sources:', peak['art-room-large']! + peak['art-room-large-mask']!);
    expect(total(peak)).toBeLessThanOrEqual(96_000_000);
  }
  expect(errors).toEqual([]);
});
