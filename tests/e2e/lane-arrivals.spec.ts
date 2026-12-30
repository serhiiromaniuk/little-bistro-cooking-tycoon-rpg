import { fullPatience } from '../../src/core/guests';
import { roomOf } from '../../src/core/room';
import { createGameState } from '../../src/core/state';
import { cameraSettled, expect, resumeWithLooks, seedSave, test, waitForLane } from './fixtures';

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
    await page.waitForTimeout(700);
    await page.screenshot({ path: info.outputPath('approaching.png') });
    await page.locator('.pause-button').tap();
    const held = await position();
    await page.waitForTimeout(500);
    expect(await position()).toEqual(held);
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    await expect.poll(position).not.toEqual(start);
    await expect.poll(() => page.evaluate(() => window.__bistro!.state!().guests.map(g => g.id))).toContain('g8-1');
    const arrived = await page.evaluate(() => window.__bistro!.state!());
    expect(arrived.tick).toBeGreaterThanOrEqual(1040);
    expect(arrived.arrivals).toHaveLength(0);
    expect(await position()).not.toBeNull();
  });
}
