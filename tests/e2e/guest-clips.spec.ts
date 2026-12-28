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
