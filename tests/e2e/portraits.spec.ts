import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { guestTypes } from '../../src/content/guests';
import { firstLook } from '../../src/content/looks';
import { findSkill } from '../../src/content/skills';
import { staff } from '../../src/content/staff';
import { createGameState, type GameState } from '../../src/core/state';
import { awaitEggs, cooked, pan, takeWares } from '../unit/waiting';
import { expect, resumeAfterGap, seedSave, targetPoint, test } from './fixtures';
import { fullNight } from './late-game-fixture';

const sheet = JSON.parse(readFileSync(new URL('../../src/ui/art/portraits.json', import.meta.url), 'utf8')) as {
  frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>; meta: { size: { w: number; h: number } };
};
const hud = JSON.parse(readFileSync(new URL('../../src/ui/art/hud.json', import.meta.url), 'utf8')) as typeof sheet;

/** Which face each portrait really paints: the part of the picture under its box, looked up in the sheet. */
async function faces(page: Page, within: string) {
  const expected = within === '.hud-bottom' ? hud : sheet;
  const shown = await page.locator(`${within} .portrait`).evaluateAll(elements => Promise.all(elements.map(async element => {
    const { width, height } = element.getBoundingClientRect(), style = getComputedStyle(element);
    const image = new Image();
    image.src = /url\("(.+)"\)/.exec(style.backgroundImage)![1]!;
    await image.decode();
    const [wide, high] = style.backgroundSize.split(' ').map(value => parseFloat(value) / 100) as [number, number];
    const [left, top] = style.backgroundPosition.split(' ').map(value => parseFloat(value) / 100) as [number, number];
    // Back from CSS percentages to pixels of the picture.
    const w = image.naturalWidth / wide, h = image.naturalHeight / high;
    return { x: Math.round(left * (image.naturalWidth - w)), y: Math.round(top * (image.naturalHeight - h)), w: Math.round(w), h: Math.round(h),
      picture: { w: image.naturalWidth, h: image.naturalHeight }, square: Math.abs(width - height) < 0.5, width };
  })));
  return shown.map(({ picture, square, width, ...part }) => {
    expect(picture).toEqual(expected.meta.size);
    expect(square).toBe(true);
    expect(width).toBeGreaterThanOrEqual(32);
    return Object.entries(expected.frames).find(([, { frame }]) => JSON.stringify(frame) === JSON.stringify(part))?.[0] ?? part;
  });
}

async function open(page: Page, state: GameState, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await page.locator('.fullscreen-note button').tap();
}

/** The fullest bottom row: Lev tired on a long shift with eggs in his hands, a dish burning and work for Mira to line up. */
function busyShift(): GameState {
  const state = createGameState(1);
  state.day = 3;
  awaitEggs(state);
  const learned = new Set<string>();
  const learn = (id: string) => { findSkill(id)!.prerequisites.forEach(learn); learned.add(id); };
  ['F07', 'F09', 'F12', 'D11'].forEach(learn);
  Object.assign(state, { phase: 'service', tick: 205, activeCharacterId: 'hero-2', shiftHours: 8, breaks: 3, wroteOff: true, skills: [...learned] });
  state.items.push('second-burner', 'chalkboard');
  state.tableWares['table-2'] = 'plate';
  state.stations.stove = pan(0);
  state.characters[0]!.carrying = cooked();
  state.story.hints = false;
  return takeWares(state);
}

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  test(`every hero, guest and worker has the right face at ${size.width}×${size.height}`, async ({ page }) => {
    await open(page, fullNight(), size);
    const tab = (name: string) => page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name, exact: true });

    await tab('Книга').tap();
    await expect(page.locator('.book-tab section h3')).toHaveText(guestTypes.map(({ name }) => name));
    expect(await faces(page, '.book-tab')).toEqual(guestTypes.map(({ id }) => `portrait-${firstLook(id)}`));
    await page.screenshot({ path: test.info().outputPath('book.png') });
    await page.getByRole('region', { name: 'Критик Вербицький' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('book-end.png') });

    await tab('Персонал').tap();
    for (const { name, frame } of staff) expect(await faces(page, `.staff-card[aria-label="${name}"]`)).toEqual([`portrait-${frame}`]);
    await page.getByRole('region', { name: staff[0]!.name }).evaluate(element => element.scrollIntoView());
    await page.screenshot({ path: test.info().outputPath('staff.png') });
  });

  test(`the heroes' faces leave the bottom row intact at ${size.width}×${size.height}`, async ({ page }) => {
    await open(page, busyShift(), size);
    expect(await faces(page, '.hud-bottom')).toEqual(['portrait-lev', 'portrait-mira']);
    const lev = page.getByRole('button', { name: /^Лев,/ }), mira = page.getByRole('button', { name: /^Міра,/ });
    await expect(lev.locator('.hero-signal')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Викинути з рук Лева' })).toBeVisible();

    const intact = async (shot: string) => {
      await page.screenshot({ path: test.info().outputPath(`hud-${shot}.png`) });
      const boxes = await page.locator('.hud-bottom button, .hud-actions button, .dev-panel > button').evaluateAll(elements => elements.filter(element => element.checkVisibility()).map(element => {
        const { x, y, right, bottom, width, height } = element.getBoundingClientRect();
        // Text or a face that sticks out of its button would lie over the next one.
        return { name: element.textContent!, x, y, right, bottom, width, height, spills: element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1 };
      }));
      for (const box of boxes) {
        expect(box.spills, box.name).toBe(false);
        expect(box.width, box.name).toBeGreaterThanOrEqual(44);
        expect(box.height, box.name).toBeGreaterThanOrEqual(44);
        expect(box.x, box.name).toBeGreaterThanOrEqual(0);
        expect(box.right, box.name).toBeLessThanOrEqual(size.width);
        expect(box.bottom, box.name).toBeLessThanOrEqual(size.height);
      }
      for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
        expect(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y, `${a.name} / ${b.name}`).toBe(true);
      }
    };
    for (const [hero, shot] of [[lev, 'lev'], [mira, 'mira']] as const) {
      await resumeAfterGap(page);
      await hero.tap();
      await expect(hero).toHaveAttribute('aria-pressed', 'true');
      await intact(shot);
    }

    // The jobs to line up make the row its longest; the player has no diagnostics beside it.
    await page.addStyleTag({ content: '.dev-panel { display: none; } .game-screen:has(.dev-panel) .hud-bottom { right: .5rem !important; }' });
    const table = await targetPoint(page, 'table-2');
    await page.touchscreen.tap(table.x, table.y);
    const board = page.getByRole('button', { name: 'Потім: оновити дошку' });
    await expect(board).toBeVisible();
    await intact('offer');
    await board.tap();
    await expect(page.getByRole('button', { name: 'Прибрати з черги: оновити дошку' })).toBeVisible();
    await intact('queued');
  });
}
