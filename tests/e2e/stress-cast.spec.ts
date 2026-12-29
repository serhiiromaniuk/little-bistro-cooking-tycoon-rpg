// RL acceptance 4 in the harness's stress scene: two heroes, four staff and sixteen guest looks.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { createGameState } from '../../src/core/state';
import { orderWalk } from '../../src/core/movement';
import { cameraSettled, expect, resumeAfterGap, seedSave, test } from './fixtures';

/** These two never arrive, a staff sheet and a guest look. */
const FAILED = ['cook', 'student-1'];

type Frame = { foot: [number, number]; hand?: [number, number] };
const sheets = new Map<string, Record<string, Frame>>();
function framesOf(sheet: string) {
  if (!sheets.has(sheet)) sheets.set(sheet, JSON.parse(readFileSync(new URL(`../../src/scene/art/${sheet}.json`, import.meta.url), 'utf8')).frames);
  return sheets.get(sheet)!;
}
const clipName = /-(idle|walk|carry|haul|sit|eat|pleased|chop|stir|wash|reach|gather|pour|write|clear|talk)-(front|back)-\d\d$/;
const frameOf = (name: string) => framesOf(name.startsWith('standing-') ? 'standing' : name.replace(clipName, ''))[name]!;
/** Every clip a person's sheet has. Its standing picture doubles as the first idle. */
const clipsOf = (person: string) => [...new Set(Object.keys(framesOf(person)).flatMap(name => clipName.exec(name)?.[1] ?? []))].sort();

/** Plays on by so many ticks, and reads everybody once it has been drawn. */
async function sample(page: Page, ticks: number) {
  await resumeAfterGap(page);
  return page.evaluate(async ticks => {
    const game = window.__bistro!;
    game.advanceFrames!(ticks);
    const draws = game.loopCounts!().draws;
    await new Promise<void>(resolve => { const look = () => game.loopCounts!().draws > draws ? resolve() : requestAnimationFrame(look); look(); });
    return {
      figures: game.stress!().map(figure => ({
        ...figure, clip: game.spriteClip!(figure.id)!, flip: game.spriteFlip!(figure.id)!, position: game.spritePosition!(figure.id)!,
        // Food in the hands, the tub, a guest's own plate.
        items: ['', 'load-', 'return-'].map(prefix => game.decorProp!(prefix + figure.id)),
      })),
    };
  }, ticks);
}

test('the stress scene plays real clips, on their feet and in their hands, through failures, a pause and reduced motion', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const sheet of FAILED) await page.route(`**/${sheet}-*.webp`, route => route.fulfill({ status: 200, contentType: 'image/webp', body: 'broken' }));
  const state = createGameState(0);
  Object.assign(state, { tick: 700, phase: 'service', phaseStartTick: 600 });
  // Each hero is on a long way across their own zone.
  state.characters[0]!.cell = { x: 1, y: 7 };
  state.characters[1]!.cell = { x: 7, y: 1 };
  expect([orderWalk(state, state.characters[0]!, 'fridge'), orderWalk(state, state.characters[1]!, 'cash-desk')]).toEqual([true, true]);
  await page.goto('/?renderer=canvas&scene=stress');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  const resume = dialog.getByRole('button', { name: 'Продовжити' });
  await resume.tap();
  for (const [id, person] of [['hero-1', 'lev'], ['hero-2', 'mira']] as const) {
    await expect.poll(() => page.evaluate(id => window.__bistro!.spriteClip?.(id) ?? '', id)).toMatch(new RegExp(`^${person}-walk-`));
  }
  // Nothing animates off the screen, so look at all of the room.
  await page.getByRole('button', { name: 'Огляд' }).tap();
  await cameraSettled(page);

  /** The clips each person has been seen to play from their own sheet. */
  const played = new Map<string, Set<string>>();
  /** Which ways each kind of thing has been held. */
  const held = [new Set<boolean>(), new Set<boolean>(), new Set<boolean>()];
  const complete = () => played.size === 18 && [...played].every(([person, clips]) => clips.size === clipsOf(person).length);
  let shot = false;
  for (let i = 0; i < 600 && !(complete() && held.every(sides => sides.size === 2)); i++) {
    const { figures } = await sample(page, 3);
    expect(figures).toHaveLength(20);
    for (const { person, clip, flip, position, at, items } of figures) {
      // Their feet are where the scene's script has them.
      expect(position.x).toBeCloseTo(at.x, 5);
      expect(position.y).toBeCloseTo(at.y, 5);
      if (FAILED.includes(person)) expect(clip).toMatch(/^standing-/);
      else if (!clip.startsWith('standing-')) {
        const name = clip === person ? 'idle' : clipName.exec(clip)![1]!;
        played.set(person, (played.get(person) ?? new Set()).add(name));
      }
      for (const [kind, item] of items.entries()) {
        if (!item) continue;
        const { hand, foot } = frameOf(clip);
        expect(hand, clip).toBeDefined();
        expect(item.x - position.x, clip).toBeCloseTo((flip ? -1 : 1) * (hand![0] - foot[0]) / 3, 5);
        expect(item.y - position.y, clip).toBeCloseTo((hand![1] - foot[1]) / 3, 5);
        held[kind]!.add(flip);
      }
    }
    if (!shot && played.size >= 10) {
      await page.screenshot({ path: info.outputPath('stress.png') });
      shot = true;
    }
  }
  // The other three staff and fifteen of the sixteen looks, each with every clip they have.
  expect(Object.fromEntries([...played].map(([person, clips]) => [person, [...clips].sort()])))
    .toEqual(Object.fromEntries([...played.keys()].map(person => [person, clipsOf(person)])));
  expect(played.size).toBe(3 + 15);
  expect(held.map(sides => [...sides].sort())).toEqual([[false, true], [false, true], [false, true]]);

  const everybody = () => page.evaluate(() => ['hero-1', 'hero-2', ...window.__bistro!.stress!().map(({ id }) => id)]
    .map(id => ({ clip: window.__bistro!.spriteClip!(id), at: window.__bistro!.spritePosition!(id) })));
  await page.getByRole('button', { name: 'Пауза' }).tap();
  await expect(dialog).toBeVisible();
  const still = await everybody();
  await page.waitForTimeout(700);
  expect(await everybody()).toEqual(still);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await resume.tap();
  const places = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const { figures } = await sample(page, 3);
    for (const { person, clip, position } of figures) {
      // The first frame of whatever they do: the standing picture doubles as the first idle.
      expect(clip === person || clip.startsWith('standing-') || clip.endsWith('-01'), clip).toBe(true);
      places.add(`${person} ${position.x.toFixed()} ${position.y.toFixed()}`);
    }
  }
  // They still get about.
  expect(places.size).toBeGreaterThan(60);
});
