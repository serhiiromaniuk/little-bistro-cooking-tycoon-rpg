// The developer's short day, `?shift=1|2` (Playtest1 (a) 5).
import type { Page } from '@playwright/test';
import { alone, expect, playMorning, savedSlots, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page) => (await savedSlots(page)).primary?.state;

test('with ?shift=1 the test build reaches the evening of a one-hour day', async ({ page }) => {
  await page.goto('/?renderer=canvas&shift=1');
  await expect(page.getByRole('group', { name: 'Зміна' }).getByRole('button', { name: '1 год' })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: test.info().outputPath('start.png'), fullPage: true });
  await playMorning(page);
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => (await saved(page))?.phase).toBe('service');
  const opened = (await saved(page))!;
  // Guests who came in on the opening tick have already left the plan.
  expect(opened.devShift).toBe(1);
  expect(opened.arrivals.length + opened.guests.length).toBe(2);
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro!.advanceFrames!(600));
    return (await saved(page))?.phase;
  }, { timeout: 30_000 }).toBe('evening');
});

test.describe('the normal build', () => {
  test.use({ baseURL: `http://127.0.0.1:${process.env.E2E_PORT ?? 4317}` });

  test('ignores ?shift=1', alone('webgl'), async ({ page }) => {
    await page.goto('/?shift=1');
    await playMorning(page);
    await button(page, 'Відкрити').tap();
    await expect.poll(async () => (await saved(page))?.phase).toBe('service');
    const opened = (await saved(page))!;
    expect(opened.devShift).toBeNull();
    // Day 1's eight guests.
    expect(opened.arrivals.length + opened.guests.length).toBe(8);
  });
});
