import { fullPatience } from '../../src/core/guests';
import { roomOf } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { cameraSettled, expect, expectThrough, footsteps, nameSeen, resumeWithLooks, seedSave, test, traceGuest, waitForLane, watchName } from './fixtures';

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
    await watchName(page, 'g8-1');
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await expect.poll(position).not.toEqual(start);
    await expect.poll(() => page.evaluate(() => window.__bistro!.state!().guests.map(g => g.id))).toContain('g8-1');
    expectThrough(await footsteps(page), 'in');
    const read = await nameSeen(page);
    expect(read.frames).toBeGreaterThan(0);
    expect(read.over, 'frames with the guest over the name').toBe(0);
    const arrived = await page.evaluate(() => window.__bistro!.state!());
    expect(arrived.tick).toBeGreaterThanOrEqual(1040);
    expect(arrived.arrivals).toHaveLength(0);
    expect(await position()).not.toBeNull();
  });
}

for (const built of [[], ['terrace']]) {
  for (const board of [false, true]) test(`a refused guest turns away and a reload does not repeat the visit ${built.length ? 'with terrace' : 'in the starting room'} ${board ? 'with board' : 'without board'}`, async ({ page }, info) => {
    const state = createGameState(3);
    Object.assign(state, { day: 8, built, tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', seatingStopped: true, skills: ['D03', 'D04', 'D05'], story: { learned: ['larger-hall'], opened: [], hints: false } });
    state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
    if (board) state.items.push('chalkboard');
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
    await watchName(page, 'g8-1');
    await expect.poll(() => page.evaluate(() => window.__bistro!.state!().arrivals.length)).toBe(0);
    expect((await page.evaluate(() => window.__bistro!.state!())).guests).toHaveLength(0);
    const door = (await position())!;
    expect(door).not.toEqual(lane);
    // The sign belongs to the entrance even when a menu board is owned.
    // Read in one frame, for the guest is on the way back already.
    const { sign, entrance, guest } = await page.evaluate(() => ({ sign: window.__bistro!.doorSignRect!()!, entrance: window.__bistro!.targetRect!('entrance')!, guest: window.__bistro!.targetRect!('g8-1')! }));
    expect(!!(await page.evaluate(() => window.__bistro!.signs!().board))).toBe(board);
    expect(await page.evaluate(() => window.__bistro!.doorSign!())).toBe('Повна посадка');
    expect((await page.evaluate(() => window.__bistro!.marks!())).filter(mark => mark.text.includes('Повна посадка'))).toEqual([]);
    expect(Math.abs((sign.left + sign.right - entrance.left - entrance.right) / 2)).toBeLessThan(100);
    expect(Math.abs(sign.bottom - entrance.top)).toBeLessThan(100);
    expect(sign.left).toBeGreaterThanOrEqual(0);
    expect(sign.right).toBeLessThanOrEqual(844);
    expect(sign.top).toBeGreaterThanOrEqual(0);
    expect(guest).not.toBeNull();
    // The sign is pushed until it touches them, which rounding may count as a millionth of a pixel over.
    const touch = 0.01;
    expect(sign.right <= guest.left + touch || sign.left >= guest.right - touch || sign.bottom <= guest.top + touch || sign.top >= guest.bottom - touch, 'turning guest clear of the full sign').toBe(true);
    for (const box of await page.locator('.toast-story > .story-lines, .hud-buttons button').all()) {
      const { x, y, width, height } = (await box.boundingBox())!;
      expect(sign.right <= x || sign.left >= x + width || sign.bottom <= y || sign.top >= y + height).toBe(true);
    }
    await page.screenshot({ path: info.outputPath('turning.png') });
    const beforePan = await page.evaluate(() => window.__bistro!.camera!());
    await page.mouse.move(400, 260);
    await page.mouse.down();
    await page.mouse.move(430, 270, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const cameraAfterPan = await page.evaluate(() => window.__bistro!.camera!());
    expect([cameraAfterPan.x, cameraAfterPan.y]).not.toEqual([beforePan.x, beforePan.y]);
    const afterPan = await page.evaluate(() => ({ sign: window.__bistro!.doorSignRect!()!, entrance: window.__bistro!.targetRect!('entrance')! }));
    expect(Math.abs((afterPan.sign.left + afterPan.sign.right - afterPan.entrance.left - afterPan.entrance.right) / 2)).toBeLessThan(100);
    expect(Math.abs(afterPan.sign.bottom - afterPan.entrance.top)).toBeLessThan(100);
    for (const box of await page.locator('.toast-story > .story-lines, .hud-buttons button').all()) {
      const { x, y, width, height } = (await box.boundingBox())!;
      expect(afterPan.sign.right <= x || afterPan.sign.left >= x + width || afterPan.sign.bottom <= y || afterPan.sign.top >= y + height).toBe(true);
    }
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
    const read = await nameSeen(page);
    expect(read.frames).toBeGreaterThan(0);
    expect(read.over, 'frames with the turning guest over the name').toBe(0);
    await page.locator('.pause-button').tap();
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await expect.poll(() => page.evaluate(() => window.__bistro?.state?.().arrivals.length)).toBe(0);
    await waitForLane(page);
    expect(await position()).toBeNull();
  });
}

for (const [width, height] of [[667, 320], [844, 390]] as const) {
  for (const hall of [false, true]) for (const terrace of [false, true]) {
    test(`full notice clears table 1 at ${width} in ${hall ? 'large' : 'start'} hall ${terrace ? 'with terrace' : 'without terrace'}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const state = createGameState(3);
      const built = [...hall ? ['larger-hall'] : [], ...terrace ? ['terrace'] : []];
      Object.assign(state, { day: 8, built, tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', seatingStopped: true, skills: ['D03', 'D04', 'D05'], story: { learned: ['larger-hall'], opened: [], hints: false } });
      state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
      state.arrivals = [{ id: 'g8-1', tick: 1040, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: fullPatience('student', 8) }];
      await page.goto('/?renderer=canvas');
      await seedSave(page, state);
      await page.reload();
      await resumeWithLooks(page, 1);
      await page.getByRole('button', { name: 'Огляд' }).tap();
      await cameraSettled(page);
      const { sign, table } = await page.evaluate(() => ({ sign: window.__bistro!.doorSignRect!()!, table: window.__bistro!.targetRect!('table-1')! }));
      expect(sign.right <= table.left + 0.01 || sign.left >= table.right - 0.01 || sign.bottom <= table.top + 0.01 || sign.top >= table.bottom - 0.01).toBe(true);
      await page.screenshot({ path: test.info().outputPath('notice.png') });
    });
  }
}
