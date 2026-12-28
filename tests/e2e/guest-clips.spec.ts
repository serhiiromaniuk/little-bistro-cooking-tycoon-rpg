import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { createGameState } from '../../src/core/state';
import { wholeRoom } from '../../src/core/room';
import { guestTypes } from '../../src/content/guests';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, seedSave, test } from './fixtures';

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  test(`new guests sit at ${width}×${height}`, async ({ page }, info) => {
    const fresh = createGameState(1);
    fresh.day = 8;
    const state = awaitEggs(fresh, 2);
    state.built = ['larger-hall', 'terrace'];
    for (const id of Object.keys(wholeRoom.guestCells.seats)) state.tableWares[id] = null;
    const third = { ...state.guests[1]!, id: 'g8-3', tableId: 'table-3', cell: { ...wholeRoom.guestCells.seats['table-3']! } };
    state.guests.push(third);
    state.orders.push({ ...state.orders[1]!, id: third.id, guestId: third.id });
    for (const [i, guest] of state.guests.entries()) {
      guest.type = (['gourmet', 'critic', 'taras'] as const)[i]!;
      guest.budgetMinor = guestTypes.find(type => type.id === guest.type)!.budgetMin;
    }
    Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', story: { learned: ['larger-hall'], opened: [], hints: false } });
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    const note = page.getByRole('note').getByRole('button');
    if (await note.isVisible()) await note.tap();
    await cameraSettled(page);
    await expect.poll(() => page.evaluate(ids => ids.map(id => window.__bistro!.spriteClip!(id)), state.guests.map(g => g.id)))
      .toEqual([expect.stringMatching(/^gourmet-\d-sit-front-0[12]$/), expect.stringMatching(/^critic-sit-front-0[12]$/), expect.stringMatching(/^taras-sit-front-0[12]$/)]);
    await page.screenshot({ path: info.outputPath('hall.png') });
  });
}

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  test(`all ten types in one hall at ${width}×${height}`, async ({ page }, info) => {
    // The weather of this seed leaves the terrace open.
    const fresh = createGameState(3);
    fresh.day = 8;
    const state = awaitEggs(fresh, 1);
    state.built = ['larger-hall', 'terrace'];
    const { seats, queue } = wholeRoom.guestCells;
    for (const id of Object.keys(seats)) state.tableWares[id] = null;
    const template = state.guests[0]!;
    // A couple on each side of a table: the bench and both of them are mirrored on the left.
    const seated = ['couple', 'student', 'grandma', 'couple', 'office', 'gourmet', 'freelancer', 'regular'] as const;
    const types = [...seated, 'critic', 'oksana', 'taras'] as const;
    state.guests = types.map((type, i) => {
      const tableId = i < seated.length ? `table-${i + 1}` : null;
      const { budgetMin, patienceSeconds } = guestTypes.find(item => item.id === type)!;
      return { ...template, id: `g8-${i + 1}`, type, budgetMinor: budgetMin, patience: patienceSeconds * 10,
        phase: tableId ? i === 0 ? 'eating' : 'waiting-food' : 'queue', tableId, sinceTick: i === 0 ? 1000 : 0,
        quality: i === 0 ? 80 : null, ware: i === 0 ? 'plate' : null, cell: { ...(tableId ? seats[tableId]! : queue[i - seated.length]!) } };
    });
    state.orders = state.guests.filter(guest => guest.tableId).map(({ id }) => ({ id, guestId: id, dishId: 'fried-eggs', priceMinor: 7000 }));
    state.wares.plate.clean -= 1;
    Object.assign(state, { tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', story: { learned: ['larger-hall'], opened: [], hints: false } });
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    const note = page.getByRole('note').getByRole('button');
    if (await note.isVisible()) await note.tap();
    await cameraSettled(page);
    // Eight looks are held at once, so the last in line may stand in the standing picture.
    await expect.poll(() => page.evaluate(ids => ids.map(id => window.__bistro!.spriteClip!(id)), state.guests.slice(0, 8).map(g => g.id)))
      .toEqual(seated.map((type, i) => expect.stringMatching(`^${type}(-\\d)?-${i === 0 ? 'eat' : 'sit'}-front-0\\d$`)));
    await page.screenshot({ path: info.outputPath('hall.png') });
  });
}
