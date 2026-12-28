import { createGameState } from '../../src/core/state';
import { lookOf } from '../../src/content/looks';
import { planDay } from '../../src/core/guests';
import { orderWalk } from '../../src/core/movement';
import { assignTask } from '../../src/core/tasks';
import { awaitEggs, plated, raw, takeWares } from '../unit/waiting';
import { cameraSettled, expect, seedSave, test } from './fixtures';

test('a pause freezes the stride and reduced motion keeps its first frame as the foot moves', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?renderer=canvas');
  const state = createGameState(0);
  Object.assign(state, { tick: 619, phase: 'service', phaseStartTick: 600 });
  planDay(state);
  state.arrivals = [{ ...state.arrivals[1]!, type: 'student', tick: 640 }];
  state.characters[0]!.cell = { x: 1, y: 7 };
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

test('Lev chops at the board, stops in a pause and holds the first frame in reduced motion', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?renderer=canvas');
  const state = createGameState(0);
  const lev = state.characters[0]!;
  lev.cell = { x: 2, y: 1 };
  lev.carrying = raw('salad');
  expect(typeof assignTask(state, lev, 'chop')).toBe('object');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  const resume = dialog.getByRole('button', { name: 'Продовжити' });
  await resume.tap();
  const clip = () => page.evaluate(() => window.__bistro!.spriteClip!('hero-1'));
  // Frames from the page itself, one after another.
  const seen = await page.evaluate(() => new Promise<string[]>(resolve => {
    const frames: string[] = [];
    const look = () => {
      // Null until the scene has been made.
      const frame = window.__bistro!.spriteClip?.('hero-1') ?? '';
      if (frame.includes('-chop-') && frame !== frames.at(-1)) frames.push(frame);
      if (frames.length < 4) requestAnimationFrame(look);
      else resolve(frames);
    };
    look();
  }));
  expect(new Set(seen).size).toBe(4);
  for (const frame of seen) expect(frame).toMatch(/^lev-chop-front-0[1-6]$/);
  await page.screenshot({ path: info.outputPath('chopping.png') });
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await expect(dialog).toBeVisible();
  const held = await clip();
  await page.waitForTimeout(500);
  expect(await clip()).toBe(held);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await resume.tap();
  await expect.poll(clip).toBe('lev-chop-front-01');
  const { tick } = await page.evaluate(() => window.__bistro!.session!());
  await expect.poll(() => page.evaluate(() => window.__bistro!.session!().tick)).toBeGreaterThan(tick + 3);
  expect(await clip()).toBe('lev-chop-front-01');
});

for (const [way, cell, targetId, side] of [['front', { x: 1, y: 4 }, 'pass', 1], ['back', { x: 4, y: 2 }, 'sink', -1]] as const) test(`Lev carries a dish in the hand on the side he walks to: ${way}`, async ({ page }, info) => {
  await page.goto('/?renderer=canvas');
  const state = createGameState(0);
  const lev = state.characters[0]!;
  lev.cell = { ...cell };
  lev.carrying = plated();
  takeWares(state);
  expect(orderWalk(state, lev, targetId)).toBe(true);
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.waitForFunction(way => window.__bistro!.spriteClip?.('hero-1')?.startsWith(`lev-carry-${way}-`), way);
  const offset = await page.evaluate(() => window.__bistro!.decorProp!('hero-1')!.x - window.__bistro!.spritePosition!('hero-1')!.x);
  expect(offset * side).toBeGreaterThan(5);
  expect(await page.evaluate(() => window.__bistro!.spriteFrame!('hero-1'))).toBe('lev');
  await page.screenshot({ path: info.outputPath('carrying.png') });
});

test('Mira writes for a moment after an order, though the order itself is over at once', async ({ page }, info) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?renderer=canvas');
  const state = createGameState(0);
  Object.assign(state, { tick: 619, phase: 'service', phaseStartTick: 600, activeCharacterId: 'hero-2' });
  state.story.learned.push('intro');
  awaitEggs(state);
  state.orders = [];
  state.guests[0]!.phase = 'ordering';
  const mira = state.characters[1]!;
  mira.cell = { x: 7, y: 4 };
  expect(orderWalk(state, mira, 'table-1')).toBe(true);
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  await dialog.getByRole('button', { name: 'Продовжити' }).tap();
  // The moment is short, so the page itself stops the game in the middle of it.
  await page.evaluate(() => new Promise<void>(resolve => {
    const look = () => {
      if (!/^mira-write-front-0[3-6]$/.test(window.__bistro!.spriteClip?.('hero-2') ?? '')) return void requestAnimationFrame(look);
      [...document.querySelectorAll('button')].find(button => button.textContent === 'Пауза')!.click();
      resolve();
    };
    look();
  }));
  await expect(dialog).toBeVisible();
  const clip = () => page.evaluate(() => window.__bistro!.spriteClip!('hero-2'));
  expect(await clip()).toMatch(/^mira-write-front-0[3-6]$/);
  const hidden = await page.addStyleTag({ content: '[role="dialog"], [role="dialog"]::backdrop, .pause-overlay { visibility: hidden !important; background: none !important; }' });
  await page.screenshot({ path: info.outputPath('writing.png') });
  await hidden.evaluate(style => (style as HTMLStyleElement).remove());
  await dialog.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(clip).toMatch(/^mira(-idle-front-0[12])?$/);
});
