import { roomOf } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { cameraSettled, canvasHeight, expect, leaveShift, seedSave, setScreen, test, waitForLane } from './fixtures';
import type { Page } from '@playwright/test';

/** Opens the full cast's shift. Returns how to enter it again from the title. */
async function openStress(page: Page) {
  await page.goto('/?renderer=canvas&scene=stress&fps=60');
  const state = createGameState(0);
  // The fullest late-game room, the one the texture budget of RL is for.
  Object.assign(state, { day: 8, tick: 700, phase: 'service', phaseStartTick: 600, built: ['larger-hall', 'terrace'] });
  state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
  await seedSave(page, state);
  await page.reload();
  const enter = async () => {
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await expect.poll(() => page.evaluate(() => window.__bistro?.perf?.().guestTextures)).toBe(6);
    await expect.poll(() => page.evaluate(() => window.__bistro?.stress?.().length)).toBe(20);
    await waitForLane(page);
  };
  await enter();
  return enter;
}

for (const sharpness of ['high', 'economy'] as const) {
  test(`the full cast keeps the frame times of TR §6.1 in ${sharpness}`, { tag: '@timing' }, async ({ page }) => {
    await setScreen(page, { width: 844, height: 390, sharpness });
    await openStress(page);
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    await page.waitForTimeout(12_000);
    const timing = await page.evaluate(() => window.__bistro!.perf!());
    console.log('FRAME MEASUREMENT', sharpness, JSON.stringify(timing));
    expect(timing.phase).toBe('service');
    // A phone too slow for the sharp picture is given the other one, which is no pass.
    expect(await canvasHeight(page)).toBe(sharpness === 'high' ? 900 : 720);
    expect(timing.samples).toBeGreaterThan(500);
    expect(timing.averageFps).toBeGreaterThanOrEqual(55);
    expect(timing.frameP50Ms).toBeLessThanOrEqual(18);
    expect(timing.frameP95Ms).toBeLessThanOrEqual(25);
    expect(timing.slowFrameShare).toBeLessThan(0.01);
  });
}

test('20 scene replacements of the full cast stay bounded', { tag: '@timing' }, async ({ page, context, browserName }) => {
  test.setTimeout(240_000);
  const failures: string[] = [];
  page.on('requestfailed', request => failures.push(`${request.url()}: ${request.failure()?.errorText}`));
  page.on('response', response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
  const enter = await openStress(page);
  // CDP exposes actual listeners on the two global targets on Chromium. Other engines
  // still check game, canvas, display-list and texture counts.
  const cdp = browserName === 'chromium' ? await context.newCDPSession(page) : null;
  const listeners = async () => {
    if (!cdp) return null;
    let total = 0;
    for (const expression of ['window', 'document']) {
      const { result } = await cdp.send('Runtime.evaluate', { expression });
      const found = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId! });
      total += found.listeners.length;
      await cdp.send('Runtime.releaseObject', { objectId: result.objectId! });
    }
    return total;
  };
  // RGBA estimate of every texture source: as the room was painted, and as it stays.
  const memory = () => page.evaluate(() => {
    const total = (sources: Record<string, number>) => Object.values(sources).reduce((sum, bytes) => sum + bytes, 0);
    return { painting: total(window.__bistro!.paintTextures!), resident: total(window.__bistro!.textureBytes!()) };
  });
  const samples = [];
  const titleListeners = [];
  for (let i = 0; i < 20; i++) {
    await leaveShift(page);
    await expect.poll(() => page.evaluate(() => window.__bistro!.games)).toBe(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    titleListeners.push(await listeners());
    await enter();
    const sample = await page.evaluate(() => ({ games: window.__bistro!.games, ...window.__bistro!.perf!() }));
    expect(sample.games).toBe(1);
    expect(sample.guestTextures).toBe(6);
    await expect(page.locator('canvas')).toHaveCount(1);
    samples.push({ objects: sample.liveObjects, textures: sample.textures, ...await memory() });
  }
  console.log('SCENE REPLACEMENTS', JSON.stringify({ samples, titleListeners }));
  if (cdp) expect(new Set(titleListeners).size).toBe(1);
  expect(Math.max(...samples.map(s => s.textures)) - Math.min(...samples.map(s => s.textures))).toBe(0);
  expect(Math.max(...samples.map(s => s.objects)) - Math.min(...samples.map(s => s.objects))).toBeLessThanOrEqual(8);
  expect(Math.max(...samples.flatMap(s => [s.painting, s.resident]))).toBeLessThanOrEqual(96_000_000);
  expect(failures).toEqual([]);
});
