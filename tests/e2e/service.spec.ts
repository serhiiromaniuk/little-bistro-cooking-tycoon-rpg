// One guest from the real day plan, with both heroes and a reload before payment (Q07, Q11).
import type { Page } from '@playwright/test';
import { expect, heroes, savedSlots, targetPoint, test } from './fixtures';
import { heroRoles } from '../../src/content/heroes';

async function tapTarget(page: Page, id: string) {
  const point = await targetPoint(page, id);
  await page.touchscreen.tap(point.x, point.y);
}

const ticket = (page: Page) => page.locator('.ticket');
const hero = (page: Page, n: 1 | 2) => page.getByRole('button', { name: new RegExp(`^${heroRoles[`hero-${n}`].name},`) });

// A real planned guest orders toast; the other table starts dirty so both cleanup paths are exercised.
test('toast combines manual and passive assembly, then its plate is washed and a table cleared', async ({ page }) => {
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
  initial.wares.plate.clean--;
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати' }).tap();
  await page.getByRole('button', { name: 'Назад' }).tap();
  await seedSave(page, initial);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await hero(page, 2).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.guests[0]?.phase, { timeout: 10_000 }).toBe('ordering');
  await tapTarget(page, 'table-1');
  await expect(ticket(page)).toContainText('Тост із сиром', { timeout: 10_000 });
  await hero(page, 1).tap();
  await tapTarget(page, 'counter');
  const pad = page.locator('.task-pad');
  await expect(pad).toBeVisible();
  while (((await heroes(page))[0]!.task?.progress ?? 210) < 105) {
    await pad.tap();
    await expect.poll(async () => (await heroes(page))[0]!.task?.boostTicks ?? 0, { intervals: [30] }).toBe(0);
  }
  const halfway = (await heroes(page))[0]!.task!;
  expect(halfway.progress).toBeLessThan(210);
  expect(halfway.boosted).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await expect.poll(async () => (await heroes(page))[0]!.task?.mode).toBe('passive');
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.stepsDone, { timeout: 10_000 }).toBe(1);
  const assembled = (await heroes(page))[0]!.carrying!;
  expect(assembled.boosted).toBeGreaterThan(0);
  expect(assembled.boosted).toBeLessThan(assembled.worked);
  await tapTarget(page, 'stove');
  await expect(ticket(page)).toHaveAttribute('aria-label', /Готовий/, { timeout: 20_000 });
  await tapTarget(page, 'stove');
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.stepsDone).toBe(2);
  await tapTarget(page, 'counter');
  await expect(page.locator('.task-pad')).toBeVisible();
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await expect.poll(async () => (await heroes(page))[0]!.carrying?.stepsDone, { timeout: 10_000 }).toBe(3);
  await tapTarget(page, 'pass');
  await expect(ticket(page)).toHaveAttribute('aria-label', /На видачі/, { timeout: 10_000 });
  // The table is not the cook's to serve: nobody moves, and the notice offers the daughter.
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
  await expect.poll(async () => (await heroes(page))[1]!.carrying?.dishId, { timeout: 10_000 }).toBe('toast');
  await tapTarget(page, 'table-1');
  await expect(ticket(page)).toHaveAttribute('aria-label', /Їсть/, { timeout: 10_000 });
  await expect(ticket(page)).toHaveAttribute('aria-label', /Платить/, { timeout: 70_000 });
  await expect.poll(async () => (await savedSlots(page)).primary?.state.guests.find(g => g.id === 'g1-2')?.phase, { timeout: 10_000 }).toBe('paying');
  await page.getByRole('button', { name: 'Пауза' }).tap();
  expect((await savedSlots(page)).primary!.state.cashMinor).toBe(90_000);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(ticket(page)).toHaveAttribute('aria-label', /Платить/);
  await tapTarget(page, 'cash-desk');
  await expect(page.locator('.hud-info')).toContainText('Каса: 955 ₴', { timeout: 10_000 });
  await tapTarget(page, 'cash-desk');
  await expect.poll(async () => (await savedSlots(page)).primary?.state.cashMinor).toBe(95_500);
  await tapTarget(page, 'table-2');
  await expect(page.locator('.task-pad')).toBeVisible();
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await expect.poll(async () => (await heroes(page))[1]!.task, { timeout: 10_000 }).toBeNull();
  await hero(page, 1).tap();
  await tapTarget(page, 'sink');
  await expect(page.locator('.task-pad')).toBeVisible();
  await page.getByRole('button', { name: 'Хай робить сам' }).tap();
  await expect.poll(async () => (await heroes(page))[0]!.task, { timeout: 10_000 }).toBeNull();
  await page.getByRole('button', { name: 'Пауза' }).tap();
  const state = (await savedSlots(page)).primary!.state;
  expect(state.tableWares['table-2']).toBeNull();
  expect(state.wares.plate).toEqual({ clean: 5, dirty: 1 });
  expect(state.cashMinor).toBe(95_500);
  expect(state.batches.find(batch => batch.ingredientId === 'bread')?.count).toBe(5);
  expect(state.batches.find(batch => batch.ingredientId === 'cheese')?.count).toBe(5);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.locator('.hud-info')).toContainText('Каса: 955 ₴');
  expect((await savedSlots(page)).primary!.state.orders).toHaveLength(0);
});

test('dishwasher returns a batch after reload while Лев works elsewhere', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const { createGameState } = await import('../../src/core/state');
  const { seedSave } = await import('./fixtures');
  const { awaitToast } = await import('../unit/waiting');
  const state = awaitToast(createGameState(0));
  state.items.push('dishwasher');
  state.skills.push('F05', 'F14');
  state.wares.plate = { clean: 0, dirty: 6 };
  state.story.hints = false;
  await page.goto('/?renderer=canvas');
  await page.getByRole('button', { name: 'Грати' }).tap();
  await page.getByRole('button', { name: 'Назад' }).tap();
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await tapTarget(page, 'sink');
  await expect(page.getByRole('button', { name: 'Запустити посудомийку' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('dishwasher.png') });
  await page.getByRole('button', { name: 'Запустити посудомийку' }).tap();
  await expect.poll(async () => (await savedSlots(page)).primary?.state.dishwasher?.plate).toBe(6);
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити' }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const tick = await page.evaluate(() => window.__bistro!.session!().tick);
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick), { timeout: 12_000 }).toBeGreaterThan(tick + 60);
  await tapTarget(page, 'counter');
  await expect.poll(async () => (await heroes(page))[0]!.task?.operationId, { timeout: 10_000 }).toBe('assemble');
  await expect.poll(async () => (await savedSlots(page)).primary?.state.wares.plate.clean, { timeout: 20_000 }).toBe(6);
  expect((await heroes(page))[0]!.task?.operationId).toBe('assemble');
});
