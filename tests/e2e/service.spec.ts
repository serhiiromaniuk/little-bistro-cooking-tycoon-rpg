// One guest from the real day plan, with both heroes and a reload before payment (Q07, Q11).
import type { Page } from '@playwright/test';
import { collect, advanceUntil, expect, heroes, savedSlots, targetPoint, test, playMorning } from './fixtures';
import { heroRoles } from '../../src/content/heroes';

async function tapTarget(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

const ticket = (page: Page) => page.locator('.ticket');
const hero = (page: Page, n: 1 | 2) => page.getByRole('button', { name: new RegExp(`^${heroRoles[`hero-${n}`].name},`) });

// A real planned guest orders toast; the other table starts dirty so both cleanup paths are exercised.
test('the dishwasher runs during toast assembly, then the plate is washed and a table cleared', async ({ page }) => {
  test.setTimeout(150_000);
  const { createGameState } = await import('../../src/core/state');
  const { createPauseController } = await import('../../src/core/pause');
  const { step } = await import('../../src/core/clock');
  const { chooseDish } = await import('../../src/core/recipes');
  const { dispatch } = await import('../../src/core/commands');
  const { seedSave } = await import('./fixtures');
  // Find a deterministic real plan whose second guest returns a plate and chooses toast, and let that
  // guest come first: the first one of a game is scripted to ask for tea.
  let initial = createGameState(0);
  for (let seed = 0; ; seed++) {
    const probe = createGameState(seed);
    probe.tick = 599;
    const pause = createPauseController();
    dispatch(probe, pause, { type: 'OPEN_BISTRO' });
    probe.arrivals = [{ ...probe.arrivals[1]!, tick: 619 }];
    const opened = structuredClone(probe);
    while (probe.guests[0]?.phase !== 'ordering') step(probe, pause);
    const guest = probe.guests[0]!;
    if (guest.returnsDishes && chooseDish(structuredClone(probe), guest)?.id === 'toast') {
      initial = opened;
      break;
    }
  }
  initial.tableWares['table-2'] = 'plate';
  initial.items.push('dishwasher');
  initial.skills.push('F05', 'F14');
  // One clean plate for the toast; the other dirty one is on table 2.
  initial.wares.plate = { clean: 1, dirty: 4 };
  initial.wares.cup = { clean: 1, dirty: 1 };
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await page.getByRole('button', { name: 'Назад' }).tap();
  await seedSave(page, initial);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await hero(page, 2).tap();
  await advanceUntil(page, async () => (await savedSlots(page)).primary?.state.guests[0]?.phase).toBe('ordering');
  await expect.poll(async () => (await savedSlots(page)).primary?.state.guests[0]?.phase, { timeout: 10_000 }).toBe('ordering');
  await tapTarget(page, 'table-1');
  await advanceUntil(page, () => ticket(page).filter({ hasText: 'Тост із сиром' }).count()).toBe(1);
  await expect(ticket(page)).toContainText('Тост із сиром', { timeout: 10_000 });
  await hero(page, 1).tap();
  await tapTarget(page, 'sink');
  const dishwasher = page.getByRole('button', { name: 'Запустити посудомийку' });
  await advanceUntil(page, () => dishwasher.isVisible()).toBe(true);
  await expect(dishwasher).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('dishwasher.png') });
  await dishwasher.tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.dishwasher).toMatchObject({ plate: 4, cup: 1 });
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await collect(page);
  await tapTarget(page, 'counter');
  const pad = page.locator('.task-pad');
  await expect(pad).toBeVisible();
  expect((await heroes(page))[0]!.task?.operationId).toBe('assemble');
  while (((await heroes(page))[0]!.task?.progress ?? 180) < 90) {
    await pad.tap();
    await page.evaluate((count) => window.__bistro!.advanceFrames!(count), (await heroes(page))[0]!.task?.boostTicks ?? 0);
    await expect.poll(async () => (await heroes(page))[0]!.task?.boostTicks ?? 0, { intervals: [30] }).toBe(0);
  }
  const halfway = (await heroes(page))[0]!.task!;
  expect(halfway.progress).toBeLessThan(180);
  expect(halfway.boosted).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await expect.poll(async () => (await heroes(page))[0]!.task?.mode).toBe('passive');
  await advanceUntil(page, async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(2);
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.stepsDone, { timeout: 10_000 }).toBe(2);
  const assembled = (await heroes(page))[0]!.carrying!;
  expect(assembled.boosted).toBeGreaterThan(0);
  expect(assembled.boosted).toBeLessThan(assembled.worked);
  await tapTarget(page, 'stove');
  // The machine has washed meanwhile and holds its clean load until somebody stacks it.
  await advanceUntil(page, async () => (await savedSlots(page)).primary?.state.dishwasher?.remaining).toBe(0);
  expect((await savedSlots(page)).primary!.state.wares.plate.clean).toBe(1);
  await advanceUntil(page, () => ticket(page).and(page.getByLabel(/Готовий/)).count()).toBe(1);
  await expect(ticket(page)).toHaveAttribute('aria-label', /Готовий/, { timeout: 20_000 });
  await tapTarget(page, 'stove');
  await advanceUntil(page, async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(3);
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(3);
  await tapTarget(page, 'counter');
  await advanceUntil(page, () => page.locator('.task-pad').isVisible()).toBe(true);
  await expect(page.locator('.task-pad')).toBeVisible();
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await advanceUntil(page, async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(4);
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.stepsDone, { timeout: 10_000 }).toBe(4);
  await tapTarget(page, 'pass');
  await advanceUntil(page, () => ticket(page).and(page.getByLabel(/На видачі/)).count()).toBe(1);
  await expect(ticket(page)).toHaveAttribute('aria-label', /На видачі/, { timeout: 10_000 });
  // The table is not the cook's to serve: nobody moves, and the notice offers the daughter.
  await advanceUntil(page, async () => (await heroes(page))[0]!.walk).toBeNull();
  await expect.poll(async () => (await heroes(page))[0]!.walk).toBeNull();
  const standing = await heroes(page);
  await tapTarget(page, 'table-1');
  const prompt = page.locator('.switch-prompt');
  await expect(prompt).toContainText('Це робота Міри');
  expect(await heroes(page)).toEqual(standing);
  await page.screenshot({ path: test.info().outputPath('other-hero.png') });
  await prompt.getByRole('button', { name: 'Перемкнути' }).tap();
  await expect(hero(page, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(prompt).toHaveCount(0);
  await tapTarget(page, 'pass');
  await advanceUntil(page, async () => (await heroes(page))[1]!.carrying?.dishId).toBe('toast');
  await expect.poll(async () => (await heroes(page))[1]!.carrying?.dishId, { timeout: 10_000 }).toBe('toast');
  await tapTarget(page, 'table-1');
  await advanceUntil(page, () => ticket(page).and(page.getByLabel(/Їсть/)).count()).toBe(1);
  await expect(ticket(page)).toHaveAttribute('aria-label', /Їсть/, { timeout: 10_000 });
  // Meal length is covered at the tick boundaries in guests.test.ts.
  await page.evaluate(() => window.__bistro!.advanceFrames!(400));
  await expect(ticket(page)).toHaveAttribute('aria-label', /Платить/, { timeout: 10_000 });
  await expect.poll(async () => (await savedSlots(page)).primary?.state.guests.find(g => g.id === 'g1-2')?.phase, { timeout: 10_000 }).toBe('paying');
  await page.getByRole('button', { name: 'Пауза' }).tap();
  expect((await savedSlots(page)).primary!.state.cashMinor).toBe(90_000);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(ticket(page)).toHaveAttribute('aria-label', /Платить/);
  await tapTarget(page, 'cash-desk');
  await advanceUntil(page, () => page.locator('.hud-info').filter({ hasText: 'Каса: 955 ₴' }).count()).toBe(1);
  await expect(page.locator('.hud-info')).toContainText('Каса: 955 ₴', { timeout: 10_000 });
  await tapTarget(page, 'cash-desk');
  await advanceUntil(page, async () => (await savedSlots(page)).primary?.state.cashMinor).toBe(95_500);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.cashMinor).toBe(95_500);
  await tapTarget(page, 'table-2');
  await advanceUntil(page, () => page.locator('.task-pad').isVisible()).toBe(true);
  await expect(page.locator('.task-pad')).toBeVisible();
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await advanceUntil(page, async () => (await heroes(page))[1]!.task).toBeNull();
  await expect.poll(async () => (await heroes(page))[1]!.task, { timeout: 10_000 }).toBeNull();
  await hero(page, 1).tap();
  // The clean load comes out first, then the two plates off the rack are washed.
  await tapTarget(page, 'sink');
  await advanceUntil(page, async () => (await savedSlots(page)).primary?.state.dishwasher).toBeNull();
  await advanceUntil(page, async () => (await heroes(page))[0]!.task).toBeNull();
  await tapTarget(page, 'rack');
  await advanceUntil(page, () => page.locator('.task-pad').isVisible()).toBe(true);
  await expect(page.locator('.task-pad')).toBeVisible();
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await advanceUntil(page, async () => (await heroes(page))[0]!.task).toBeNull();
  await expect.poll(async () => (await heroes(page))[0]!.task, { timeout: 10_000 }).toBeNull();
  await page.getByRole('button', { name: 'Пауза' }).tap();
  const state = (await savedSlots(page)).primary!.state;
  expect(state.tableWares['table-2']).toBeNull();
  expect(state.wares.plate).toEqual({ clean: 6, dirty: 0 });
  expect(state.rack).toEqual({ plate: 0, cup: 0 });
  expect(state.wares.cup).toEqual({ clean: 2, dirty: 0 });
  expect(state.cashMinor).toBe(95_500);
  expect(state.batches.find(batch => batch.ingredientId === 'bread')?.count).toBe(5);
  expect(state.batches.find(batch => batch.ingredientId === 'cheese')?.count).toBe(5);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.locator('.hud-info')).toContainText('Каса: 955 ₴');
  expect((await savedSlots(page)).primary!.state.orders).toHaveLength(0);
});

