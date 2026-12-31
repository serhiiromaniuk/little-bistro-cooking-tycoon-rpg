// The first night, led by its hints, then what the guest book, the report and the skill map keep (T19,
// T20, Q25). The test clock hurries the waiting.
import type { Page } from '@playwright/test';
import { collect, advanceUntil, cameraSettled, expect, savedSlots, seedSave, targetPoint, test, skipComic, ticketOf, oneEngine } from './fixtures';
import { startLayout } from '../../src/content/layout';
import { guestTypes } from '../../src/content/guests';
import type { Guest } from '../../src/core/guests';
import { skills } from '../../src/content/skills';
import { createGameState } from '../../src/core/state';
import { awaitEggs, plated, takeWares } from '../unit/waiting';
import { fullNight } from './late-game-fixture';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page) => (await savedSlots(page)).primary?.state;
const card = (page: Page) => page.locator('.hint-card');
const scene = (page: Page) => page.locator('.story-lines');

/** No fullscreen here, so the Home Screen note comes up as on an iPhone; a player puts it away. */
const dismissNote = (page: Page) => page.locator('.fullscreen-note button').tap();

/** From a reloaded page back into the game, which waits on the pause screen. */
async function reloadAndContinue(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await dismissNote(page);
}

for (const width of [667, 844]) for (const large of [false, true]) for (const keyboard of [false, true]) test(`the stock hint follows its ingredient with another in the basket at ${width}, large text ${large}, keyboard ${keyboard}`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 667 ? 320 : 390 });
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  Object.assign(state, { phase: 'night', batches: [] });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);
  await expect(card(page)).toHaveAttribute('data-lesson', 'stock');
  const outlined = page.locator('.night-content [data-hinted]');
  const summary = page.locator('.night-stock-card summary[data-hinted]');
  await expect(outlined).toHaveCount(1);
  await expect(summary).toBeVisible();
  const other = page.locator('.night-stock-card').filter({ hasNot: page.locator('summary[data-hinted]') }).first();
  await other.locator('summary').tap();
  await other.getByRole('button', { name: /^Більше:/ }).tap();
  await expect(outlined).toHaveCount(1);
  await expect(summary).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('stock-hint.png') });
  await summary.tap();
  const plus = page.locator('.night-stock-card button[data-hinted]');
  await expect(outlined).toHaveCount(1);
  await expect(plus).toBeVisible();
  if (keyboard) {
    await plus.focus();
    await page.keyboard.press('Enter');
  } else await plus.tap();
  await expect(outlined).toHaveText('Купити запаси');
  if (keyboard) await expect(outlined).toBeFocused();
  const [action, body] = await Promise.all([outlined.boundingBox(), page.locator('.night-body').boundingBox()]);
  expect(action!.y).toBeGreaterThanOrEqual(body!.y - 1);
  expect(action!.y + action!.height).toBeLessThanOrEqual(body!.y + body!.height + 1);
  await page.screenshot({ path: test.info().outputPath('stock-purchase-hint.png') });
  if (!keyboard) await outlined.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Запаси та кошик' })).toBeFocused();
  await expect.poll(async () => (await saved(page))?.story.learned).toContain('stock');
});

