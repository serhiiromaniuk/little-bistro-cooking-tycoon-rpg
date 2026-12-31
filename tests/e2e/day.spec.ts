import { fullNight } from "./late-game-fixture";
import type { Page } from '@playwright/test';
import { expect, savedSlots, seedSave, test, skipComic, oneEngine, waitForLane } from './fixtures';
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
// twenty real days while preserving the actual scene and its display list across every transition.
async function finishDay(page: Page) {
  const saved = async () => (await savedSlots(page)).primary!.state;
  const advance = async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(8000));
  };
  await advance();
  await expect.poll(async () => (await saved()).phase).toBe('service');
  const opening = (await saved()).phaseStartTick;
  await advance();
  // An empty room goes straight to evening on the last service tick.
  await expect.poll(async () => (await saved()).phase).toMatch(/^(closing|evening)$/);
  const closed = await saved();
  // The page is live, so ticks more may be saved by now: closing keeps the tick it began on, and an
  // evening that already followed it began once the last guest had walked out.
  expect(closed.phaseStartTick).toBeGreaterThanOrEqual(opening + 7200);
  if (closed.phase === 'closing') {
    expect(closed.phaseStartTick).toBe(opening + 7200);
    expect(closed.guests.length).toBeGreaterThan(0);
    await advance();
  }
  await expect.poll(async () => (await saved()).phase).toBe('evening');
  const evening = await saved();
  expect(evening.guests).toEqual([]);
  expect(evening.ledger.entries.filter(entry => entry.kind === 'upkeep')).toHaveLength(1);
  await expect(page.getByRole('heading', { name: /Вечір/ })).toBeVisible();
}

test('closing, durable report and night, and the first new morning', async ({ page }) => {
  test.setTimeout(90_000);
  const state = awaitEggs(createGameState(0));
  Object.assign(state, { tick: 6590, phase: 'service', phaseStartTick: 600 });
  Object.assign(state.guests[0]!, { phase: 'eating', sinceTick: 6590, quality: 80, ware: 'plate' });
  takeWares(state);
  const cost = consumeIngredients(state.batches, findDish('fried-eggs')!.ingredients)!;
  post(state, 'cogs', cost, 'g1-1');
  state.tally = { arrived: 1, paid: 0, lost: {}, served: { 'fried-eggs': 1 }, servedByStaff: {}, tipsMinor: 0, missing: {}, wasted: {}, helped: {} };
  expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(true);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeSaved(page);
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().phase)).toBe('closing');
  expect((await savedSlots(page)).primary!.state.guests[0]!.phase).toBe('eating');
  // The guest finishes eating; at closing's deadline the unpaid meal is paid once.
  await page.evaluate(() => window.__bistro!.advanceFrames!(700));
  await skipComic(page);
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  let saved = (await savedSlots(page)).primary!.state;
  expect(saved).toMatchObject({ phase: 'evening', cashMinor: 87000, tally: { arrived: 1, paid: 1 } });
  expect(saved.ledger.entries.filter(e => e.kind === 'sale')).toHaveLength(1);
  expect(saved.ledger.entries.filter(e => e.kind === 'upkeep')).toHaveLength(1);
  await held(page);
  // One paid student: quality 80, speed 100, hospitality 70, atmosphere 50, price 80, reliability 100
  // make 81, and 0.75 * 65 + 0.25 * 81 = 69 is 3.8 stars.
  await page.locator('.report-details summary').tap();
  const rating = page.getByText('Було 3,6 ★ → стало 3,8 ★ · відгуків: 1');
  await expect(rating).toBeVisible();
  await expect(page.getByText('Швидкість · похвала ×1.')).toBeVisible();
  // The smallest phone. A fullscreen window cannot be resized, so each size starts from a reload.
  const size = page.viewportSize()!;
  await page.reload();
  await page.setViewportSize({ width: 667, height: 320 });
  await resumeSaved(page);
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  await page.locator('.report-details summary').tap();
  await expect(rating).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('day-report.png') });
  expect(await page.locator('.strategy-screen').evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
  await button(page, 'До ночі').scrollIntoViewIfNeeded();
  await expect(button(page, 'До ночі')).toBeInViewport({ ratio: 1 });
  await page.reload();
  await page.setViewportSize(size);
  await resumeSaved(page);
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  expect((await savedSlots(page)).primary!.state.cashMinor).toBe(87000);
  await doubleTap(page, 'До ночі');
  await expect(page.getByRole('heading', { name: 'Ніч · День 1' })).toBeVisible();
  await held(page);
  await page.reload();
  await resumeSaved(page);
  await expect(page.getByRole('heading', { name: 'Ніч · День 1' })).toBeVisible();
  // The second tap lands on «Відкрити», which comes up in the same place, and must not open the day.
  await doubleTap(page, 'Перейти до ранку');
  await expect(page.getByText(/День 2 · 08:30/)).toBeVisible();
  await expect(page.locator('.hud-info').getByText('3,8 ★')).toBeVisible();
  saved = (await savedSlots(page)).primary!.state;
  expect(saved).toMatchObject({ day: 2, phase: 'morning', cashMinor: 87000 });
  expect(saved.history).toHaveLength(1);
  expect(saved.history[0]).toMatchObject({ day: 1, revenueMinor: 7000, upkeepMinor: 10000, closingMinor: 87000 });

  await finishDay(page);
  await held(page);
  await expect(page.getByRole('heading', { name: 'Вечір · День 2' })).toBeVisible();
});

