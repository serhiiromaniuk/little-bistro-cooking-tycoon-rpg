// The real stove behind the HUD alert: offscreen notices, a hidden page and a reload (TR §3.3 «T12 heat», Q11).
import type { Page } from '@playwright/test';
import { expect, savedSlots, setHidden, targetPoint, test } from './fixtures';

const session = (page: Page) => page.evaluate(() => window.__bistro!.session!());
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const pauseDialog = (page: Page) => page.getByRole('dialog', { name: 'Пауза' });
const notice = (page: Page) => page.locator('.notice');

async function tapStove(page: Page) {
  const stove = await targetPoint(page, 'stove');
  await page.touchscreen.tap(stove.x, stove.y);
}

/** A new game in which hero 1 has just put the eggs on. */
async function loadEggs(page: Page) {
  await page.goto('/?renderer=canvas');
  await page.evaluate(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await button(page, 'Грати').tap();
  await tapStove(page);
  await expect(page.getByText('Яєчня на плиті')).toBeVisible();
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

test('eggs put on by hero 1 alert while hero 2 is shown, and a hidden page freezes the stage', async ({ page }) => {
  await loadEggs(page);
  await button(page, /Герой 2/).tap();
  await expect(notice(page)).toHaveCount(0);
  await expect(notice(page).locator('summary')).toContainText('Увага · 1', { timeout: 15_000 });
  await notice(page).locator('summary').tap();
  await expect(notice(page).getByText('Яєчня готова: зніми з плити')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('stove-notice.png') });

  await button(page, /Герой 1/).tap();
  await expect(notice(page)).toHaveCount(0);
  await button(page, 'Огляд').tap();
  await expect(notice(page)).toHaveCount(0);
  await button(page, /Герой 2/).tap();
  await expect(notice(page)).toHaveCount(1);

  await hideAndReturn(page);
  await expect(notice(page).locator('summary')).toContainText('Увага · 1');
  await button(page, 'Продовжити').tap();
  await expect(notice(page).locator('summary')).toContainText('Терміново · 1', { timeout: 12_000 });
});

test('a reload mid-heating returns the same pan paused, and it still alerts on time', async ({ page }) => {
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
  await button(page, /Герой 2/).tap();
  await expect(notice(page).locator('summary')).toContainText('Увага · 1', { timeout: 15_000 });
  const ready = (await session(page)).tick - pan.startTick;
  expect(ready).toBeGreaterThanOrEqual(120);
  expect(ready).toBeLessThan(200);
});