test('the first night leads by its hints to a purchase and the guest book, which keeps the next day’s guest', oneEngine, async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  // The day itself is played in first-day.spec; here its service ends with nobody left to serve.
  const state = createGameState(0);
  Object.assign(state, { phase: 'service', story: { learned: ['intro'], opened: [], hints: true } });
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(8000));
    return (await saved(page))?.phase;
  }, { timeout: 30_000 }).toBe('evening');
  await expect(page.getByRole('dialog', { name: 'Перший вечір' })).toBeVisible();
  await skipComic(page);
  // The strip goes before the save that it was seen; a reload in between would show it again.
  await expect.poll(async () => (await saved(page))?.story.learned).toContain('first-evening');

  await reloadAndContinue(page);
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  await expect(scene(page)).toHaveCount(0);

  await button(page, 'До ночі').tap();
  await expect(card(page)).toHaveAttribute('data-lesson', 'shop');
  await expect(card(page)).toContainText('Купи стільці');
  // The outline is on the tab first, then on what to buy there.
  const outlined = page.locator('.night-paper [data-hinted]');
  await expect(outlined).toHaveText('Магазин');
  await page.screenshot({ path: test.info().outputPath('night-hint.png') });
  await outlined.tap();
  await expect(outlined).toContainText('Зручні стільці');
  await outlined.tap();
  await expect(outlined).toHaveText('Купити: Зручні стільці');
  await page.screenshot({ path: test.info().outputPath('shop-action-hint.png') });
  await outlined.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Куплено/ })).toBeVisible();
  await expect(page.locator('.night-item-card', { hasText: 'Зручні стільці' }).locator('summary')).toBeFocused();
  await expect.poll(async () => (await saved(page))?.items).toEqual(['comfy-chairs']);

  await page.setViewportSize({ width: 667, height: 320 });
  // Nothing is there that cannot be used yet.
  for (const name of ['Книга', 'Персонал', 'Будівництво', 'Лабораторія']) await expect(button(page, name)).toHaveCount(0);
  await button(page, 'Герої').tap();
  await expect(page.getByRole('region', { name: 'Міра' })).toContainText('очок: 1');
  // F03 is the locked node in Lev's row.
  await page.getByRole('button', { name: /Не перша моя сковорідка/ }).tap();
  await expect(page.locator('.skill-details')).toContainText('Спершу вивчи «Точна рука»');
  await button(page, 'Закрити').tap();
  const map = page.getByRole('group', { name: 'Карта навичок' });
  await button(page, 'Зменшити').tap();
  const sizes = await map.locator('button').evaluateAll(nodes => nodes.map(node => {
    const { width, height } = node.getBoundingClientRect();
    return Math.min(width, height);
  }));
  expect(sizes.length).toBeGreaterThan(0);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
  await button(page, 'Збільшити').tap();
  await button(page, 'Збільшити').tap();
  await button(page, 'Збільшити').tap();
  // Playwright's mobile WebKit cannot send wheel or swipe gestures; exercise the scroll container directly.
  await map.evaluate(el => el.scrollBy(250, 150));
  await expect.poll(() => map.evaluate(el => el.scrollLeft + el.scrollTop)).toBeGreaterThan(0);
  await button(page, 'Зменшити').tap();
  await button(page, 'Запаси').tap();
  // The night's last hint leads on to the guest book: its tab, its node, then the button.
  await expect(card(page)).toHaveAttribute('data-lesson', 'skill');
  await expect(outlined).toHaveText('Герої');
  await outlined.tap();
  await expect(outlined).toContainText('Цікаві спостереження');
  await outlined.tap();
  await expect(outlined).toHaveText('Вивчити');
  await outlined.tap();
  await expect(card(page)).toHaveAttribute('data-lesson', 'prices');
  await expect.poll(async () => (await saved(page))?.skills).toEqual(['D01']);

  await reloadAndContinue(page);
  await expect(page.getByRole('heading', { name: 'Ніч · День 1' })).toBeVisible();
  await expect(scene(page)).toHaveCount(0);
  await expect(card(page)).toHaveAttribute('data-lesson', 'prices');

  // The guest book has appeared, and stays new over a reload until it is opened.
  await expect(button(page, 'Книга')).toHaveAccessibleDescription('Нове');
  await button(page, 'Герої').tap();
  await expect(page.getByRole('region', { name: 'Міра' })).toContainText('Вивчено: Цікаві спостереження');
  await page.screenshot({ path: test.info().outputPath('heroes.png') });
  await button(page, 'Книга').tap();
  await expect(button(page, 'Книга')).toHaveAccessibleDescription('');
  await expect.poll(async () => (await saved(page))?.story.opened).toEqual(['book']);
  await expect(page.locator('.book-tab section').filter({ hasText: 'Студент' })).toContainText('Невідомих фактів: 3');
  await button(page, 'Меню').tap();
  await page.locator('.night-panel details', { hasText: 'Тост із сиром' }).locator('summary').tap();
  await button(page, 'Прибрати: Тост із сиром').tap();
  await expect(button(page, 'Додати: Тост із сиром')).toBeVisible();
  await page.locator('.night-panel details', { hasText: 'Яєчня' }).locator('summary').tap();
  await button(page, 'Прибрати: Яєчня').tap();
  await expect(button(page, 'Додати: Яєчня')).toBeVisible();
  await button(page, 'Перейти до ранку').tap();
  await expect(scene(page)).toHaveAttribute('data-scene', 'second-morning');
  await expect.poll(async () => (await saved(page))?.day).toBe(2);
  await reloadAndContinue(page);
  await expect(page.locator('.hud-info')).toContainText('День 2');
  await expect(scene(page)).toHaveCount(0);
  await button(page, 'Відкрити').tap();
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(100));
    return (await saved(page))?.guests.some(g => g.phase === 'ordering');
  }, { timeout: 30_000 }).toBe(true);
  const guest = (await saved(page))!.guests.find(g => g.phase === 'ordering')!;
  const tapTarget = async (id: string) => { const point = await targetPoint(page, id); await page.touchscreen.tap(point.x, point.y); };
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  await tapTarget(guest.tableId!);
  const ticket = page.locator('.ticket');
  const ticketSays = (label: RegExp) => advanceUntil(page, () => ticket.and(page.getByLabel(label)).count()).toBe(1);
  await advanceUntil(page, () => ticketOf(page, 'Чай').count()).toBe(1);
  await expect(ticket).toHaveAttribute('aria-label', /^Чай/, { timeout: 10000 });
  await page.getByRole('button', { name: /^Лев,/ }).tap();
  await collect(page, 'tea-corner');
  await tapTarget('stove');
  await ticketSays(/Готовий/);
  await expect(ticket).toHaveAttribute('aria-label', /Готовий/, { timeout: 20000 });
  await tapTarget('stove');
  await tapTarget('counter');
  await advanceUntil(page, () => button(page, 'Хай робить сам').isVisible()).toBe(true);
  await expect(button(page, 'Хай робить сам')).toBeVisible();
  await button(page, 'Хай робить сам').tap();
  await advanceUntil(page, async () => (await page.evaluate(() => window.__bistro!.heroes!()))[0]!.carrying?.stepsDone).toBe(3);
  await tapTarget('pass');
  await ticketSays(/На видачі/);
  await expect(ticket).toHaveAttribute('aria-label', /На видачі/, { timeout: 10000 });
  await page.getByRole('button', { name: /^Міра,/ }).tap();
  await tapTarget('pass');
  await advanceUntil(page, async () => (await page.evaluate(() => window.__bistro!.heroes!()))[1]!.carrying?.dishId).toBe('tea');
  await tapTarget(guest.tableId!);
  await ticketSays(/Їсть/);
  await expect(ticket).toHaveAttribute('aria-label', /Їсть/, { timeout: 10000 });
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(300));
    return Object.keys((await saved(page))?.book.facts ?? {}).length;
  }, { timeout: 30000 }).toBeGreaterThan(0);
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(8000));
    return (await saved(page))?.phase;
  }, { timeout: 30000 }).toBe('evening');
  await button(page, 'До ночі').tap();
  await button(page, 'Книга').tap();
  await expect(page.locator('.book-tab')).toContainText('день 2');
  const section = page.locator('.book-tab section').filter({ hasText: guestTypes.find(type => type.id === guest.type)!.name });
  await expect(section).toContainText('Обслужено: 1');
  await expect(section).toContainText(guest.returnsDishes ? 'Повертає посуд до каси' : 'Залишає посуд на столі');
  await page.screenshot({ path: test.info().outputPath('book.png') });
  const bookText = await page.locator('.book-tab').innerText();
  await reloadAndContinue(page);
  await button(page, 'Книга').tap();
  await expect.poll(() => page.locator('.book-tab').innerText()).toBe(bookText);

});

