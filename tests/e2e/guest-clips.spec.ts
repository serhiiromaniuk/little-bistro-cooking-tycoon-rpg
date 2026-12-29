import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { createGameState } from '../../src/core/state';
import { wholeRoom } from '../../src/core/room';
import { guestTypes } from '../../src/content/guests';
import { mealTicks } from '../../src/core/guests';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, resumeWithLooks, seedSave, test } from './fixtures';
import { readFileSync } from 'node:fs';

test('new guests sit at both phone sizes', async ({ page }, info) => {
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
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, state.guests.length);
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  await expect.poll(() => page.evaluate(ids => ids.map(id => window.__bistro!.spriteClip!(id)), state.guests.map(g => g.id)))
    .toEqual([expect.stringMatching(/^gourmet-\d-sit-front-0[12]$/), expect.stringMatching(/^critic-sit-front-0[12]$/), expect.stringMatching(/^taras-sit-front-0[12]$/)]);
  for (const [width, height] of [[844, 390], [667, 320]] as const) {
    await page.setViewportSize({ width, height });
    // The room is framed anew on a frame after the change.
    await page.waitForTimeout(300);
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`hall-${width}.png`) });
  }
});

/** All ten guest types at once: a couple on each side of a table, the first of them eating, and three in line. */
function tenTypes() {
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
  return state;
}

test('all ten types in one hall at both phone sizes', async ({ page }, info) => {
  const state = tenTypes();
  const seated = state.guests.filter(guest => guest.tableId).map(guest => guest.type);
  expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, 6);
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  // The first six sit in their own clips. The other two stand beside their chairs.
  await expect.poll(() => page.evaluate(ids => ids.map(id => window.__bistro!.spriteClip!(id)), state.guests.slice(0, 8).map(g => g.id)))
    .toEqual(seated.map((type, i) => i >= 6 ? `standing-${type}-front` : expect.stringMatching(`^${type}(-\\d)?-${i === 0 ? 'eat' : 'sit'}-front-0\\d$`)));
  for (const [width, height] of [[844, 390], [667, 320]] as const) {
    await page.setViewportSize({ width, height });
    // The room is framed anew on a frame after the change.
    await page.waitForTimeout(300);
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`all-types-${width}.png`) });
  }
});

test('the couples on both sides carry their plates back in their hands', async ({ page }, info) => {
  test.setTimeout(90_000);
  const state = tenTypes();
  // Both couples are all but done: the one right of its table and the one left of it, mirrored.
  const pairs = state.guests.filter(guest => guest.type === 'couple');
  for (const pair of pairs) Object.assign(pair, { phase: 'eating', quality: 80, ware: 'plate', sinceTick: state.tick - mealTicks('couple') + 30 });
  state.wares.plate.clean -= 1;
  expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, 6);
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.tap();
  const returned = () => page.evaluate(() => Object.keys(window.__bistro!.ware!().shown).filter(key => key.startsWith('return-')));
  const seen = new Set<string>();
  // They get up one after the other, as the desk has room for them.
  for (let i = 0; i < 600 && seen.size < pairs.length; i++) {
    for (const key of await returned()) {
      const id = key.slice('return-'.length);
      if (seen.has(id)) continue;
      seen.add(id);
      const drawn = await page.evaluate(id => ({
        clip: window.__bistro!.spriteClip!(id),
        person: window.__bistro!.spritePosition!(id),
        plate: window.__bistro!.decorProp!(`return-${id}`),
      }), id);
      expect(drawn.clip).toMatch(/^couple-\d-walk-(front|back)-0\d$/);
      const sheet = JSON.parse(readFileSync(new URL(`../../src/scene/art/${drawn.clip!.slice(0, 8)}.json`, import.meta.url), 'utf8')) as
        { frames: Record<string, { hand?: number[]; foot: number[] }> };
      const frame = sheet.frames[drawn.clip!];
      expect(frame).toBeDefined();
      const { hand, foot } = frame!;
      expect(hand).toBeDefined();
      expect(Math.abs(drawn.plate!.x - drawn.person!.x)).toBeCloseTo(Math.abs(hand![0]! - foot[0]!) / 3, 5);
      expect(drawn.plate!.y - drawn.person!.y).toBeCloseTo((hand![1]! - foot[1]!) / 3, 5);
      await cameraSettled(page);
      await page.screenshot({ path: info.outputPath(`returning-${id}.png`) });
    }
    await page.evaluate(() => window.__bistro!.advanceFrames!(2));
  }
  expect([...seen].sort()).toEqual(pairs.map(pair => pair.id).sort());
});
