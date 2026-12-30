import { cameraSettled, expect, test, playMorning, resumeAfterGap } from './fixtures';

for (const scene of ['base', 'stress']) {
  test(`exports measured ${scene} profile`, async ({ page }) => {
    await page.goto(`/?scene=${scene}&renderer=canvas&fps=30&size=1280x720`);
    await playMorning(page);
    await cameraSettled(page);
    await resumeAfterGap(page);
    await page.getByRole('button', { name: 'Діагностика' }).tap();
    await expect(page.getByText(/Performance ·/)).toContainText(`${scene} · canvas · 1280x720 · 30 FPS`);
    await expect(page.getByText(/Tick: \d+ · phase: morning/)).toBeVisible();
    await page.locator('canvas').tap({ position: { x: 100, y: 100 } });
    await expect.poll(() => page.evaluate(() => window.__bistro?.perf?.().inputLatencyP95Ms)).not.toBeNull();
    const downloadPromise = page.waitForEvent('download');
    const before = await page.evaluate(() => window.__bistro!.session!());
    await page.getByRole('button', { name: 'Export JSON' }).tap();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const data = JSON.parse(Buffer.concat(chunks).toString());
    expect(data).toMatchObject({ scene, renderer: 'canvas', size: '1280x720', cap: 30, tickMs: null, saveMs: null, audioActive: null });
    const after = await page.evaluate(() => window.__bistro!.session!());
    expect(data.phase).toBe(before.phase);
    expect(data.tick).toBeGreaterThanOrEqual(before.tick);
    expect(data.tick).toBeLessThanOrEqual(after.tick);
    expect(data.commit).toBeTruthy();
    expect(data.userAgent).toBeTruthy();
    expect(data.draws).toBeGreaterThan(0);
    expect(data.inputLatencyP95Ms).toBeGreaterThanOrEqual(0);
    expect(data.liveObjects).toBeGreaterThan(0);
    expect(data.textures).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Сховати діагностику' }).tap();
    await expect(page.getByRole('button', { name: 'Export JSON' })).toBeHidden();
  });
}
