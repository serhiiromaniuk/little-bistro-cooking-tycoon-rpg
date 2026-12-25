import { expect, test } from './fixtures';

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }, { width: 926, height: 428 }, { width: 915, height: 412 }]) {
  for (const side of ['left', 'right'] as const) {
    test(`${size.width}x${size.height}, inset ${side}: controls fit`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/?renderer=canvas');
      await page.getByRole('button', { name: 'Грати' }).tap();
      await expect.poll(() => page.evaluate(() => window.__bistro?.actorCount)).toBe(12);
      await page.locator('.game-screen').evaluate((el, side) => {
        (el as HTMLElement).style.setProperty(`--safe-${side}`, '44px');
        (el as HTMLElement).style.setProperty('--safe-top', '12px');
        (el as HTMLElement).style.setProperty('--safe-bottom', '12px');
      }, side);
      const boxes = await page.locator('.hud button, .back-button, .dev-panel > button').evaluateAll(elements => elements.map(element => {
        const r = element.getBoundingClientRect();
        return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      }));
      expect(boxes).toHaveLength(6);
      for (const box of boxes) {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
        expect(box.right).toBeLessThanOrEqual(size.width - (side === 'right' ? 44 : 0));
        expect(box.y).toBeGreaterThanOrEqual(12);
        expect(box.bottom).toBeLessThanOrEqual(size.height - 12);
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        expect(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y).toBe(true);
      }
      expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))).toEqual(size);
    });
  }
}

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
  expect(await page.evaluate(() => window.__bistro!.session!())).toMatchObject({ tick: 0, reasons: ['portrait'] });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('status')).toHaveCount(0);
  // Nothing has been played yet, so there is nothing to resume.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBeGreaterThan(before.draws);
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__bistro!.games)).toBe(1);
});

test('portrait blocks taps and stops draws, then the same game handles a station tap', async ({ page }) => {
  await page.goto('/?renderer=canvas');
  // Playwright cannot resize a fullscreen window, and leaving fullscreen is its own interruption.
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.getByRole('button', { name: 'Грати' }).tap();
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

for (const side of ['left', 'right'] as const) {
  test(`critical notices fit and reveal all reasons with ${side} inset`, async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 320 });
    await page.goto('/?renderer=canvas&notice-fixture');
    await page.getByRole('button', { name: 'Грати' }).tap();
    await page.locator('.game-screen').evaluate((el, side) => {
      (el as HTMLElement).style.setProperty(`--safe-${side}`, '44px');
      (el as HTMLElement).style.setProperty('--safe-top', '12px');
      (el as HTMLElement).style.setProperty('--safe-bottom', '12px');
    }, side);
    const notice = page.locator('.notice');
    await expect(notice).toHaveCount(1);
    await expect(notice.locator('summary')).toContainText('Терміново · 2');
    await notice.locator('summary').tap();
    await expect(notice.getByText('Перша причина')).toBeVisible();
    await expect(notice.getByText('Друга причина')).toBeVisible();
    const box = (await notice.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
    expect(box.x + box.width).toBeLessThanOrEqual(667 - (side === 'right' ? 44 : 0));
    expect(box.y + box.height).toBeLessThanOrEqual(320 - 12);
    if (side === 'left') await page.screenshot({ path: test.info().outputPath('notices.png') });
  });
}
