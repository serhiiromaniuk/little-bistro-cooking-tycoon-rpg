import { cameraSettled, expect, heroes, test, targetPoint, savedSlots } from './fixtures';

for (const size of ['960x540', '1280x720']) {
  test(`${size}: camera switches, resizes and restores before the paused draw`, async ({ page }) => {
    await page.goto(`/?renderer=canvas&size=${size}`);
    await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.getByRole('button', { name: 'Грати' }).tap();
    await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.())).not.toBeUndefined();
    const camera = () => page.evaluate(() => window.__bistro!.camera!());
    await cameraSettled(page);
    const initial = await camera();
    expect(initial.framing).toBe('kitchen');
    const gameCount = await page.evaluate(() => window.__bistro!.games);
    const point = await targetPoint(page, 'fridge');
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForFunction(() => !!window.__bistro!.heroes!()[0]!.walk);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__bistro!.heroes!()[0]!.walk)).not.toBeNull();
    expect(await camera()).toEqual(initial);
    await page.getByRole('button', { name: 'Герой 2, готовий' }).tap();
    await page.waitForTimeout(70);
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await expect.poll(async () => (await camera()).framing).toBe('overview');
    await page.waitForTimeout(300);
    const overview = await camera();
    expect(overview.zoom).toBeLessThan(initial.zoom);
    await page.setViewportSize({ width: 740, height: 360 });
    await expect.poll(() => page.evaluate(() => window.__bistro!.games)).toBe(gameCount);
    await page.waitForTimeout(300);
    const resized = await camera();
    await page.screenshot({ path: test.info().outputPath('camera.png') });
    await expect.poll(async () => (await savedSlots(page)).primary?.state.view).toBe('overview');
    await page.reload();
    await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.getByRole('button', { name: 'Продовжити' }).tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.().framing)).toBe('overview');
    await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBe(1);
    const restored = await camera();
    expect(restored.x).toBeCloseTo(resized.x, 3);
    expect(restored.y).toBeCloseTo(resized.y, 3);
    expect(restored.zoom).toBeCloseTo(resized.zoom, 3);
    expect((await page.evaluate(() => window.__bistro!.loopCounts!())).draws).toBe(1);
  });
}

test('reduced motion snaps between zones', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.().framing)).toBe('kitchen');
  await page.getByRole('button', { name: 'Герой 2, готовий' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.().framing)).toBe('dining');
  const camera = await page.evaluate(() => window.__bistro!.camera!());
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__bistro!.camera!())).toEqual(camera);
});

test('a tap during a switch hits what was last drawn', async ({ page }) => {
  // A gate on the frame source: while it is shut, the game neither updates nor draws.
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      const step: FrameRequestCallback = (time) => {
        if ((window as { held?: boolean }).held) request(step);
        else callback(time);
      };
      return request(step);
    };
  });
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.camera?.().framing)).toBe('kitchen');
  const camera = () => page.evaluate(() => window.__bistro!.camera!());
  const kitchen = await camera();
  await page.getByRole('button', { name: 'Герой 2, готовий' }).tap();
  await expect.poll(async () => (await camera()).framing).toBe('dining');
  await cameraSettled(page);
  const dining = await camera();
  await page.getByRole('button', { name: 'Герой 1, готовий' }).tap();
  await expect.poll(async () => (await camera()).framing).toBe('kitchen');
  await cameraSettled(page);

  // Shut the gate after the first frame of the switch back to the dining room.
  await page.evaluate((from) => {
    const watch = () => {
      const { x, framing } = window.__bistro!.camera!();
      if (framing === 'dining' && x !== from) Object.assign(window, { held: true });
      else setTimeout(watch);
    };
    watch();
  }, kitchen.x);
  await page.getByRole('button', { name: 'Герой 2, готовий' }).tap();
  // Not `waitForFunction`: it polls on animation frames, which the shut gate holds back.
  await expect.poll(() => page.evaluate(() => (window as { held?: boolean }).held)).toBe(true);
  const drawn = await camera();
  expect(drawn.x).toBeGreaterThan(kitchen.x);
  expect(drawn.x).toBeLessThan(dining.x);
  // The middle of table-2's sprite, placed on screen by the transform that was drawn.
  const point = await page.evaluate(({ x, y, zoom }) => {
    const rect = document.querySelector('canvas')!.getBoundingClientRect();
    return { x: rect.left + ((496 - x) * zoom + 480) * rect.width / 960, y: rect.top + ((307 - y) * zoom + 270) * rect.height / 540 };
  }, drawn);
  // Move the camera without letting it draw: the tap must still resolve against the drawn frame.
  await page.evaluate(() => window.__bistro!.setCamera!(2, 200, 100));
  await page.touchscreen.tap(point.x, point.y);
  expect(await page.evaluate(() => window.__bistro!.selected)).toBe('table-2');
  const ordered = await heroes(page);
  expect(ordered[1]!.walk?.targetId).toBe('table-2');
  expect(ordered[0]!.walk).toBeNull();
});
