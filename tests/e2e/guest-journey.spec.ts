import { fullPatience } from '../../src/core/guests';
import { roomOf } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';
import { atThreshold, cameraSettled, expect, expectThrough, footsteps, resumeWithLooks, savedSlots, seedSave, targetPoint, test, threshold, traceGuest, waitForLane } from './fixtures';

for (const built of [[], ['terrace']]) {
  test(`one guest goes from the lane through payment and away ${built.length ? 'with the terrace' : 'in the starting room'}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const state = createGameState(3);
    Object.assign(state, { day: 8, built, skills: ['D03', 'D04', 'D05'], tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', story: { learned: ['intro', 'larger-hall'], opened: [], hints: false } });
    state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
    state.arrivals = [{ id: 'g8-1', tick: 1100, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: fullPatience('student', 8) }];
    await page.goto('/?renderer=canvas&fps=30');
    await seedSave(page, state);
    await page.reload();
    await resumeWithLooks(page, 1);
    await waitForLane(page);
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    await page.clock.install();
    await page.clock.pauseAt(Date.now() + 100);
    const position = () => page.evaluate(() => window.__bistro!.spritePosition!('g8-1'));
    const tick = await page.evaluate(() => window.__bistro!.state!().tick);
    await page.evaluate(n => window.__bistro!.advanceFrames!(n), Math.max(0, 1076 - tick));
    await page.clock.runFor(100);
    await expect.poll(async () => { await page.clock.runFor(100); return position(); }).not.toBeNull();
    expect((await page.evaluate(() => window.__bistro!.state!())).guests).toHaveLength(0);
    /** Lets the game run until `done`, and pictures the first moment the guest is in the doorway. */
    const walk = async (way: 'in' | 'out', done: () => Promise<boolean>) => {
      let pictured = false;
      for (let i = 0; i < 100 && !await done(); i++) {
        await page.clock.runFor(50);
        const at = await position();
        if (!pictured && at && atThreshold(at)) {
          await page.screenshot({ path: info.outputPath(`doorway-${way}.png`) });
          pictured = true;
        }
      }
      expect(pictured, way).toBe(true);
      // Going out, they first come up to the door's cell; the way out is what comes after it.
      const steps = await footsteps(page);
      expectThrough(way === 'in' ? steps : steps.slice(steps.map(step => step.y < 330).lastIndexOf(true)), way);
    };
    await traceGuest(page, 'g8-1');
    await walk('in', () => page.evaluate(() => window.__bistro!.state!().guests.length > 0));
    const phases = new Set<string>();
    let paid = false;
    for (let turn = 0; turn < 1000; turn++) {
      const game = await page.evaluate(() => window.__bistro!.state!());
      const guest = game.guests.find(g => g.id === 'g8-1');
      if (guest) {
        phases.add(guest.phase);
        expect(await position(), `guest visible in ${guest.phase}`).not.toBeNull();
      }
      if (game.reviews.some(r => r.guestId === 'g8-1')) {
        expect(game.tally.paid).toBe(1);
        if (!paid) {
          // Back to the whole room for the way out: a door off the screen keeps still.
          await page.getByRole('button', { name: 'Огляд' }).tap();
          await traceGuest(page, 'g8-1');
        }
        paid = true;
      }
      if (paid && !guest) break;
      const move = paid ? null : hintOf({ ...game, story: { learned: [], opened: [], hints: true } });
      if (move?.characterId && move.characterId !== game.activeCharacterId) {
        await page.getByRole('button', { name: move.characterId === 'hero-1' ? /^Лев,/ : /^Міра,/ }).tap();
        await page.clock.runFor(500);
      } else if (move?.targetId) {
        for (let i = 0; i < 50 && !await page.evaluate(() => window.__bistro?.camera?.().settled); i++) await page.clock.runFor(100);
        const point = await targetPoint(page, move.targetId);
        await page.touchscreen.tap(point.x, point.y);
        await page.clock.runFor(100);
      }
      await page.evaluate(() => window.__bistro!.advanceFrames!(5));
      await page.clock.runFor(100);
    }
    expect(paid).toBe(true);
    expect([...phases]).toEqual(expect.arrayContaining(['ordering', 'waiting-food', 'eating', 'paying']));
    const door = await position();
    expect(door).not.toBeNull();
    // Out of the door, and then the pause and the reload catch them on the lane.
    await walk('out', async () => (await position())?.y! > threshold.y + 25);
    expect(await position()).not.toBeNull();
    await page.locator('.pause-button').tap();
    const held = await position();
    await page.clock.runFor(500);
    expect(await position()).toEqual(held);
    await expect.poll(async () => (await savedSlots(page)).primary?.state.reviews.some(r => r.guestId === 'g8-1')).toBe(true);
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await page.clock.runFor(300);
    expect(await position()).not.toEqual(held);
    await page.clock.runFor(3100);
    expect(await position()).toBeNull();
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    for (let i = 0; i < 100 && !await page.evaluate(() => window.__bistro?.lane?.()); i++) await page.clock.runFor(100);
    await waitForLane(page);
    expect(await position()).toBeNull();
    const restored = await page.evaluate(() => window.__bistro!.state!());
    expect(restored.tally.paid).toBe(1);
    expect(restored.arrivals).toHaveLength(0);
    expect(restored.guests.find(g => g.id === 'g8-1')).toBeUndefined();
  });
}
