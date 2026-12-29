import { createGameState, type GameState } from '../../src/core/state';
import type { Locator, Page } from '@playwright/test';
import { awaitEggs } from '../unit/waiting';
import { advanceUntil, expect, resumeWithLooks, seedSave, test } from './fixtures';

/** A running shift from that state, past the loading screens and notes. */
async function load(page: Page, state: GameState) {
  Object.assign(state, { phase: 'service', tick: 1000, phaseStartTick: 1000, arrivals: [], story: { learned: [], opened: [], hints: false } });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resumeWithLooks(page, 0);
  const note = page.getByRole('note').getByRole('button');
  if (await note.isVisible()) await note.click();
}

test('the places panel selects heroes and returns keyboard focus', async ({ page }) => {
  await load(page, createGameState(1));
  const day = page.locator('.hud-info');
  await day.focus();
  await page.keyboard.press('Enter');
  const shift = page.getByRole('dialog', { name: 'День 1' });
  await shift.getByRole('button', { name: 'Місця й дії' }).focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: 'Місця й дії' });
  await expect(panel).toBeVisible();
  const mira = panel.getByRole('button', { name: /^Міра/ });
  await mira.focus();
  await page.keyboard.press('Enter');
  await expect(mira).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await panel.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await page.screenshot({ path: test.info().outputPath('places.png') });
  await page.keyboard.press('Escape');
  await expect(day).toBeFocused();
});

test('one order is cooked and served by keyboard through the list', async ({ page }) => {
  test.slow();
  const state = awaitEggs(createGameState(1));
  state.guests[0]!.sinceTick = 1000;
  await load(page, state);
  const panel = page.getByRole('dialog', { name: 'Місця й дії' });
  const said = panel.getByRole('status');

  /** Tab until it has the focus, then Enter: nothing is pointed at. */
  async function choose(button: Locator) {
    await expect(button).toBeVisible();
    for (let i = 0; i < 40 && !await button.evaluate(el => el === document.activeElement); i++) await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
  }
  /** Waits until the row offers this action, takes it, and keeps the focus there. Only the waiting is hurried. */
  async function act(id: string, action: string) {
    const row = panel.locator(`[data-place="${id}"]`);
    await advanceUntil(page, async () => await row.getAttribute('data-ready') === 'true' && (await row.textContent())!.includes(action)).toBe(true);
    await expect(row).toHaveAttribute('data-ready', 'true');
    await expect(row).toContainText(action);
    await choose(row);
    await expect(row).toBeFocused();
  }

  await page.locator('.hud-info').focus();
  await page.keyboard.press('Enter');
  await choose(page.getByRole('button', { name: 'Місця й дії' }));
  await act('fridge', 'Взяти яйця');
  await act('stove', 'Поставити на плиту');
  await expect(panel.locator('[data-place="stove"]')).toContainText('ще готується');
  await act('stove', 'Зняти з плити');
  await act('counter', 'Викласти');
  await act('pass', 'Поставити на видачу');
  await advanceUntil(page, () => said.textContent()).toContain('на видачі');
  await choose(panel.getByRole('button', { name: /^Міра/ }));
  await act('pass', 'Взяти з видачі');
  await act('table-1', 'Подати');
  await advanceUntil(page, () => said.textContent()).toContain('Страву подано');
  for (const [width, height] of [[844, 390], [667, 320]] as const) {
    await page.setViewportSize({ width, height });
    const sizes = await panel.locator('.places-list button').evaluateAll(rows => rows.map(row => row.getBoundingClientRect()).map(({ width, height }) => Math.min(width, height)));
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: test.info().outputPath(`list-${width}.png`) });
  }
});
