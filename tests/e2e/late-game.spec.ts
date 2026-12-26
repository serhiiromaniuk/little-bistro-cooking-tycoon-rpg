import type { Page } from '@playwright/test';
import { expect, seedSave, test } from './fixtures';
import { createGameState, type GameState } from '../../src/core/state';
import { dishes } from '../../src/content/dishes';
import { guestTypes } from '../../src/content/guests';
import { suppliers } from '../../src/content/suppliers';
import { LOAN_MINOR } from '../../src/core/ledger';
import { supplierExpiry } from '../../src/core/suppliers';
import { beginEvening } from '../../src/core/day';
import { openRooms } from '../../src/core/works';
import { hireWorker } from '../../src/core/staff';
import { staff } from '../../src/content/staff';
import { findSkill, skills } from '../../src/content/skills';
import { strips } from '../../src/content/comics';
import { explanations, lessons } from '../../src/content/story';

const sizes = [{ width: 667, height: 320 }, { width: 844, height: 390 }];
const everyNote = [...strips.map(x => x.id), ...lessons.map(x => x.id), ...explanations.map(x => x.id)];

/** A Day-40 night that puts as much on every tab as one save can hold. */
function fullNight(): GameState {
  const state = createGameState(1);
  Object.assign(state, { day: 40, phase: 'night', tick: 1000, phaseStartTick: 1000, cashMinor: 1_000_000,
    skills: skills.filter(({ id, comingSoon }) => !comingSoon && id !== 'J04' && id !== 'J05').map(({ id }) => id),
    story: { learned: everyNote, hints: false } });
  state.works = { projectId: 'larger-hall', daysLeft: 0 }; openRooms(state);
  state.wroteOff = true; state.breaks = 3;
  state.mastery = Object.fromEntries(dishes.map(({ id }) => [id, 100]));
  state.items = ['containers', 'italian-book', 'breakfast-book', 'comfy-chairs', 'dishwasher', 'record-player'];
  state.fitted = { stove: 'turbo-burner' };
  state.bistro.name = 'Затишний куточок бабусі';
  state.batches = [
    { id: 'old', ingredientId: 'tomato', count: 12, unitCostMinor: 900, expiresDay: 40 },
    { id: 'new', ingredientId: 'tomato', count: 8, unitCostMinor: 900, expiresDay: 43 },
    { id: 'aid', ingredientId: 'bread', count: 6, unitCostMinor: 0, expiresDay: null, emergency: true },
  ];
  state.preps = [{ id: 'prep', dishId: 'soup', costsMinor: [900, 900, 900], lastDay: 40, boosted: 0, worked: 1 }, { id: 'prep-2', dishId: 'salad', costsMinor: [900], lastDay: 42, boosted: 0, worked: 1 }];
  state.deliveries = [{ supplierId: suppliers[1]!.id, day: 42, batches: [{ id: 'coming', ingredientId: 'mozzarella', count: 10, unitCostMinor: 900, expiresDay: supplierExpiry('wholesaler', 'mozzarella', 40) }] }];
  state.loan = { borrowedDay: 38, owedMinor: LOAN_MINOR, repaidDay: null };
  state.ledger.openingMinor = state.cashMinor;
  state.lab = { sequence: 2, latest: { sequence: 2, variantId: 'pancakes-milk-cream', costMinor: 4200 }, book: [{ variantId: 'toast-cheese-mozzarella', name: 'Тепла мрія' }] };
  state.familyDish = 'mushroom-pasta';
  state.assistantPrep = { dishId: 'salad', count: 6 };
  for (const guest of guestTypes) {
    state.book.visits[guest.id] = 120;
    for (const kind of Object.keys(guest.factLines)) state.book.facts[`${guest.id}:${kind}`] = { count: 12, day: 39 };
    state.book.totals[guest.id] = { dishes: { 'mushroom-pasta': 80, 'hot-sandwich': 40 }, cheap: 30, fast: 50 };
  }
  state.book.orders = [{ id: 'order', type: 'student', day: 39, dishId: 'mushroom-pasta', priceMinor: 12000, budgetMinor: 15000, orderedTick: 10, servedTick: 200 }];
  for (const worker of staff) expect(hireWorker(state, worker.id)).toEqual([{ type: 'WORKER_HIRED', workerId: worker.id }]);
  return state;
}

