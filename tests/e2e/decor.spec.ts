import type { Page } from '@playwright/test';
import { cameraSettled, expect, savedSlots, seedSave, test, oneEngine } from './fixtures';
import { createGameState } from '../../src/core/state';
import { roomOf } from '../../src/core/room';
import { allDishes } from '../../src/content/dishes';
import { startNextDay } from '../../src/core/day';
import { knownDishes } from '../../src/core/items';
import { fullNight } from './late-game-fixture';
import { explanations, lessons } from '../../src/content/story';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const saved = async (page: Page) => (await savedSlots(page)).primary!.state;

async function resume(page: Page) {
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
}

test('the hall keeps its name, colours and purchases and the next guest judges it', oneEngine, async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  const state = createGameState(1);
  Object.assign(state, {
    phase: 'night', cashMinor: 500_000, skills: ['F01', 'F05', 'D01', 'D02', 'D03'],
    story: { learned: [...lessons.map(x => x.id), ...explanations.map(x => x.id), 'intro', 'first-evening', 'first-week'], opened: [], hints: false },
  });
  state.ledger.openingMinor = state.cashMinor;
  await seedSave(page, state);
  await page.reload();
  await resume(page);
  // The fullscreen note of a browser that has none.
  await button(page, 'Зрозуміло').tap();

  await button(page, 'Декор').tap();
  const name = page.getByRole('textbox', { name: 'Назва бістро' });
  await name.fill('Bistro');
  await expect(button(page, 'Назвати')).toBeDisabled();
  await name.fill('У бабусі Зої');
  await button(page, 'Назвати').tap();
  await expect.poll(async () => (await saved(page)).bistro.name).toBe('У бабусі Зої');
  for (const [group, colour] of [['Підлога', 'Горіх'], ['Стіни', 'Троянда']] as const) {
    const choice = page.getByRole('group', { name: group }).getByRole('button', { name: colour });
    await choice.tap();
    await expect(choice).toHaveAttribute('aria-pressed', 'true');
  }
  await page.screenshot({ path: test.info().outputPath('decor-tab.png') });
  const row = (name: string) => page.locator('.night-item-card', { hasText: name });
  await row('Рослина').locator('summary').tap();
  await expect(row('Рослина')).toContainText('80 ₴');
  await expect(row('Рослина')).toContainText('без прикраси 50, з нею 55');
  const buy = async (piece: string) => {
    const card = row(piece);
    if (!await card.evaluate(el => (el as HTMLDetailsElement).open)) await card.locator('summary').tap();
    await button(page, `Купити: ${piece}`).tap();
    await expect(button(page, new RegExp(`^Продати .*${piece}$`))).toBeVisible();
    // The next button may scroll to the same spot, where a tap this soon would count as a double tap.
    await page.waitForTimeout(600);
  };
  for (const piece of ['Рослина', 'Лампа', 'Вініловий програвач']) await buy(piece);
  await expect(row('Рослина')).toContainText('без прикраси 70, з нею 75');
  for (const piece of ['Великий фікус', 'Гірлянда', 'Сімейні фото', 'Картина з соняхами', 'Бабусин буфет']) await buy(piece);
  const atmosphere = page.getByRole('table', { name: 'Атмосфера залу' });
  await expect(atmosphere.getByRole('row', { name: /^Зелень/ })).toContainText('Рослина +5, Великий фікус +8+10 з 10');
  await expect(atmosphere.getByRole('row', { name: /^Атмосфера/ })).toContainText('100 з 100');
  await atmosphere.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('decor-atmosphere.png') });
  await button(page, 'Магазин').tap();
  const knife = row('Професійний ніж');
  await knife.locator('summary').tap();
  await expect(knife).toContainText('Потрібна навичка «Точна рука»');
  await expect(knife).toContainText('саме 4,5 с → 3,6 с, руками 2,3 с → 1,8 с');
  await button(page, 'Купити: Професійний ніж').tap();
  await expect(knife.getByRole('button', { name: 'Куплено' })).toBeDisabled();
  await expect.poll(async () => (await saved(page)).items).toContain('pro-knife');
  await page.screenshot({ path: test.info().outputPath('shop.png') });

  // After a reload the title already wears the name.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('У бабусі Зої');
  await resume(page);
  await button(page, 'Зрозуміло').tap();
  await button(page, 'Декор').tap();
  await expect(name).toHaveValue('У бабусі Зої');
  await expect(page.getByRole('group', { name: 'Підлога' }).getByRole('button', { name: 'Горіх' })).toHaveAttribute('aria-pressed', 'true');

  // A sold piece leaves the hall with it.
  await row('Великий фікус').locator('summary').tap();
  await button(page, /^Продати .*Великий фікус$/).tap();
  await expect(button(page, 'Купити: Великий фікус')).toBeVisible();

  // The morning's hall shows the name over the door, the colours and every piece still owned.
  await button(page, 'Перейти до ранку').tap();
  await button(page, 'Огляд').tap();
  await expect.poll(() => page.evaluate(() => window.__bistro?.nameSign?.())).toBe('У бабусі Зої');
  await expect.poll(() => page.evaluate(() => window.__bistro?.hallDecor?.())).toEqual({
    floor: 'walnut', wall: 'rose',
    pieces: ['plant', 'lamp', 'sideboard', 'record-player', 'garland', 'painting', 'family-photos'],
  });
  for (const id of ['plant', 'sideboard', 'garland', 'family-photos', 'pro-knife']) {
    expect(await page.evaluate(id => window.__bistro?.decorProp?.(id)?.sheet, id), id).toBe('decor');
  }
  expect(await page.evaluate(() => window.__bistro?.decorProp?.('ficus'))).toBeNull();
  await cameraSettled(page);
  await page.screenshot({ path: test.info().outputPath('decor-hall.png') });
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => (await saved(page)).phase).toBe('service');
  const [first] = (await saved(page)).arrivals;
  const tick = await page.evaluate(() => window.__bistro!.session!().tick);
  await page.evaluate(count => window.__bistro!.advanceFrames!(count), first!.tick + first!.patience + 100 - tick);
  // Selling the ficus leaves just the plant's five points of the ten for greenery.
  await expect.poll(async () => (await saved(page)).reviews[0]?.scores.atmosphere, { timeout: 20_000 }).toBe(95);
});

