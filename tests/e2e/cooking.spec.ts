// The real stove behind the HUD alert: offscreen notices, a hidden page and a reload (TR §3.3 «T12 heat», Q11).
import type { Page } from '@playwright/test';
import { advanceUntil, collect, expect, signals, savedSlots, seedSave, setHidden, targetPoint, test, startSeeded } from './fixtures';
import { createGameState } from '../../src/core/state';
import { awaitEggs, pan } from '../unit/waiting';

const session = (page: Page) => page.evaluate(() => window.__bistro!.session!());
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const pauseDialog = (page: Page) => page.getByRole('dialog', { name: 'Пауза' });
const notice = (page: Page) => page.locator('.hero-signal');
async function readNotice(page: Page, text: string) {
  await page.locator('.hud-info').tap();
  await expect(page.locator('.day-notices')).toContainText(text);
  await button(page, 'Закрити').tap();
}

async function tapStove(page: Page) {
  const stove = await targetPoint(page, 'stove');
  await page.touchscreen.tap(stove.x, stove.y);
}

/** An accepted order in which hero 1 has just put the eggs on. */
async function loadEggs(page: Page) {
  await startSeeded(page, true);
  await collect(page);
  await tapStove(page);
  // The news of it gives way to a due hint, so the sign over the pan tells.
  await expect.poll(() => signals(page)).toContain('heat-heating');
}

/** Hides the page, proves no tick passes while it is away, and comes back to the pause screen. */
async function hideAndReturn(page: Page) {
  await setHidden(page, true);
  await expect(pauseDialog(page)).toBeVisible();
  const { tick } = await session(page);
  await page.waitForTimeout(1500);
  expect((await session(page)).tick).toBe(tick);
  await setHidden(page, false);
  await expect(pauseDialog(page)).toBeVisible();
  return tick;
}

test('a mid-heating reload keeps the pan, and the offscreen alert freezes while hidden', async ({ page }) => {
  test.setTimeout(60_000);
  await loadEggs(page);
  const tick = await hideAndReturn(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(tick);
  const pan = (await savedSlots(page)).primary!.state.stations.stove!;
  expect(tick - pan.startTick).toBeLessThan(120);

  await page.reload();
  await button(page, 'Продовжити').tap();
  await expect(pauseDialog(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBe(tick);
  await page.waitForTimeout(700);
  expect(await session(page)).toMatchObject({ tick, paused: true, reasons: ['restored'] });
  expect((await savedSlots(page)).primary!.state.stations.stove).toEqual(pan);

  await button(page, 'Продовжити').tap();
  // Still heating: the hero who stayed at the stove is told to wait.
  await tapStove(page);
  await expect(page.getByText('Яєчня ще готується')).toBeVisible();
  await button(page, /^Міра,/).tap();
  await expect(notice(page)).toHaveCount(0);
  await expect(notice(page)).toContainText('Зніми з плити', { timeout: 15_000 });
  const ready = (await session(page)).tick - pan.startTick;
  expect(ready).toBeGreaterThanOrEqual(120);
  expect(ready).toBeLessThan(200);
  await readNotice(page, 'Яєчня готова: зніми з плити');
  await page.screenshot({ path: test.info().outputPath('stove-notice.png') });

  await button(page, /^Лев,/).tap();
  await expect(notice(page)).toHaveCount(0);
  await button(page, 'Огляд').tap();
  await expect(notice(page)).toHaveCount(0);
  await button(page, /^Міра,/).tap();
  await expect(notice(page)).toHaveCount(1);

  await hideAndReturn(page);
  await expect(notice(page)).toContainText('Зніми з плити');
  await button(page, 'Продовжити').tap();
  await expect(notice(page)).toContainText('Зніми зараз', { timeout: 12_000 });
});

test('with F04 the hall hears that the eggs are almost ready, and after a reload that they are', async ({ page }) => {
  const state = awaitEggs(createGameState(0));
  // Mira is in the hall; the eggs went on a few seconds before the warning.
  Object.assign(state, { skills: ['F01', 'F03', 'F04'], tick: 70, activeCharacterId: 'hero-2' });
  state.stations.stove = pan(0);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await button(page, 'Продовжити').tap();
  await expect(page.locator('.shift-panel')).toHaveCount(0);
  await pauseDialog(page).getByRole('button', { name: 'Продовжити' }).tap();

  await expect(notice(page)).toContainText('Скоро готово', { timeout: 10_000 });
  await readNotice(page, 'Яєчня ось-ось буде готова');
  await page.screenshot({ path: test.info().outputPath('stove-warning.png') });
  const tick = await hideAndReturn(page);
  expect(tick).toBeGreaterThanOrEqual(100);
  expect(tick).toBeLessThan(120);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(tick);

  await page.reload();
  await button(page, 'Продовжити').tap();
  await expect(notice(page)).toContainText('Скоро готово');
  await pauseDialog(page).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(notice(page)).toContainText('Зніми з плити', { timeout: 10_000 });
  await readNotice(page, 'Яєчня готова: зніми з плити');
});

test('two burners survive reload, save one dish and discard the other once', async ({ page }) => {
  test.setTimeout(75_000);
  const state = awaitEggs(createGameState(1), 2);
  state.phase = 'service';
  state.items.push('second-burner');
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await button(page, 'Продовжити').tap();
  await pauseDialog(page).getByRole('button', { name: 'Продовжити' }).tap();
  const tap = async (id: string) => { const p = await targetPoint(page, id); await page.touchscreen.tap(p.x, p.y); };
  await collect(page);
  await tap('stove');
  // The news of it gives way to a due hint, so the sign over the pan tells.
  await expect.poll(() => signals(page)).toContain('heat-heating');
  await collect(page);
  await tap('stove2');
  await expect.poll(async () => (await page.evaluate(() => window.__bistro!.heroes!()))[0]!.walk).toBeNull();
  await page.screenshot({ path: test.info().outputPath('two-burners.png') });
  const frozen = await hideAndReturn(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(frozen);
  const saved = (await savedSlots(page)).primary!.state;
  expect(saved.stations.stove).not.toBeNull();
  expect(saved.stations.stove2).not.toBeNull();
  await page.reload();
  await button(page, 'Продовжити').tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.session?.().tick)).toBe(frozen);
  await pauseDialog(page).getByRole('button', { name: 'Продовжити' }).tap();
  await advanceUntil(page, async () => (await session(page)).tick - saved.stations.stove!.startTick).toBeGreaterThanOrEqual(120);
  await tap('stove');
  await expect.poll(async () => (await page.evaluate(() => window.__bistro!.heroes!()))[0]!.carrying?.dishId).toBe('fried-eggs');
  await advanceUntil(page, async () => (await session(page)).tick - saved.stations.stove2!.startTick).toBeGreaterThanOrEqual(280);
  await tap('stove2');
  await expect.poll(async () => (await page.evaluate(() => window.__bistro!.heroes!()))[0]!.cell).toEqual({ x: 4, y: 1 });
  const finished = await hideAndReturn(page);
  await expect.poll(async () => (await savedSlots(page)).primary?.state.tick).toBe(finished);
  const after = (await savedSlots(page)).primary!.state;
  expect(after.stations.stove).toBeNull();
  expect(after.stations.stove2).toBeNull();
  expect(after.characters[0]!.carrying?.dishId).toBe('fried-eggs');
  expect(after.ledger.entries.filter(entry => entry.kind === 'waste')).toHaveLength(1);
});