/** Little money, no food and no staff, with works under way: the night's help cards and refusals. */
function shortNight(help: 'loan' | 'supplies'): GameState {
  const state = createGameState(1);
  const learned = new Set<string>();
  const learn = (id: string) => { findSkill(id)!.prerequisites.forEach(learn); learned.add(id); };
  ['F07', 'D06', 'D08', 'D09', 'D11', 'D12'].forEach(learn);
  Object.assign(state, { day: 40, phase: 'night', cashMinor: 500, batches: [], shiftHours: 15, skills: [...learned], wroteOff: true, breaks: 3, mastery: { toast: 100 },
    story: { learned: everyNote.filter(id => id !== 'works'), hints: true } });
  state.works = { projectId: 'larger-hall', daysLeft: 3 };
  if (help === 'supplies') state.loan = { borrowedDay: 38, owedMinor: LOAN_MINOR, repaidDay: null };
  state.ledger.openingMinor = state.cashMinor;
  return state;
}

/**
 * Everything on the night screen that is under 44 px, cut, lying over something else or scrolling
 * sideways. The skill map pans, so what it has out of view is not cut.
 */
function layoutProblems(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const screen = document.querySelector('.night-screen')!;
    type Box = { left: number; top: number; right: number; bottom: number };
    type Piece = { el: Element; name: string; rect: Box; seen: Box | null; scroller: Element | null; control: Element | null };
    const overflows = (el: Element) => { const { overflowX, overflowY } = getComputedStyle(el); return overflowX !== 'visible' || overflowY !== 'visible'; };
    const piece = (el: Element, name: string, rect: Box, control: Element | null): Piece => {
      let seen: Box | null = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }, scroller: Element | null = null;
      for (let up = el === control ? el.parentElement : el; up && up !== document.body; up = up.parentElement) {
        if (!overflows(up)) continue;
        scroller ??= up;
        const clip: DOMRect = up.getBoundingClientRect();
        if (seen) seen = { left: Math.max(seen.left, clip.left), top: Math.max(seen.top, clip.top), right: Math.min(seen.right, clip.right), bottom: Math.min(seen.bottom, clip.bottom) };
        if (seen && (seen.right <= seen.left || seen.bottom <= seen.top)) seen = null;
      }
      return { el, name, rect, seen, scroller, control };
    };
    const label = (el: Element) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40);
    const controls = [...screen.querySelectorAll('button, select, input, summary'), ...document.querySelectorAll('.back-button, .fullscreen-note button')]
      .filter(el => el.checkVisibility()).map(el => piece(el, label(el), el.getBoundingClientRect(), el));
    for (const { el, name, rect } of controls) {
      const width = rect.right - rect.left, height = rect.bottom - rect.top;
      if (width < 43.9 || height < 43.9) problems.push(`small: ${name} ${Math.round(width)}×${Math.round(height)}`);
      if (el instanceof HTMLSelectElement || el instanceof HTMLInputElement) {
        const style = getComputedStyle(el), pen = document.createElement('canvas').getContext('2d')!;
        pen.font = `${style.fontSize} ${style.fontFamily}`;
        const text = el instanceof HTMLSelectElement ? el.selectedOptions[0]?.textContent ?? '' : el.value || el.placeholder;
        const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - (el instanceof HTMLSelectElement ? 18 : 0);
        if (pen.measureText(text).width > room + 1) problems.push(`cut field: ${text}`);
      }
    }
    const texts: Piece[] = [];
    const nodes: Node[] = [];
    for (const root of [screen, ...document.querySelectorAll('.fullscreen-note')]) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
    }
    for (const node of nodes) {
      const el = node.parentElement!;
      if (!node.textContent!.trim() || el.closest('option, svg') || !el.checkVisibility()) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      const control = el.closest('button, summary');
      for (const rect of range.getClientRects()) if (rect.width > 1) texts.push(piece(el, node.textContent!.trim().slice(0, 40), rect, control));
    }
    for (const { el, name, rect, control } of texts) {
      if (control) {
        const box = control.getBoundingClientRect();
        if (rect.left < box.left - 1 || rect.right > box.right + 1 || rect.top < box.top - 2 || rect.bottom > box.bottom + 2) problems.push(`spills out of its button: ${name}`);
      }
      if (el.closest('.skill-map')) continue;
      let left = 0, right = innerWidth;
      for (let up: Element | null = el; up; up = up.parentElement) if (overflows(up)) {
        const clip = up.getBoundingClientRect(); left = Math.max(left, clip.left); right = Math.min(right, clip.right);
      }
      if (rect.left < left - 1 || rect.right > right + 1) problems.push(`cut sideways: ${name}`);
    }
    const pieces = [...controls, ...texts];
    pieces.forEach((a, i) => pieces.slice(i + 1).forEach(b => {
      if (a.control && a.control === b.control || a.control?.contains(b.el) || b.control?.contains(a.el)) return;
      // Within one scrolling box the layout itself counts; across boxes only what is in view.
      const one = a.scroller === b.scroller ? a.rect : a.seen, two = a.scroller === b.scroller ? b.rect : b.seen;
      if (!one || !two) return;
      const x = Math.min(one.right, two.right) - Math.max(one.left, two.left), y = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
      // Neighbouring lines of text share a few pixels of their boxes.
      if (x > 1 && y > (a.control === a.el || b.control === b.el ? 1 : 4)) problems.push(`overlap: ${a.name} × ${b.name}`);
    }));
    for (const el of screen.querySelectorAll('*')) {
      if (!el.checkVisibility() || el.closest('svg') || el.matches('input, select, .skill-map')) continue;
      const style = getComputedStyle(el);
      const sideways = style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1;
      const hidden = style.overflowY === 'hidden' && el !== screen && el.scrollHeight > el.clientHeight + 1;
      if (sideways || hidden) problems.push(`cut box: ${el.className || el.tagName}`);
    }
    const root = document.documentElement;
    if (scrollX || scrollY || root.scrollWidth > innerWidth || root.scrollHeight > innerHeight) problems.push('the page scrolls');
    return [...new Set(problems)];
  });
}