test('the Day 2 guest types come into the room and the book keeps what the office guest did', oneEngine, async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  Object.assign(state, { day: 2, phase: 'service', skills: ['D01', 'D02'], menu: ['tea'], activeCharacterId: 'hero-2' });
  const { seats, queue } = startLayout.guestCells;
  const guest = (n: number, type: Guest['type'], patience: number, tableId: 'table-1' | 'table-2' | null): Guest => ({ id: `g2-${n}`, tick: 0, type,
    budgetMinor: 10_000, returnsDishes: false, substituted: false, greeted: false, warned: false, patience, phase: tableId ? 'ordering' : 'queue', sinceTick: 0, quality: null,
    ware: null, tableId, cell: { ...(tableId ? seats[tableId] : queue[0]!) }, path: [], stepTicks: 0 });
  state.guests = [guest(1, 'office', 1400, 'table-1'), guest(2, 'couple', 2200, 'table-2'), guest(3, 'gourmet', 2000, null)];
  // The tea is already in Mira's hands: the kitchen is played through by the test above.
  state.characters[1]!.carrying = plated(100, 'tea');
  takeWares(state);
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const tapTable = async () => { const point = await targetPoint(page, 'table-1'); await page.touchscreen.tap(point.x, point.y); };
  await targetPoint(page, 'table-1');
  await page.screenshot({ path: test.info().outputPath('guests.png') });
  await tapTable();
  await expect(page.locator('.ticket')).toHaveAttribute('aria-label', /^Чай/, { timeout: 10_000 });
  await tapTable();
  await expect(page.locator('.ticket')).toHaveAttribute('aria-label', /Їсть/, { timeout: 10_000 });
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(8000));
    return (await saved(page))?.phase;
  }, { timeout: 30_000 }).toBe('evening');
  await button(page, 'До ночі').tap();
  await button(page, 'Книга').tap();
  const section = page.locator('.book-tab section').filter({ hasText: 'Офісний гість' });
  await expect(section).toContainText('Обслужено: 1');
  await expect(section).toContainText('Обирає легкі страви · день 2');
  await expect(section).toContainText('Залишає посуд на столі');
  await section.getByText('Замовлення та вподобання').tap();
  await expect(section).toContainText('Замовлень: 1');
  await expect(section).toContainText('День 2: Чай');
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('new-guest-book.png') });
  await reloadAndContinue(page);
  await button(page, 'Книга').tap();
  await section.getByText('Замовлення та вподобання').tap();
  await expect(section).toContainText('День 2: Чай');
});