test('20 late-game days keep scene resources bounded across day and night', oneEngine, async ({ page }) => {
  test.setTimeout(240_000);
  const state = fullNight();
  state.cashMinor = 100_000_000;
  state.ledger.openingMinor = state.cashMinor;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeSaved(page);
  await expect(page.getByRole('heading', { name: 'Ніч · День 40' })).toBeVisible();
  // A held screen still draws its one first frame, which may come after the heading.
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBeGreaterThan(0);
  await waitForLane(page);
  const baseline = await held(page);
  const objects: number[] = [baseline.liveObjects];
  expect(baseline.liveObjects).toBeGreaterThan(0);
  expect(baseline.textures).toBeGreaterThan(0);
  // The first service fills the six-look cache. Count the actual sheets separately so a leak
  // elsewhere cannot hide in the difference between a cold and a warm cache.
  const checkTextures = (sample: typeof baseline) => {
    expect(sample.guestTextures).toBeLessThanOrEqual(6);
    expect(sample.textures - sample.guestTextures).toBe(baseline.textures - baseline.guestTextures);
  };
  let peakLooks = 0;
  let nightDraws = baseline.draws;
  for (let day = 41; day <= 60; day++) {
    await button(page, 'Перейти до ранку').tap();
    await expect(page.getByText(new RegExp(`День ${day} · 08:30`))).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__bistro!.loopCounts!().draws)).toBeGreaterThan(nightDraws);
    const morning = await counts(page);
    objects.push(morning.liveObjects);
    checkTextures(morning);
    peakLooks = Math.max(peakLooks, morning.guestTextures);
    await finishDay(page);
    const evening = await held(page);
    objects.push(evening.liveObjects);
    checkTextures(evening);
    await button(page, 'До ночі').tap();
    await expect(page.getByRole('heading', { name: `Ніч · День ${day}` })).toBeVisible();
    const night = await held(page);
    nightDraws = night.draws;
    objects.push(night.liveObjects);
    checkTextures(night);
    expect(await page.evaluate(() => window.__bistro!.games)).toBe(1);
    await expect(page.locator('canvas')).toHaveCount(1);
  }
  expect(peakLooks).toBe(6);
  expect(Math.max(...objects) - Math.min(...objects)).toBeLessThanOrEqual(8);
});
