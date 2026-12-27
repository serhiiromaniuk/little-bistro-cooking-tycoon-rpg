// RL (c): guests sit at their own tables, eat, smile and take their ware back.
import type { Page } from '@playwright/test';
import { advanceUntil, cameraSettled, expect, seedSave, test } from './fixtures';
import { strips } from '../../src/content/comics';
import { guestTypes } from '../../src/content/guests';
import { lookOf } from '../../src/content/looks';
import { explanations, lessons, scenes } from '../../src/content/story';
import { fullPatience, mealTicks, type Guest } from '../../src/core/guests';
import { roomOf } from '../../src/core/room';
import { createGameState, type GameState } from '../../src/core/state';
import { project, view } from '../../src/scene/iso';
import { seats } from '../../src/scene/seats';

const seenStory = () => ({ learned: [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id), opened: [], hints: false });

function hall(built: GameState['built']): GameState {
  const state = createGameState(1);
  Object.assign(state, { day: 9, tick: 1000, phase: 'service', phaseStartTick: 1000, activeCharacterId: 'hero-2', built, arrivals: [], story: seenStory() });
  for (const id of Object.keys(roomOf(state).layout.guestCells.seats)) state.tableWares[id] = null;
  return state;
}

/** Someone at this table; a guest with a dish has its ware. */
function seat(state: GameState, tableId: string, type: Guest['type'], phase: Guest['phase'], dishId = 'fried-eggs'): Guest {
  const id = `g${state.day}-${state.guests.length + 1}`;
  const eating = phase === 'eating';
  const guest: Guest = { id, tick: 0, type, budgetMinor: guestTypes.find(({ id }) => id === type)!.budgetMax, returnsDishes: true, substituted: false, greeted: phase !== 'ordering', warned: false, patience: fullPatience(type, state.day),
    phase, sinceTick: eating ? state.tick : 0, quality: eating ? 100 : null, ware: eating ? 'plate' : null, tableId, cell: { ...roomOf(state).layout.guestCells.seats[tableId]! }, path: [], stepTicks: 0 };
  state.guests.push(guest);
  if (phase !== 'ordering') state.orders.push({ id, guestId: id, dishId, priceMinor: 7000 });
  if (eating) state.wares.plate.clean--;
  return guest;
}

async function open(page: Page, state: GameState) {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

const clip = (page: Page, id: string) => page.evaluate(id => window.__bistro?.spriteClip?.(id) ?? null, id);

test('a guest eats, stops in a pause, holds the bite in reduced motion and carries the plate to the hatch', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const state = hall([]);
  const { id } = seat(state, 'table-1', 'student', 'eating');
  const look = lookOf('student', id);
  await open(page, state);
  await page.waitForFunction(([id, look]) => window.__bistro!.spriteClip?.(id!)?.startsWith(`${look}-eat-`), [id, look]);
  const seen = await page.evaluate(id => new Promise<string[]>(resolve => {
    const frames = new Set<string>();
    const look = () => {
      frames.add(window.__bistro!.spriteClip!(id)!);
      if (frames.size < 4) requestAnimationFrame(look);
      else resolve([...frames]);
    };
    look();
  }), id);
  expect(seen.sort()).toEqual([1, 2, 3, 4].map(n => `${look}-eat-front-0${n}`));
  const spot = project(seats.get('table-1')!.chair, view);
  expect(await page.evaluate(id => window.__bistro!.spritePosition!(id), id)).toEqual(spot);

  await page.getByRole('button', { name: 'Пауза' }).tap();
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  await expect(dialog).toBeVisible();
  const held = await clip(page, id);
  await page.waitForTimeout(700);
  expect(await clip(page, id)).toBe(held);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await dialog.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => clip(page, id)).toBe(`${look}-eat-front-01`);
  const { tick } = await page.evaluate(() => window.__bistro!.session!());
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(tick + 7);
  expect(await clip(page, id)).toBe(`${look}-eat-front-01`);

  await page.evaluate(ticks => window.__bistro!.advanceFrames!(ticks), state.tick + mealTicks('student') - tick - 12);
  await page.waitForFunction(id => window.__bistro!.decorProp!(`return-${id}`)?.frame === 'dirty-plate', id);
  expect(await clip(page, id)).toMatch(new RegExp(`^${look}-walk-(front|back)-01$`));
  await page.screenshot({ path: info.outputPath('returning.png') });
  await advanceUntil(page, () => page.evaluate(id => window.__bistro!.decorProp!(`return-${id}`), id)).toBeNull();
  await advanceUntil(page, () => clip(page, id)).toBe(look);
});

test('a guest smiles on the chair when Mira takes the order', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = hall([]);
  const { id } = seat(state, 'table-1', 'grandma', 'ordering');
  state.characters[1]!.cell = { x: 7, y: 3 };
  await open(page, state);
  await expect.poll(() => clip(page, id)).toBe(`${lookOf('grandma', id)}-sit-front-01`);
  const at = await page.evaluate(() => window.__bistro!.targetPoint!('table-1'));
  await page.touchscreen.tap(at!.x, at!.y);
  await expect.poll(() => clip(page, id), { intervals: [50] }).toBe(`${lookOf('grandma', id)}-pleased-front-01`);
});

for (const [width, height] of [[844, 390], [667, 320]] as const) {
  test(`everyone in the full larger hall sits at their own table at ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const state = hall(['larger-hall', 'terrace']);
    const phases = ['eating', 'waiting-food', 'ordering', 'eating', 'eating', 'waiting-food', 'ordering', 'eating'] as const;
    const guests = phases.map((phase, i) => seat(state, `table-${i + 1}`, i % 2 ? 'grandma' : 'student', phase, ['fried-eggs', 'soup', 'salad'][i % 3]));
    await open(page, state);
    await expect.poll(async () => (await Promise.all(guests.map(({ id }) => clip(page, id)))).filter(frame => !/^(student|grandma)-[1-4]-(sit|eat)-/.test(frame ?? ''))).toEqual([]);
    for (const { id, tableId } of guests) {
      expect(await page.evaluate(id => window.__bistro!.spritePosition!(id), id)).toEqual(project(seats.get(tableId!)!.chair, view));
    }
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`hall-${width}.png`) });
    await page.getByRole('button', { name: 'Огляд' }).tap();
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`overview-${width}.png`) });
  });
}
