import type { Page } from '@playwright/test';
import { expect, savedSlots, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitEggs, takeWares } from '../unit/waiting';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { consumeIngredients } from '../../src/core/stock';
import { findDish } from '../../src/content/dishes';
import { post } from '../../src/core/ledger';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const counts = (page: Page) => page.evaluate(() => ({ ...window.__bistro!.loopCounts!(), ...window.__bistro!.perf!() }));

async function held(page: Page) {
  const before = await counts(page);
  const tick = (await page.evaluate(() => window.__bistro!.session!())).tick;
  await page.waitForTimeout(250);
  const after = await counts(page);
  expect(after.draws).toBe(before.draws);
  expect(after.callbacks).toBe(before.callbacks);
  expect((await page.evaluate(() => window.__bistro!.session!())).tick).toBe(tick);
  return after;
}

async function doubleTap(page: Page, name: string) {
  await button(page, name).scrollIntoViewIfNeeded();
  const box = (await button(page, name).boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
}

async function resumeSaved(page: Page) {
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

// Drive the real frame driver, yielding at each critical phase commit. This avoids waiting for
// ten real days while preserving the actual scene and its display list across every transition.
async function finishDay(page: Page) {
  for (const phase of ['service', 'closing', 'evening'] as const) {
    await page.evaluate(() => window.__bistro!.advanceFrames!(8000));
    await expect.poll(async () => (await savedSlots(page)).primary?.state.phase, { timeout: 15000 }).toBe(phase);
  }
  await expect(page.getByRole('heading', { name: /Вечір/ })).toBeVisible();
}

test('closing, durable report and night, and repeated strategy transitions', async ({ page }) => {
  test.setTimeout(180_000);
  const state = awaitEggs(createGameState(0));
  Object.assign(state, { tick: 6590, phase: 'service', phaseStartTick: 600 });
  Object.assign(state.guests[0]!, { phase: 'eating', sinceTick: 6590, quality: 80, ware: 'plate' });
  takeWares(state);
  const cost = consumeIngredients(state.batches, findDish('fried-eggs')!.ingredients)!;
  post(state, 'cogs', cost, 'g1-1');
  state.tally = { arrived: 1, paid: 0, lost: {}, served: { 'fried-eggs': 1 } };
  expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeSaved(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().phase)).toBe('closing');
  expect((await savedSlots(page)).primary!.state.guests[0]!.phase).toBe('eating');
  // The guest finishes eating; at closing's deadline the unpaid meal is paid once.
  await page.evaluate(() => window.__bistro!.advanceFrames!(700));
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  let saved = (await savedSlots(page)).primary!.state;
  expect(saved).toMatchObject({ phase: 'evening', cashMinor: 87000, tally: { arrived: 1, paid: 1 } });
  expect(saved.ledger.entries.filter(e => e.kind === 'sale')).toHaveLength(1);
  expect(saved.ledger.entries.filter(e => e.kind === 'upkeep')).toHaveLength(1);
  await held(page);
  await page.screenshot({ path: test.info().outputPath('day-report.png') });
  await page.reload();
  await resumeSaved(page);
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  expect((await savedSlots(page)).primary!.state.cashMinor).toBe(87000);
  await doubleTap(page, 'До ночі');
  await expect(page.getByRole('heading', { name: 'Ніч · День 1' })).toBeVisible();
  await held(page);
  await page.reload();
  await resumeSaved(page);
  await expect(page.getByRole('heading', { name: 'Ніч · День 1' })).toBeVisible();
  await doubleTap(page, 'Перейти до ранку');
  await expect(page.getByText(/День 2 · 08:30/)).toBeVisible();
  saved = (await savedSlots(page)).primary!.state;
  expect(saved).toMatchObject({ day: 2, phase: 'morning', cashMinor: 87000 });
  expect(saved.history).toHaveLength(1);
  expect(saved.history[0]).toMatchObject({ day: 1, revenueMinor: 7000, upkeepMinor: 10000, closingMinor: 87000 });

  const initial = await counts(page);
  const objects: number[] = [initial.liveObjects];
  // Ten returns to the game and ten entries into strategy, all on the same scene.
  for (let day = 2; day <= 11; day++) {
    await finishDay(page);
    const evening = await held(page);
    objects.push(evening.liveObjects);
    expect(evening.textures).toBe(initial.textures);
    await button(page, 'До ночі').tap();
    await expect(page.getByRole('heading', { name: `Ніч · День ${day}` })).toBeVisible();
    await held(page);
    await button(page, 'Перейти до ранку').tap();
    await expect(page.getByText(new RegExp(`День ${day + 1} · 08:30`))).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBeGreaterThan(evening.draws);
    objects.push((await counts(page)).liveObjects);
  }
  expect(Math.max(...objects) - Math.min(...objects)).toBeLessThanOrEqual(8);
});