test('Mira warns a waiting guest once, and the warning stays spent after a reload', oneEngine, async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(0));
  Object.assign(state, { phase: 'service', skills: ['D03', 'D04'] });
  state.story.hints = false;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);
  const ticket = page.locator('.ticket');
  const warn = button(page, 'Попередити');
  const openTicket = () => ticket.getByRole('button').tap();
  // Lev is in front, and the hall is not his.
  await openTicket();
  await warn.tap();
  await expect(page.locator('.switch-prompt')).toContainText('Це робота Міри');
  await button(page, 'Перемкнути').tap();
  await page.setViewportSize({ width: 667, height: 320 });
  await cameraSettled(page);
  await openTicket();
  await page.screenshot({ path: test.info().outputPath('warning-offer.png') });
  await warn.tap();
  await openTicket();
  await expect(button(page, 'Міра йде')).toBeDisabled();
  await expect(ticket).toHaveAttribute('aria-label', /попереджено/, { timeout: 15_000 });
  await expect(warn).toHaveCount(0);
  await button(page, 'Закрити').tap();
  await expect.poll(async () => (await saved(page))?.guests[0]?.warned).toBe(true);
  await page.screenshot({ path: test.info().outputPath('warning-spent.png') });
  await reloadAndContinue(page);
  await expect(ticket).toHaveAttribute('aria-label', /попереджено/);
  await openTicket();
  await expect(page.locator('.ticket-panel')).toContainText('Гостя попереджено');
  await expect(warn).toHaveCount(0);
});