async function openNight(page: Page, size: { width: number; height: number }, state: GameState) {
  await page.setViewportSize(size);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.locator('.night-screen')).toBeVisible();
  // Without fullscreen, as on an iPhone, a note stands at the right edge until it is closed.
  await expect(page.locator('.fullscreen-note')).toBeVisible();
  await page.addStyleTag({ content: '.dev-panel { display: none; }' });
}

async function closeNote(page: Page) {
  await page.locator('.fullscreen-note button').tap();
  await expect(page.locator('.fullscreen-note')).toHaveCount(0);
}

/** Opens each tab, unfolds what folds, checks it and then its far end. */
async function auditTabs(page: Page, tabs: readonly string[], size: { width: number; height: number }) {
  const found: Record<string, string[]> = {};
  for (const name of tabs) {
    const tab = page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name, exact: true });
    await tab.tap();
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    for (const summary of await page.locator('.night-body summary').all()) await summary.tap();
    const problems = await layoutProblems(page);
    const body = page.locator('.night-body');
    await body.evaluate(el => el.scrollTo(0, el.scrollHeight));
    problems.push(...(await layoutProblems(page)).filter(problem => !problems.includes(problem)));
    if (problems.length) found[name] = problems;
    await page.screenshot({ path: test.info().outputPath(`${name}-${size.width}-end.png`) });
    await body.evaluate(el => el.scrollTo(0, 0));
    await page.screenshot({ path: test.info().outputPath(`${name}-${size.width}.png`) });
  }
  return found;
}

const tabs = ['Запаси', 'Магазин', 'Меню', 'Персонал', 'Зміна', 'Будівництво', 'Декор', 'Навички', 'Книга'];

