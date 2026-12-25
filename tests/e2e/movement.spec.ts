// Saved walks across a reload, at both render caps and in both browsers (TR §3.3, Q11).
import { expect, heroes, prepareDiningWalk, savedSlots, targetPoint, test, ticksLeft, watchArrival } from './fixtures';

for (const fps of [60, 30]) {
  test(`${fps} FPS cap: a reload mid-walk restores the committed path and reservation`, async ({ page }) => {
    const tick = () => page.evaluate(() => window.__bistro?.session?.().tick);
    const resume = page.getByRole('button', { name: 'Продовжити' });
    await page.goto(`/?renderer=canvas&fps=${fps}`);
    await page.getByRole('button', { name: 'Грати' }).tap();
    const { pass } = await prepareDiningWalk(page);
    // Order late in an autosave interval, so the next autosave holds an early part of the walk.
    await page.waitForFunction(() => {
      const now = window.__bistro!.session!().tick;
      return now % 20 >= 14 && now % 20 <= 16;
    });
    await page.touchscreen.tap(pass.x, pass.y);
    await page.waitForFunction(() => window.__bistro!.heroes!()[1]!.walk);
    const ordered = (await tick())!;

    // After that autosave, and with the hero still walking, let nothing more reach the database.
    const killed = await (await page.waitForFunction((ordered) => {
      const now = window.__bistro!.session!().tick;
      if (now - (now % 20) <= ordered || now % 20 < 3 || now % 20 > 8 || !window.__bistro!.heroes!()[1]!.walk) return false;
      IDBObjectStore.prototype.put = () => { throw new DOMException('Killed', 'AbortError'); };
      return now;
    }, ordered)).jsonValue() as number;
    const committed = killed - (killed % 20);

    await page.reload();
    await expect(resume).toBeVisible();
    const saved = (await savedSlots(page)).primary!.state;
    expect(saved.tick).toBe(committed);
    const walk = saved.characters[1]!.walk!;
    expect(walk.targetId).toBe('pass');
    expect(saved.characters[1]!.cell).not.toEqual({ x: 10, y: 5 });

    await resume.tap();
    await expect.poll(tick).toBe(committed);
    await page.waitForTimeout(500);
    expect(await tick()).toBe(committed);
    expect(await heroes(page)).toEqual(saved.characters);
    // The restored hero is drawn where its saved step had got to.
    const { sprite, foot } = await page.evaluate(() => ({
      sprite: window.__bistro!.spritePosition!('hero-2')!,
      foot: window.__bistro!.heroes!()[1]!.foot,
    }));
    expect(sprite.x).toBeCloseTo(400 + (foot.x - foot.y) * 32, 5);
    expect(sprite.y).toBeCloseTo(105 + (foot.x + foot.y) * 16, 5);
    await test.info().attach(`restored-walk-${fps}`, { body: await page.screenshot(), contentType: 'image/png' });

    const arrival = watchArrival(page, 1);
    await resume.tap();
    // The restored walk still reserves the shared pass against the hero on its other side.
    const first = page.getByRole('button', { name: 'Герой 1, готовий' });
    await first.tap();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    const kitchenSide = await targetPoint(page, 'pass');
    await page.touchscreen.tap(kitchenSide.x, kitchenSide.y);
    await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe('pass');
    const claimed = await heroes(page);
    expect(claimed[1]!.walk?.targetId).toBe('pass');
    expect(claimed[0]!.walk).toBeNull();

    const { lastWalking, arrived, cell } = await arrival;
    expect(lastWalking).toBeLessThan(committed + ticksLeft(walk));
    expect(arrived).toBeGreaterThanOrEqual(committed + ticksLeft(walk));
    expect(cell).toEqual(walk.path.at(-1));
    // Arrival released it.
    await page.touchscreen.tap(kitchenSide.x, kitchenSide.y);
    await expect.poll(async () => (await heroes(page))[0]!.walk?.targetId).toBe('pass');
  });
}