test('the week report survives a reload, its choice opens the shop and the game goes on into Day 8', oneEngine, async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  // Six finished days, and the seventh with nobody left to serve.
  state.history = [1, 2, 3, 4, 5, 6].map(day => ({ day, openingMinor: 80_000 + day * 10_000, closingMinor: 90_000 + day * 10_000, revenueMinor: 20_000, cogsMinor: 6000,
    wasteMinor: day === 5 ? 2400 : 0, upkeepMinor: 10_000, repairMinor: 0, wagesMinor: 0, purchasesMinor: 0, equipmentMinor: 0, resaleMinor: 0, loanMinor: 0, repaymentMinor: 0,
    tally: { arrived: 5, paid: 4, lost: { food: 1 }, served: { tea: 4 }, servedByStaff: {}, tipsMinor: 0, missing: {}, wasted: day === 5 ? { burnt: 2400 } : {}, helped: {} }, reputation: 6700, reviewCount: 4 }));
  Object.assign(state, { day: 7, phase: 'service', tick: 6000, cashMinor: 150_000, ledger: { openingMinor: 150_000, entries: [] }, reputation: 6700 });
  state.story.learned = ['intro', 'first-payment', 'first-evening', 'second-morning', 'third-morning', 'fourth-morning', 'fifth-morning', 'sixth-morning', 'seventh-morning', 'first-waste'];
  state.story.hints = false;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);
  await expect.poll(async () => {
    await page.evaluate(() => window.__bistro?.advanceFrames?.(100));
    return (await saved(page))?.phase;
  }, { timeout: 30_000 }).toBe('evening');
  const week = page.locator('.report-week');
  await expect(week).toContainText('обслуговано 24 з 30 гостей');
  await expect(week.locator('.report-total').last()).toContainText('1 400 ₴');
  await expect(page.getByRole('dialog', { name: 'Перший тиждень' })).toBeVisible();
  await skipComic(page);
  // The strip goes before the save that it was seen; a reload in between would show it again.
  await expect.poll(async () => (await saved(page))?.story.learned).toContain('first-week');

  await reloadAndContinue(page);
  await expect(week).toContainText('обслуговано 24 з 30 гостей');
  await expect(scene(page)).toHaveCount(0);
  await week.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('week-report.png') });
  await page.locator('.report-advice button').filter({ hasText: 'Зручні стільці' }).tap();
  await expect(page.getByRole('heading', { name: 'Ніч · День 7' })).toBeVisible();
  await page.locator('.night-item-card summary', { hasText: 'Зручні стільці' }).tap();
  await button(page, 'Купити: Зручні стільці').tap();
  await expect.poll(async () => (await saved(page))?.items).toEqual(['comfy-chairs']);
  await button(page, 'Перейти до ранку').tap();
  await expect.poll(async () => (await saved(page))?.day).toBe(8);
  await reloadAndContinue(page);
  await expect(page.locator('.hud-info')).toContainText('День 8');
  await expect(button(page, 'Відкрити')).toBeVisible();
});