test('the daughter clears a table, then writes the board she lined up, across a reload', async ({ page }) => {
  const { createGameState } = await import('../../src/core/state');
  const { seedSave } = await import('./fixtures');
  const initial = createGameState(0);
  initial.activeCharacterId = 'hero-2';
  initial.skills.push('D03', 'D11');
  initial.items.push('chalkboard');
  initial.tableWares['table-1'] = 'plate';
  initial.wares.plate = { clean: 5, dirty: 0 };
  // With an empty larder, a written board stops every dish on the menu.
  initial.batches = [];
  await page.goto('/?renderer=canvas');
  await playMorning(page);
  await page.getByRole('button', { name: 'Назад' }).tap();
  await seedSave(page, initial);
  await page.reload();
  const resume = async () => {
    await page.getByRole('button', { name: 'Продовжити' }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  };
  await resume();
  await tapTarget(page, 'table-1');
  const followUp = page.getByRole('button', { name: 'Потім: оновити дошку' });
  await followUp.tap();
  const queued = page.getByRole('button', { name: 'Прибрати з черги: оновити дошку' });
  await expect(queued).toBeVisible();
  await expect(followUp).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('queue.png') });
  await hero(page, 1).tap();
  await expect(queued).toHaveCount(0);
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.characters[1]?.queued).toEqual({ operationId: 'board', targetId: 'entrance' });
  await page.reload();
  await resume();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.stopList.length, { timeout: 25_000 }).toBeGreaterThan(0);
  const daughter = (await heroes(page))[1]!;
  expect(daughter.task).toBeNull();
  expect(daughter).not.toHaveProperty('queued');
  const state = (await savedSlots(page)).primary!.state;
  expect(state.characters[1]).not.toHaveProperty('queued');
  expect(state.tableWares['table-1']).toBeNull();
  expect(state.wares.plate).toEqual({ clean: 5, dirty: 0 });
  expect(state.rack).toEqual({ plate: 1, cup: 0 });
});
