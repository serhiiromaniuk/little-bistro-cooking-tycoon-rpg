import { fullPatience } from '../../src/core/guests';
import { roomOf } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { atThreshold, cameraSettled, expect, expectThrough, footsteps, resumeWithLooks, seedSave, test, traceGuest, waitForLane } from './fixtures';

for (const built of [[], ['terrace']]) {
  test(`a scheduled guest approaches the door and pauses with ${built.length ? 'the terrace' : 'the starting room'}`, async ({ page }, info) => {
    const state = createGameState(3);
    state.day = 8;
    state.built = built;
    state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
    Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', story: { learned: ['larger-hall'], opened: [], hints: false } });
    state.arrivals = [{ id: 'g8-1', tick: 1040, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: fullPatience('student', 8) }];
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await resumeWithLooks(page, 1);
    await waitForLane(page);
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    const position = () => page.evaluate(() => window.__bistro!.spritePosition!('g8-1'));
    await expect.poll(position).not.toBeNull();
    const start = (await position())!;
    expect((await page.evaluate(() => window.__bistro!.state!())).guests).toHaveLength(0);
    await page.locator('.pause-button').tap();
    const held = await position();
    await page.waitForTimeout(500);
    expect(await position()).toEqual(held);
    // Reloaded on the way, they are on the lane again, short of the door.
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await waitForLane(page);
    await traceGuest(page, 'g8-1');
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await expect.poll(position).not.toEqual(start);
    await expect.poll(() => page.evaluate(() => window.__bistro!.state!().guests.map(g => g.id))).toContain('g8-1');
    expectThrough(await footsteps(page), 'in');
    const arrived = await page.evaluate(() => window.__bistro!.state!());
    expect(arrived.tick).toBeGreaterThanOrEqual(1040);
    expect(arrived.arrivals).toHaveLength(0);
    expect(await position()).not.toBeNull();
  });
}

for (const built of [[], ['terrace']]) {
  test(`a refused guest turns away and a reload does not repeat the visit ${built.length ? 'with terrace' : 'in the starting room'}`, async ({ page }, info) => {
    const state = createGameState(3);
    Object.assign(state, { day: 8, built, tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', seatingStopped: true, skills: ['D03', 'D04', 'D05'], story: { learned: ['larger-hall'], opened: [], hints: false } });
    state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
    state.arrivals = [{ id: 'g8-1', tick: 1040, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: fullPatience('student', 8) }];
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await resumeWithLooks(page, 1);
    await waitForLane(page);
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    const position = () => page.evaluate(() => window.__bistro!.spritePosition!('g8-1'));
    await expect.poll(position).not.toBeNull();
    const lane = (await position())!;
    await traceGuest(page, 'g8-1');
    await expect.poll(() => page.evaluate(() => window.__bistro!.state!().arrivals.length)).toBe(0);
    expect((await page.evaluate(() => window.__bistro!.state!())).guests).toHaveLength(0);
    const door = (await position())!;
    expect(door).not.toEqual(lane);
    // The sign over the board is whole on the screen and off the heroes' talk.
    const sign = (await page.evaluate(() => window.__bistro!.doorSignRect!()))!;
    expect(sign.left).toBeGreaterThanOrEqual(0);
    expect(sign.right).toBeLessThanOrEqual(844);
    expect(sign.top).toBeGreaterThanOrEqual(0);
    for (const box of await page.locator('.toast-story > .story-lines, .hud-buttons button').all()) {
      const { x, y, width, height } = (await box.boundingBox())!;
      expect(sign.right <= x || sign.left >= x + width || sign.bottom <= y || sign.top >= y + height).toBe(true);
    }
    await page.screenshot({ path: info.outputPath('turning.png') });
    await page.locator('.pause-button').tap();
    const held = await position();
    await page.waitForTimeout(500);
    expect(await position()).toEqual(held);
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await expect.poll(position).toBeNull();
    // One visit: up to where they turn at the door's cell, and back.
    const steps = await footsteps(page), turn = steps.map(step => step.y).indexOf(Math.min(...steps.map(step => step.y)));
    expectThrough(steps.slice(0, turn + 1), 'in');
    expectThrough(steps.slice(turn), 'out');
    await page.locator('.pause-button').tap();
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await expect.poll(() => page.evaluate(() => window.__bistro?.state?.().arrivals.length)).toBe(0);
    await waitForLane(page);
    expect(await position()).toBeNull();
  });
}

for (const built of [[], ['terrace']]) {
  test(`a payer walks from the door back down the lane ${built.length ? 'with terrace' : 'in the starting room'}`, async ({ page }, info) => {
    const { awaitEggs } = await import('../unit/waiting');
    const state = awaitEggs(createGameState(3));
    Object.assign(state, { day: 8, built, tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', arrivals: [], story: { learned: ['larger-hall'], opened: [], hints: false } });
    state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
    const guest = state.guests[0]!;
    guest.id = 'g8-1';
    Object.assign(state.orders[0]!, { id: guest.id, guestId: guest.id });
    Object.assign(guest, { phase: 'paying', tableId: null, quality: 90, cell: { ...roomOf(state).layout.guestCells.desk }, path: [], ware: null });
    state.characters[1]!.cell = { ...roomOf(state).layout.guestCells.deskNext[0]! };
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await resumeWithLooks(page, 1);
    await waitForLane(page);
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    await traceGuest(page, guest.id);
    const till = await page.evaluate(() => window.__bistro!.targetPoint!('cash-desk'));
    await page.touchscreen.tap(till!.x, till!.y);
    await expect.poll(() => page.evaluate(id => window.__bistro!.state!().reviews.some(r => r.guestId === id), guest.id)).toBe(true);
    await expect.poll(() => page.evaluate(id => window.__bistro!.state!().guests.some(g => g.id === id), guest.id), { intervals: [30] }).toBe(false);
    const position = () => page.evaluate(id => window.__bistro!.spritePosition!(id), guest.id);
    const door = await position();
    expect(door).not.toBeNull();
    await page.screenshot({ path: info.outputPath('payer.png') });
    await page.locator('.pause-button').tap();
    const held = await position();
    expect(held).not.toBeNull();
    await page.waitForTimeout(400);
    expect(await position()).toEqual(held);
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await expect.poll(position).not.toEqual(door);
    await expect.poll(position).toBeNull();
    const steps = await footsteps(page);
    expect(steps.some(atThreshold)).toBe(true);
    // From the till they go up to the door's cell first; the way out is what comes after it.
    expectThrough(steps.slice(steps.map(step => step.y < 330).lastIndexOf(true)), 'out');
  });
}
