// Saved walks across a reload, at both render caps and in both browsers (TR §3.3, Q11).
import { expect, heroes, savedSlots, targetPoint, test, ticksLeft, watchArrival } from './fixtures';

for (const fps of [60, 30]) {
  test(`${fps} FPS cap: a reload mid-walk restores the committed path and reservation`, async ({ page }) => {
    const tick = () => page.evaluate(() => window.__bistro?.session?.().tick);
    const resume = page.getByRole('button', { name: 'Продовжити' });
    await page.goto(`/?renderer=canvas&fps=${fps}`);
    await page.getByRole('button', { name: 'Грати' }).tap();
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await page.waitForTimeout(250);
    const cashDesk = await targetPoint(page, 'cash-desk');
    // Order late in an autosave interval, so the next autosave holds an early part of the walk.
    await page.waitForFunction(() => {
      const now = window.__bistro!.session!().tick;
      return now % 20 >= 10 && now % 20 <= 13;
    });
    await page.touchscreen.tap(cashDesk.x, cashDesk.y);
    await page.waitForFunction(() => window.__bistro!.heroes!()[0]!.walk);
    const ordered = (await tick())!;

    // After that autosave, and with the hero still walking, let nothing more reach the database.
    const killed = await (await page.waitForFunction((ordered) => {
      const now = window.__bistro!.session!().tick;
      if (now - (now % 20) <= ordered || now % 20 < 3 || now % 20 > 8 || !window.__bistro!.heroes!()[0]!.walk) return false;
      IDBObjectStore.prototype.put = () => { throw new DOMException('Killed', 'AbortError'); };
      return now;
    }, ordered)).jsonValue() as number;
    const committed = killed - (killed % 20);

    await page.reload();
    await expect(resume).toBeVisible();
    const saved = (await savedSlots(page)).primary!.state;
    expect(saved.tick).toBe(committed);
    const walk = saved.characters[0]!.walk!;
    expect(walk.targetId).toBe('cash-desk');
    expect(saved.characters[0]!.cell).not.toEqual({ x: 2, y: 3 });

    await resume.tap();
    await expect.poll(tick).toBe(committed);
    await page.waitForTimeout(500);
    expect(await tick()).toBe(committed);
    expect(await heroes(page)).toEqual(saved.characters);
    // The restored hero is drawn where its saved step had got to.
    const { sprite, foot } = await page.evaluate(() => ({
      sprite: window.__bistro!.spritePosition!('hero-1')!,
      foot: window.__bistro!.heroes!()[0]!.foot,
    }));
    expect(sprite.x).toBeCloseTo(400 + (foot.x - foot.y) * 32, 5);
    expect(sprite.y).toBeCloseTo(105 + (foot.x + foot.y) * 16, 5);
    await test.info().attach(`restored-walk-${fps}`, { body: await page.screenshot(), contentType: 'image/png' });

    const arrival = watchArrival(page);
    await resume.tap();
    // The restored walk still reserves its target against the other hero.
    const second = page.getByRole('button', { name: 'Герой 2, готовий' });
    await second.tap();
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    await page.touchscreen.tap(cashDesk.x, cashDesk.y);
    await expect.poll(() => page.evaluate(() => window.__bistro!.selected)).toBe('cash-desk');
    const claimed = await heroes(page);
    expect(claimed[0]!.walk?.targetId).toBe('cash-desk');
    expect(claimed[1]!.walk).toBeNull();

    const { lastWalking, arrived, cell } = await arrival;
    expect(lastWalking).toBeLessThan(committed + ticksLeft(walk));
    expect(arrived).toBeGreaterThanOrEqual(committed + ticksLeft(walk));
    expect(cell).toEqual(walk.path.at(-1));
    // Arrival released it.
    await page.touchscreen.tap(cashDesk.x, cashDesk.y);
    await expect.poll(async () => (await heroes(page))[1]!.walk?.targetId).toBe('cash-desk');
  });
}