/** A morning with every dish on the board and the widest name the game accepts over the door. */
function fullBoard(hall: 'start' | 'large') {
  const state = fullNight();
  state.lab.book = allDishes.filter(dish => dish.base).map((dish, i) => ({ variantId: dish.id, name: ['Зелений сад', 'Ніжна юшка', 'Тепла мрія', 'Вершкові хмарки'][i]! }));
  state.items.push('chalkboard');
  state.menu = knownDishes(state).map(({ id }) => id);
  state.newRecipes.announced = [...state.menu];
  state.bistro.name = 'Щ'.repeat(24);
  startNextDay(state);
  if (hall === 'start') Object.assign(state, { built: [], tableWares: createGameState(1).tableWares });
  return state;
}

for (const hall of ['start', 'large'] as const) {
  for (const terrace of [false, true]) {
    for (const viewport of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
      test(`the longest name clears all menu lines, ${hall} hall, terrace ${terrace}, ${viewport.width}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
        await page.goto('/?renderer=canvas');
        const state = fullBoard(hall);
        state.built = state.built.filter(id => id !== 'terrace');
        if (terrace) state.built.push('terrace');
        state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
        await seedSave(page, state);
        await page.reload();
        await resume(page);
        await button(page, 'Зрозуміло').tap();
        await button(page, 'Огляд').tap();
        await cameraSettled(page);
        const signs = await page.evaluate(() => window.__bistro!.signs!());
        expect(await page.evaluate(() => window.__bistro!.nameSign!())).toBe('Щ'.repeat(24));
        expect(signs.lines).toHaveLength(state.menu.length);
        expect(signs.board).not.toBeNull();
        expect(signs.board!.left).toBeGreaterThanOrEqual(0);
        expect(signs.board!.top).toBeGreaterThanOrEqual(0);
        expect(signs.board!.right).toBeLessThanOrEqual(viewport.width);
        expect(signs.board!.bottom).toBeLessThanOrEqual(viewport.height);
        expect(signs.name.left).toBeGreaterThanOrEqual(0);
        expect(signs.name.right).toBeLessThanOrEqual(viewport.width);
        expect(signs.name.top).toBeGreaterThanOrEqual(0);
        expect(signs.name.bottom).toBeLessThanOrEqual(viewport.height);
        for (const line of signs.lineBoxes) {
          expect(signs.name.bottom <= line.top || signs.name.top >= line.bottom ||
            signs.name.right <= line.left || signs.name.left >= line.right).toBe(true);
        }
        await page.screenshot({ path: test.info().outputPath(`name-${hall}-${terrace}-${viewport.width}.png`) });
      });
    }
  }
}

for (const hall of ['start', 'large'] as const) {
  for (const terrace of [false, true]) {
    for (const viewport of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
      for (const automatic of [false, true]) {
        test(`unavailable prices and ${automatic ? 'automatic' : 'manual'} strikeouts, ${hall} hall, terrace ${terrace}, ${viewport.width}`, async ({ page }) => {
          await page.setViewportSize(viewport);
          await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
          const state = fullBoard(hall);
          state.built = state.built.filter(id => id !== 'terrace');
          if (terrace) state.built.push('terrace');
          state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
          if (automatic) {
            state.items.push('auto-stop-list');
            state.batches.forEach(batch => { batch.count = 0; });
            state.preps = [];
          } else state.stopList = [...state.menu];
          await page.goto('/?renderer=canvas');
          await seedSave(page, state);
          await page.reload();
          await resume(page);
          await button(page, 'Зрозуміло').tap();
          await button(page, 'Огляд').tap();
          await cameraSettled(page);
          const signs = await page.evaluate(() => window.__bistro!.signs!());
          expect(signs.strikes.length).toBeGreaterThan(0);
          expect(signs.lines).toHaveLength(state.menu.length);
          expect(signs.lines.every(line => / · \d+(?:\.\d+)? ₴$/.test(line))).toBe(true);
          expect(signs.board).not.toBeNull();
          const board = signs.board!;
          expect(board.left).toBeGreaterThanOrEqual(0);
          expect(board.top).toBeGreaterThanOrEqual(0);
          expect(board.right).toBeLessThanOrEqual(viewport.width);
          expect(board.bottom).toBeLessThanOrEqual(viewport.height);
          for (const line of signs.lineBoxes) {
            expect(line.left).toBeGreaterThanOrEqual(board.left);
            expect(line.top).toBeGreaterThanOrEqual(board.top);
            expect(line.right).toBeLessThanOrEqual(board.right);
            expect(line.bottom).toBeLessThanOrEqual(board.bottom);
          }
          for (const strike of signs.strikes) {
            const line = signs.lineBoxes.find(box => strike.top >= box.top && strike.bottom <= box.bottom && strike.left >= box.left - 2 && strike.right <= box.right);
            expect(line).toBeDefined();
            expect(strike.right).toBeLessThan(line!.right - 4);
          }
          if (automatic) {
            expect(await page.evaluate(() => window.__bistro!.decorProp!('auto-stop-list'))).not.toBeNull();
            expect(signs.automatic).not.toBeNull();
            expect(signs.board!.left).toBeLessThanOrEqual(signs.automatic!.left);
            expect(signs.board!.top).toBeLessThanOrEqual(signs.automatic!.top);
            expect(signs.board!.right).toBeGreaterThanOrEqual(signs.automatic!.right);
            expect(signs.board!.bottom).toBeGreaterThanOrEqual(signs.automatic!.bottom);
            if (hall === 'large' && terrace && viewport.width === 844)
              await page.screenshot({ path: test.info().outputPath('automatic-strikes.png') });
          }
        });
      }
    }
  }
}

test('the automatic display stays inside the board bounds with a short menu', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = fullBoard('start');
  state.built = state.built.filter(id => id !== 'terrace');
  state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
  state.menu = state.menu.slice(0, 1);
  state.batches = state.batches.filter(batch => !batch.emergency);
  state.stopList = [];
  state.items.push('auto-stop-list');
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await resume(page);
  await button(page, 'Зрозуміло').tap();
  await button(page, 'Огляд').tap();
  await cameraSettled(page);
  const { board, automatic } = await page.evaluate(() => window.__bistro!.signs!());
  expect(board).not.toBeNull();
  expect(automatic).not.toBeNull();
  expect(board!.left).toBeLessThanOrEqual(automatic!.left);
  expect(board!.top).toBeLessThanOrEqual(automatic!.top);
  expect(board!.right).toBeGreaterThanOrEqual(automatic!.right);
  expect(board!.bottom).toBeGreaterThanOrEqual(automatic!.bottom);
});


for (const hall of ['start', 'large'] as const) {
  for (const terrace of [false, true]) {
    for (const viewport of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
      for (const automatic of [false, true]) {
        for (const count of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) {
          test(`the ${count}-dish board clears the entrance and tables, ${hall}, terrace ${terrace}, ${viewport.width}, automatic ${automatic}`, async ({ page }) => {
            await page.setViewportSize(viewport);
            await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
            const state = fullBoard(hall);
            state.built = state.built.filter(id => id !== 'terrace');
            if (terrace) state.built.push('terrace');
            state.tableWares = Object.fromEntries(Object.keys(roomOf(state).layout.guestCells.seats).map(id => [id, null]));
            state.menu = state.menu.slice(0, count);
            state.batches = state.batches.filter(batch => !batch.emergency);
            state.stopList = [...state.menu];
            if (automatic) {
              state.items.push('auto-stop-list');
              state.batches.forEach(batch => { batch.count = 0; });
              state.preps = [];
            }
            await page.goto('/?renderer=canvas');
            await seedSave(page, state);
            await page.reload();
            await resume(page);
            await button(page, 'Зрозуміло').tap();
            await button(page, 'Огляд').tap();
            await cameraSettled(page);
            const { board, obstacles, name, lines, lineBoxes, strikes, automatic: display } = await page.evaluate(() => window.__bistro!.signs!());
            expect(lines).toHaveLength(count);
            expect(lines.every(line => / · \d+(?:\.\d+)? ₴$/.test(line))).toBe(true);
            expect(strikes).toHaveLength(count);
            expect(board).not.toBeNull();
            expect(board!.left).toBeGreaterThanOrEqual(0);
            expect(board!.top).toBeGreaterThanOrEqual(0);
            expect(board!.right).toBeLessThanOrEqual(viewport.width);
            expect(board!.bottom).toBeLessThanOrEqual(viewport.height);
            for (const [id, box] of Object.entries({ ...obstacles, name })) {
              expect(board!.bottom <= box.top || board!.top >= box.bottom || board!.right <= box.left || board!.left >= box.right, id).toBe(true);
            }
            for (const line of lineBoxes) {
              expect(line.left).toBeGreaterThanOrEqual(board!.left);
              expect(line.top).toBeGreaterThanOrEqual(board!.top);
              expect(line.right).toBeLessThanOrEqual(board!.right);
              expect(line.bottom).toBeLessThanOrEqual(board!.bottom);
            }
            for (const [i, line] of lineBoxes.entries()) {
              for (const other of lineBoxes.slice(i + 1)) {
                expect(line.bottom <= other.top || line.top >= other.bottom || line.right <= other.left || line.left >= other.right).toBe(true);
              }
              if (display) expect(line.bottom <= display.top || line.top >= display.bottom || line.right <= display.left || line.left >= display.right).toBe(true);
            }
            for (const strike of strikes) {
              const line = lineBoxes.find(box => strike.top >= box.top && strike.bottom <= box.bottom && strike.left >= box.left - 2 && strike.right <= box.right);
              expect(line).toBeDefined();
              expect(strike.right).toBeLessThan(line!.right - 4);
            }
            if (automatic) {
              expect(display).not.toBeNull();
              expect(display!.left).toBeGreaterThanOrEqual(board!.left);
              expect(display!.top).toBeGreaterThanOrEqual(board!.top);
              expect(display!.right).toBeLessThanOrEqual(board!.right);
              expect(display!.bottom).toBeLessThanOrEqual(board!.bottom);
            }
            if (hall === 'large' && terrace && viewport.width === 844 && automatic && count === 16)
              await page.screenshot({ path: test.info().outputPath('full-dish-board.png') });
          });
        }
      }
    }
  }
}
