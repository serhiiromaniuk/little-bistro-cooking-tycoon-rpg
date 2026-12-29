import { raw } from '../unit/waiting';
import { createGameState, type WorkerState } from '../../src/core/state';
import { strips } from '../../src/content/comics';
import { explanations, lessons, scenes } from '../../src/content/story';
import { staff } from '../../src/content/staff';
import { roomOf } from '../../src/core/room';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs } from '../unit/waiting';
import { cameraSettled, expect, seedSave, test } from './fixtures';

test('staff work in the larger hall at both phone sizes', async ({ page }, info) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // A fullscreen window cannot be resized.
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const fresh = createGameState(1);
  fresh.day = 8;
  const state = awaitEggs(fresh, 2);
  Object.assign(state, { day: 8, built: ['larger-hall'], tick: 1000, phase: 'service', phaseStartTick: 1000, skills: ['D03', 'D11', 'D12', 'F07', 'F09', 'F10'], wroteOff: true, view: 'overview', story: { learned: [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id), opened: [], hints: false } });
  for (const id of Object.keys(roomOf(state).layout.guestCells.seats)) state.tableWares[id] = null;
  state.tableWares['table-3'] = 'plate';
  state.wares.plate.clean -= 2;
  state.wares.plate.dirty += 1;
  const tasks = [
    { operationId: 'clear', targetId: 'table-3', cell: { x: 6, y: 8 } },
    { operationId: 'order', targetId: 'table-1', cell: { x: 7, y: 6 } },
    { operationId: 'assemble', targetId: 'counter', cell: { x: 1, y: 4 } },
    { operationId: 'wash', targetId: 'sink', cell: { x: 1, y: 2 } },
  ] as const;
  state.staff = staff.map((person, i): WorkerState => {
    const { cell, ...task } = tasks[i]!;
    const path = person.id === 'waiter-1' ? roomOf(state).paths.pathToEntry(cell, task.targetId, 'dining')!.slice(1) : null;
    return { id: person.id, works: true, xp: 0, level: 1, jobs: [...person.jobs], cell, walk: path ? { targetId: task.targetId, path, stepTicks: 0 } : null, carrying: person.id === 'cook-1' ? { ...raw('toast'), byStaff: true } : null, task: { ...task, stage: path ? 'walking' : 'working', progress: 0 } };
  });
  expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  // The paused first frame has the standing figures. The first working poses appear on resume.
  await expect.poll(() => page.evaluate(() => window.__bistro?.loopCounts?.().draws)).toBe(1);
  for (const person of staff) {
    expect(await page.evaluate(id => window.__bistro!.spriteClip!(id), person.id)).toMatch(new RegExp(`^standing-${person.frame}-(front|back)$`));
  }
  // The waiter's walk lasts about a second, so every frame of it is looked at from here on.
  await page.evaluate(() => {
    const clips = new Set<string>();
    Object.assign(window, { clips });
    const look = () => { clips.add(window.__bistro!.spriteClip!('waiter-1') ?? ''); requestAnimationFrame(look); };
    look();
  });
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  for (const [id, clip] of [['helper-1', 'helper-clear'], ['cook-1', 'cook-stir'], ['assistant-1', 'assistant-wash']] as const) {
    await expect.poll(() => page.evaluate(id => window.__bistro!.spriteClip!(id), id)).toContain(clip);
  }
  // Reduced motion holds the first frame of the walk.
  await expect.poll(() => page.evaluate(() => [...(window as unknown as { clips: Set<string> }).clips].filter(clip => clip.startsWith('waiter-walk-')))).toEqual([expect.stringMatching(/^waiter-walk-(front|back)-01$/)]);
  for (const [width, height] of [[844, 390], [667, 320]] as const) {
    await page.setViewportSize({ width, height });
    // The room is framed anew on a frame after the change.
    await page.waitForTimeout(300);
    await cameraSettled(page);
    await page.screenshot({ path: info.outputPath(`staff-at-work-${width}.png`) });
  }
});

test('Taras holds the tub at a second dirty table, standing picture and clip alike', async ({ page }, info) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const fresh = createGameState(1);
  fresh.day = 8;
  const state = awaitEggs(fresh, 1);
  Object.assign(state, { built: ['larger-hall'], tick: 1000, phase: 'service', phaseStartTick: 1000, skills: ['D03', 'D11'], view: 'overview', story: { learned: [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id), opened: [], hints: false } });
  for (const id of Object.keys(roomOf(state).layout.guestCells.seats)) state.tableWares[id] = null;
  state.tableWares['table-3'] = 'plate';
  state.wares.plate.clean -= 2;
  const person = staff.find(({ id }) => id === 'helper-1')!;
  state.staff = [{ id: person.id, works: true, xp: 0, level: 1, jobs: [...person.jobs], cell: { x: 6, y: 8 }, walk: null, carrying: null, load: ['plate'], task: { operationId: 'clear', targetId: 'table-3', stage: 'working', progress: 0 } }];
  expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  const tub = () => page.evaluate(() => window.__bistro?.ware?.().shown['load-helper-1'] ?? null);
  // His look is not here yet: the standing picture has the tub in its hanging hand.
  await expect.poll(tub).toBe('tub-1-0');
  expect(await page.evaluate(() => window.__bistro!.spriteClip!('helper-1'))).toMatch(/^standing-helper-(front|back)$/);
  const dialog = page.getByRole('dialog', { name: 'Пауза' });
  // The room behind the pause dialog, for the picture.
  // A hidden dialog has no role, so it is held by its element.
  const shown = (await dialog.elementHandle())!;
  await shown.evaluate(element => (element as HTMLElement).style.visibility = 'hidden');
  await page.screenshot({ path: info.outputPath('standing-with-tub.png') });
  await shown.evaluate(element => (element as HTMLElement).style.visibility = '');
  await dialog.getByRole('button', { name: 'Продовжити' }).tap();
  await expect.poll(() => page.evaluate(() => window.__bistro!.spriteClip!('helper-1'))).toMatch(/^helper-haul-/);
  await cameraSettled(page);
  await page.screenshot({ path: info.outputPath('clearing-with-tub.png') });
});
