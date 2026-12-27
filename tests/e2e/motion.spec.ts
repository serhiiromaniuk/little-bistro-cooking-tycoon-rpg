import { createGameState } from '../../src/core/state';
import { lookOf } from '../../src/content/looks';
import { planDay } from '../../src/core/guests';
import { orderWalk } from '../../src/core/movement';
import { plated, takeWares } from '../unit/waiting';
import { cameraSettled, expect, seedSave, test } from './fixtures';

test('a pause freezes the stride and reduced motion keeps its first frame as the foot moves', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?renderer=canvas');
  const state = createGameState(0);
  Object.assign(state, { tick: 619, phase: 'service', phaseStartTick: 600 });
  planDay(state);
  state.arrivals = [{ ...state.arrivals[1]!, type: 'student', tick: 640 }];
  state.characters[0]!.cell = { x: 1, y: 6 };
  expect(orderWalk(state, state.characters[0]!, 'pass')).toBe(true);
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  const resume = dialog.getByRole('button', { name: 'Продовжити' });
  await resume.tap();
  const pose = (id: string) => page.evaluate(id => {
    const game = window.__bistro!;
    return { person: game.spriteFrame!(id), clip: game.spriteClip!(id), foot: game.spritePosition!(id) };
  }, id);
  const lev = () => pose('hero-1');
  await page.waitForFunction(() => /lev-walk-.*-0[2-8]/.test(window.__bistro!.spriteClip?.('hero-1') ?? ''));
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await expect(dialog).toBeVisible();
  const held = await lev();
  expect(held.person).toBe('lev');
  expect(held.clip).toMatch(/^lev-walk-/);
  await page.waitForTimeout(500);
  expect(await lev()).toEqual(held);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await resume.tap();
  await page.waitForFunction(() => /lev-walk-.*-01/.test(window.__bistro!.spriteClip?.('hero-1') ?? ''));
  const start = await lev();
  await page.waitForFunction(foot => {
    const current = window.__bistro!.spritePosition!('hero-1')!;
    return Math.abs(current.x - foot.x) > 5;
  }, start.foot!);
  expect((await lev()).clip).toMatch(/^lev-walk-.*-01$/);
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await cameraSettled(page);
  const student = lookOf('student', 'g1-2');
  await page.waitForFunction(clip => window.__bistro!.spriteClip?.('g1-2') === clip, `${student}-walk-back-01`);
  await expect.poll(async () => (await pose('g1-2')).clip).toBe(`${student}-sit-front-01`);
  expect((await pose('g1-2')).person).toBe('student');
  await page.screenshot({ path: info.outputPath('seated.png') });
});

test('Lev carries a plated dish on the way to the pass', async ({ page }, info) => {
  await page.goto('/?renderer=canvas');
  const state = createGameState(0);
  const lev = state.characters[0]!;
  lev.cell = { x: 1, y: 4 };
  lev.carrying = plated();
  takeWares(state);
  expect(orderWalk(state, lev, 'pass')).toBe(true);
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.waitForFunction(() => window.__bistro!.spriteClip?.('hero-1')?.startsWith('lev-carry-front-'));
  expect(await page.evaluate(() => window.__bistro!.spriteFrame!('hero-1'))).toBe('lev');
  await page.screenshot({ path: info.outputPath('carrying.png') });
});
