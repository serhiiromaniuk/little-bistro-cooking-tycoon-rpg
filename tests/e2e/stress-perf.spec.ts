import { roomOf } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { cameraSettled, expect, leaveShift, seedSave, test, waitForLane } from './fixtures';

test('full cast frame times and 20 scene replacements stay bounded', { tag: '@timing' }, async ({ page, context, browserName }) => {
  test.setTimeout(240_000);
  const failures: string[] = [];
  page.on('requestfailed', request => failures.push(`${request.url()}: ${request.failure()?.errorText}`));
  page.on('response', response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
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
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await cameraSettled(page);
  await page.waitForTimeout(10_000);
  const timing = await page.evaluate(() => window.__bistro!.perf!());
  expect(timing.samples).toBeGreaterThan(100);
  expect(timing.phase).toBe('service');
  console.log('FRAME MEASUREMENT', JSON.stringify(timing));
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