// The narrowest and the widest phone: the others lie between them.
for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) for (const side of ['left', 'right'] as const) for (const large of [false, true]) {
  test(`skill map ${size.width} remains readable and operable at minimum zoom with ${side} inset, large text ${large}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    const state = createGameState(0);
    Object.assign(state, { day: 2, phase: 'night', skills: ['D03'] });
    state.growth['hero-2'] = { level: 3, xp: 0, sp: 1, today: 0 };
    state.story.hints = false;
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await reloadAndContinue(page);
    await page.locator('.game-screen').evaluate((el, side) => (el as HTMLElement).style.setProperty(`--safe-${side}`, '44px'), side);
    await button(page, 'Герої').tap();
    const map = page.getByRole('group', { name: 'Карта навичок' });
    await button(page, 'Зменшити').tap();
    const nodes = map.locator('.skill-node');
    // Day 2 with nothing written off: the hidden skills are not there.
    const shown = skills.filter(skill => !skill.hidden).length;
    await expect(nodes).toHaveCount(shown);
    for (let i = 0; i < shown; i++) {
      const node = nodes.nth(i);
      await node.scrollIntoViewIfNeeded();
      const metrics = await node.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const label = el.querySelector('span:last-child')!;
        return { width: rect.width, height: rect.height, labelWidth: label.scrollWidth, labelClient: label.clientWidth,
          labelHeight: label.scrollHeight, nodeHeight: el.clientHeight };
      });
      expect(metrics.width).toBeGreaterThanOrEqual(44);
      expect(metrics.height).toBeGreaterThanOrEqual(44);
      expect(metrics.labelWidth).toBeLessThanOrEqual(metrics.labelClient + 1);
      expect(metrics.labelHeight).toBeLessThanOrEqual(metrics.nodeHeight);
    }
    await expect(nodes.filter({ has: page.locator('[class="skill-mark"]') })).toHaveCount(shown);
    await expect(map.locator('[data-state="owned"]')).toHaveCount(1);
    await expect(map.locator('[data-state="available"]').first()).toBeAttached();
    await expect(map.locator('[data-state="locked"]').first()).toBeAttached();
    await page.getByRole('button', { name: /Я не можу розірватися/ }).tap();
    const details = page.locator('.skill-details');
    await expect(details).toContainText('прибиральника, що й посуд носить');
    const text = details.locator('.skill-text');
    await text.evaluate(el => { el.scrollTop = el.scrollHeight; });
    expect(await text.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
    for (const control of [button(page, 'Закрити'), button(page, 'Вивчити'), button(page, 'Збільшити'), button(page, 'Зменшити')]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(side === 'left' ? 44 : 0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(size.width - (side === 'right' ? 44 : 0));
      expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
    }
    await page.screenshot({ path: test.info().outputPath(`skill-map-${side}.png`) });
    const before = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
    await button(page, 'Збільшити').tap();
    await map.evaluate(el => { el.scrollLeft = 0; el.scrollTop = 0; el.scrollBy(250, 150); });
    await expect.poll(() => map.evaluate(el => el.scrollLeft + el.scrollTop)).toBeGreaterThan(0);
    await button(page, 'Зменшити').tap();
    expect(await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }))).toEqual(before);
    await button(page, 'Закрити').tap();
  });
}

test('a staff skill link puts keyboard focus on its destination', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(1);
  state.skills = ['F05', 'F06', 'D01', 'D02', 'J01', 'D03', 'D11'];
  state.reachedBuildMoney = true;
  state.items = ['breakfast-book'];
  state.story = fullNight().story;
  state.lab.book = [{ variantId: 'toast-cheese-mozzarella', name: 'Найніжніша сирна мрія' }];
  state.menu.push('pancakes', 'toast-cheese-mozzarella');
  state.mastery = { toast: 8 };
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);
  await button(page, 'Бістро').tap();
  await button(page, 'Персонал').tap();
  const card = page.locator('.night-body details').filter({ has: page.locator('button', { hasText: 'До навички' }) }).first();
  await card.locator('summary').tap();
  const link = card.getByRole('button', { name: /^До навички/ });
  await link.focus();
  await page.keyboard.press('Enter');
  const selected = page.locator('.skill-node[aria-pressed="true"]');
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
});

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) test(`the map finds J02 and follows both routes at ${size.width}`, async ({ page }) => {
  await page.setViewportSize(size);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  // Day 2 with nothing written off: F08, D09 and D10 are hidden.
  Object.assign(state, { day: 2, phase: 'night' });
  state.story.hints = false;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);
  await page.locator('.game-screen').evaluate(el => {
    for (const side of ['left', 'right']) (el as HTMLElement).style.setProperty(`--safe-${side}`, '44px');
    (el as HTMLElement).style.setProperty('--safe-bottom', '21px');
  });
  // The diagnostics button of the test build lies over the panel; the game has none.
  await page.addStyleTag({ content: '.dev-panel { display: none; }' });
  await button(page, 'Герої').tap();
  const map = page.getByRole('group', { name: 'Карта навичок' });
  const details = page.locator('.skill-details');
  const search = page.getByRole('searchbox', { name: 'Пошук навички' });
  const scrolled = () => page.evaluate(() => [window.scrollX, window.scrollY, document.scrollingElement!.scrollTop]);
  const still = await scrolled();

  /** The details are open on the skill, and its node is as near the middle of the view as the board's edges allow. */
  async function at(name: string) {
    await expect(details.locator('h3')).toHaveText(name);
    const node = map.locator('.skill-node[aria-pressed="true"]');
    await expect(node).toHaveAttribute('aria-label', new RegExp(`^${name},`));
    await expect(node).toBeFocused();
    const off = await map.evaluate(view => {
      const node = view.querySelector<HTMLElement>('.skill-node[aria-pressed="true"]')!;
      const near = (middle: number, size: number, whole: number, scroll: number) => Math.abs(scroll - Math.max(0, Math.min(whole - size, middle - size / 2)));
      return [near(node.offsetLeft, view.clientWidth, view.scrollWidth, view.scrollLeft), near(node.offsetTop, view.clientHeight, view.scrollHeight, view.scrollTop)];
    });
    expect(Math.max(...off), `${name} is off the middle`).toBeLessThanOrEqual(2);
    await expect(node).toBeInViewport({ ratio: 1 });
    expect(await scrolled()).toEqual(still);
  }
  const follow = async (group: 'Шлях' | 'Стоїть на' | 'Веде далі', name: string) => {
    const link = details.getByRole('group', { name: group }).getByRole('button', { name: `Перейти: ${name},` });
    await link.scrollIntoViewIfNeeded();
    const box = (await link.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    // Sooner after the last tap on this spot it is a double tap, which a link ignores.
    await page.waitForTimeout(600);
    await link.tap();
    await at(name);
  };
  const back = async (name: string) => {
    await button(page, 'До попередньої навички').tap();
    await at(name);
  };

  // Hidden skills are not found, whatever part of the name is typed.
  for (const hidden of ['Акуратні', 'прикрутити', 'не баг']) {
    await search.fill(hidden);
    await expect(details).toContainText('Такої навички на карті немає.');
  }
  await search.fill('сімейна СПРАВА');
  const found = details.getByRole('button', { name: 'Перейти: Сімейна справа,' });
  await found.focus();
  await page.keyboard.press('Enter');
  await at('Сімейна справа');

  // The whole missing route, both branches, each step after what it stands on.
  const route = details.getByRole('group', { name: 'Шлях' });
  await expect(route.getByRole('button')).toHaveText(['Кожному своє місце', 'Дві справи одразу', 'Старий вовк біля плити',
    'Посмішка нічого не коштує', 'Я не можу розірватися', 'Передай далі'].map(name => `«${name}»`));
  await expect(route).toContainText('Лев 4 · Міра 4');
  await expect(map.locator('.skill-node[data-route]')).toHaveCount(6);
  await expect(map.locator('line[data-route]')).not.toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('family-route.png') });

  // One step of the route directly, then both branches down to their roots and back.
  const firstStep = route.getByRole('button', { name: 'Перейти: Кожному своє місце,' });
  await firstStep.focus();
  await page.keyboard.press('Enter');
  await at('Кожному своє місце');
  await button(page, 'До попередньої навички').focus();
  await page.keyboard.press('Enter');
  await at('Сімейна справа');
  for (const branch of [['Старий вовк біля плити', 'Дві справи одразу', 'Кожному своє місце'], ['Передай далі', 'Я не можу розірватися', 'Посмішка нічого не коштує']]) {
    for (const name of branch) await follow('Стоїть на', name);
    for (const name of [branch[1]!, branch[0]!, 'Сімейна справа']) await back(name);
    await expect(button(page, 'До попередньої навички')).toHaveCount(0);
  }

  // Forward along a successor, at another zoom.
  await button(page, 'Збільшити').tap();
  await follow('Стоїть на', 'Передай далі');
  await follow('Веде далі', 'Сімейна справа');
  await back('Передай далі');
  await button(page, 'Зменшити').tap();
  await button(page, 'Зменшити').tap();
  await follow('Стоїть на', 'Я не можу розірватися');
  for (const control of [button(page, 'Закрити'), button(page, 'До попередньої навички'), button(page, 'Замкнено')]) {
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width - 44);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }

  // Closing returns to what was searched for.
  await button(page, 'Закрити').tap();
  await expect(search).toHaveValue('сімейна СПРАВА');
  await page.screenshot({ path: test.info().outputPath('skill-search.png') });
  expect(await scrolled()).toEqual(still);
});

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) test(`skill learning, refund and daytime viewing at ${size.width}`, async ({ page }) => {
  await page.setViewportSize(size);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = createGameState(0);
  Object.assign(state, { phase: 'night', cashMinor: 100000 });
  state.ledger.openingMinor = state.cashMinor;
  state.growth['hero-2'].sp = 1;
  state.story.hints = false;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await reloadAndContinue(page);
  await button(page, 'Герої').tap();
  await page.getByRole('searchbox', { name: 'Пошук навички' }).fill('Цікаві спостереження');
  await page.getByRole('button', { name: /Перейти: Цікаві спостереження/ }).tap();
  await button(page, 'Вивчити').tap();
  await expect.poll(async () => (await saved(page))?.skills).toContain('D01');
  await expect(page.getByRole('region', { name: 'Міра' })).toContainText('Цікаві спостереження');
  await button(page, 'Віддати').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.skill-confirm')).toBeVisible();
  // It stands where «Вивчити» was tapped: any sooner is a double tap, which the answer ignores.
  await page.waitForTimeout(600);
  await button(page, 'Так, віддати').tap();
  await expect.poll(async () => (await saved(page))?.skills).not.toContain('D01');

  const day = createGameState(0);
  day.story.hints = false;
  await page.goto('/?renderer=canvas');
  await seedSave(page, day);
  await reloadAndContinue(page);
  await button(page, 'Бістро').tap();
  await button(page, 'Герої').tap();
  await page.getByRole('searchbox', { name: 'Пошук навички' }).fill('Сімейна справа');
  await page.getByRole('button', { name: /Перейти: Сімейна справа/ }).tap();
  await expect(page.getByRole('group', { name: 'Шлях' })).toBeVisible();
  await expect(page.locator('.skill-learn')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Віддати', exact: true })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('daytime-skills.png') });
});