for (const size of sizes) {
  test(`late game night tabs hold all their content at ${size.width}×${size.height}`, async ({ page }) => {
    test.slow();
    await openNight(page, size, fullNight());
    expect(await auditTabs(page, [...tabs, 'Лабораторія'], size), 'with the note').toEqual({});
    await closeNote(page);
    expect(await auditTabs(page, [...tabs, 'Лабораторія'], size)).toEqual({});
    await expect(page.getByRole('region', { name: 'Сімейна лабораторія' })).toContainText('Тепла мрія');
  });

  test(`late game skill details fit at ${size.width}×${size.height}`, async ({ page }) => {
    test.slow();
    await openNight(page, size, fullNight());
    await closeNote(page);
    await page.getByRole('button', { name: 'Навички', exact: true }).tap();
    await page.locator('.skill-tab').scrollIntoViewIfNeeded();
    const found: Record<string, string[]> = {};
    const check = async (name: string) => { const problems = await layoutProblems(page); if (problems.length) found[name] = problems; };
    for (const node of await page.locator('.skill-node').all()) {
      await node.evaluate(el => (el as HTMLElement).click());
      const name = (await page.locator('.skill-details h3').textContent())!;
      await check(name);
      const action = page.locator('.skill-learn');
      if (await action.isEnabled()) {
        await action.tap();
        if (await page.locator('.skill-confirm').count()) {
          await check(`${name}, confirm`);
          await page.getByRole('button', { name: 'Ні', exact: true }).tap();
        }
      }
    }
    await page.screenshot({ path: test.info().outputPath('skill-details.png') });
    await page.getByRole('button', { name: 'Закрити' }).tap();
    await page.getByRole('searchbox', { name: 'Пошук навички' }).fill('а');
    await check('search');
    expect(found).toEqual({});
  });

  for (const help of ['loan', 'supplies'] as const) {
    test(`a short late night with the ${help} card fits at ${size.width}×${size.height}`, async ({ page }) => {
      test.slow();
      await openNight(page, size, shortNight(help));
      await expect(page.getByRole('region', { name: help === 'loan' ? 'Нічна позика' : 'Аварійне меню' })).toBeVisible();
      expect(await layoutProblems(page), 'with the note').toEqual([]);
      // The night's card waits for the note to be closed.
      await closeNote(page);
      await expect(page.locator('.night-body .hint-card')).toBeVisible();
      expect(await auditTabs(page, tabs, size)).toEqual({});
    });
  }
}

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  test(`late game evening report and pause fit at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    const state = createGameState(1);
    Object.assign(state, { day: 40, cashMinor: 1_000_000, arrivals: [],
      story: { learned: [...strips.map(x => x.id), ...lessons.map(x => x.id), ...explanations.map(x => x.id)], hints: false } });
    state.ledger.openingMinor = state.cashMinor;
    beginEvening(state, []);
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    const pause = page.getByRole('dialog', { name: 'Пауза' });
    await expect(pause).toBeVisible();
    await page.addStyleTag({ content: '.dev-panel { display: none; }' });

    // Every control is reachable by scrolling the dialog, including the graphics settings.
    await pause.getByRole('button', { name: 'Графіка' }).tap();
    for (const control of await pause.locator('button, select, label:has(input)').all()) {
      await control.scrollIntoViewIfNeeded();
      await expect(control).toBeInViewport({ ratio: 1 });
      const box = await control.boundingBox();
      expect(box && [box.width >= 44, box.height >= 44]).toEqual([true, true]);
    }
    await pause.getByRole('button', { name: 'Графіка' }).tap();
    for (const button of await pause.locator('button').all()) {
      await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = await button.boundingBox();
      expect(box && [box.width >= 44, box.height >= 44]).toEqual([true, true]);
    }
    await pause.getByRole('button', { name: 'Перший тиждень' }).evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: test.info().outputPath('late-pause.png') });
    await pause.getByRole('button', { name: 'Продовжити' }).tap();
    const note = page.getByRole('note').getByRole('button', { name: 'Зрозуміло' });
    if (await note.isVisible()) await note.tap();
    const report = page.locator('.strategy-screen');
    await expect(report.getByRole('heading', { name: 'Вечір · День 40' })).toBeVisible();
    await report.getByRole('button', { name: 'Останні дні' }).tap();
    for (const button of await report.locator('button').all()) {
      await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = await button.boundingBox();
      expect(box && [box.width >= 44, box.height >= 44]).toEqual([true, true]);
    }
    const layoutProblems = await report.locator('button, dt, dd').evaluateAll(elements => elements.flatMap(el => {
      const r = el.getBoundingClientRect();
      const sibling = el.tagName === 'DT' ? el.nextElementSibling?.getBoundingClientRect() : null;
      return el.scrollWidth > el.clientWidth + 1 || (sibling && r.right > sibling.left) ? [el.textContent?.trim()] : [];
    }));
    expect(layoutProblems).toEqual([]);
    expect(await report.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    expect(await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0, 0]);
    await report.getByRole('heading', { name: 'Підсумок дня' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('late-evening.png') });
    await report.getByRole('button', { name: 'До ночі' }).tap();
    await expect(page.getByRole('heading', { name: 'Ніч · День 40' })).toBeVisible();
  });
}
